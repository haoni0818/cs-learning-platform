"""Personal learning rewards. Self-checks are never exam grades or official progress."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from community import SHARED_CARDS_SQL, CARD_LIMIT, fetch_cards, lock_card
from learning_progress import SCORED_ATTEMPTS_SQL
from as_cards import CARDS


DAILY_LIMIT = 100
INTERVALS = (1, 3, 7, 14, 30)
LOCAL = timezone(timedelta(hours=8))
TODAY_SQL = "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date"

# Append-only receipts preserve the result of an acknowledged request even
# when its client retries after a later check or crosses local midnight.
SCHEMA = """
CREATE TABLE school_card_checks (
    tenant_id text NOT NULL,
    learner_id text NOT NULL,
    request_id uuid NOT NULL,
    card_id text NOT NULL CHECK (length(card_id) BETWEEN 1 AND 48),
    seq bigint GENERATED ALWAYS AS IDENTITY,
    checked_on date NOT NULL,
    stage smallint NOT NULL CHECK (stage BETWEEN 0 AND 5),
    due_on date NOT NULL CHECK (due_on >= checked_on),
    xp smallint NOT NULL CHECK (xp BETWEEN 0 AND 2),
    PRIMARY KEY (tenant_id, learner_id, request_id)
);
CREATE INDEX school_card_latest ON school_card_checks(tenant_id, learner_id, card_id, seq DESC);
"""
GRANTS = "GRANT SELECT, INSERT ON school_card_checks TO school_api;"

# Recompute exam XP from effective grades instead of persisting a second
# copy. A revoked AI grant or revised teacher score takes effect on next read.
# One first score (zero included) and one later improvement per question.
_EVENTS_SQL = """
WITH ranked AS (
    SELECT question_id, score, (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
           first_value(score) OVER (PARTITION BY question_id ORDER BY created_at,id) AS initial
    FROM (""" + SCORED_ATTEMPTS_SQL + """) s
    WHERE score BETWEEN 0 AND max_marks
), exams AS (
    SELECT min(day) AS first_day, min(day) FILTER(WHERE score>initial) AS better_day
    FROM ranked GROUP BY question_id
), events AS (
    SELECT first_day AS day,10 AS value,1 AS practiced,0 AS improved,0 AS reviewed FROM exams
    UNION ALL
    SELECT better_day,5,0,1,0 FROM exams WHERE better_day IS NOT NULL
    UNION ALL
    SELECT checked_on,xp,0,0,
        (row_number() OVER (PARTITION BY card_id ORDER BY seq)=1)::int
    FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2
    UNION ALL
    SELECT day,3,0,0,0 FROM school_daily_checks
    WHERE tenant_id=$1 AND learner_id=$2 AND correct
)
"""
_TOTALS_SQL = """
SELECT day, least($3::int, sum(value)) AS xp, sum(practiced) AS practiced,
       sum(improved) AS improved, sum(reviewed) AS reviewed
FROM events WHERE day<=$4::date GROUP BY day
"""
DAILY_SQL = _EVENTS_SQL + _TOTALS_SQL + " ORDER BY day"

# Keep lifetime rewards and the week on one common set of validated grades.
# A retake with no improvement still counts as practice on its own local day.
# The full join retains these days even if there is no reward event at all.
WEEK_SQL = _EVENTS_SQL + ", totals AS (" + _TOTALS_SQL + """
), questions AS (
    SELECT day,count(DISTINCT question_id) AS questions
    FROM ranked WHERE day BETWEEN $4::date-6 AND $4 GROUP BY day
), cards AS (
    SELECT checked_on AS day,count(DISTINCT card_id) AS cards
    FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2
      AND checked_on BETWEEN $4::date-6 AND $4 GROUP BY checked_on
), passed AS (
    SELECT day,count(*) FILTER (WHERE correct) AS daily,
           count(*) FILTER (WHERE attempt=1) AS daily_attempted,
           count(*) FILTER (WHERE attempt=1 AND correct) AS daily_first
    FROM school_daily_checks WHERE tenant_id=$1 AND learner_id=$2
      AND day BETWEEN $4::date-6 AND $4 GROUP BY day
)
SELECT day,coalesce(xp,0) AS xp,coalesce(practiced,0) AS practiced,
       coalesce(improved,0) AS improved,coalesce(reviewed,0) AS reviewed,
       coalesce(q.questions,0) AS questions,coalesce(c.cards,0) AS cards,coalesce(d.daily,0) AS daily,
       coalesce(d.daily_attempted,0) AS daily_attempted,coalesce(d.daily_first,0) AS daily_first
FROM totals FULL JOIN questions q USING(day)
LEFT JOIN cards c USING(day) FULL JOIN passed d USING(day)
ORDER BY day
"""

# Mirror community.fetch_cards visibility, ordering and limit. Only card IDs
# and their latest due dates are needed, so bodies never enter this projection.
DUE_SQL = SHARED_CARDS_SQL + """
, deck AS (
    SELECT unnest($5::text[]) AS card_id UNION ALL SELECT id::text AS card_id FROM eligible
)
SELECT count(*) FILTER (WHERE latest.due_on IS NULL) AS due_new,
       count(*) FILTER (WHERE latest.due_on<=$4::date) AS due_review
FROM deck d LEFT JOIN latest_check latest ON latest.card_id=d.card_id
"""
LAST_SQL = """
SELECT DISTINCT ON (card_id) card_id,stage,due_on,checked_on,seq
FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2
ORDER BY card_id,seq DESC
"""


def _summary(days, today):
    """Calendar-day streak stays alive while today is still available."""
    total = dict(xp=0, practiced=0, improved=0, reviewed=0)
    last = None
    run = longest = today_xp = 0
    for row in days:
        for key in total:
            total[key] += row[key]
        if row["xp"] <= 0:
            continue
        day = row["day"]
        run = run+1 if last and last+timedelta(days=1)==day else 1
        longest = max(run, longest)
        last = day
        if day == today:
            today_xp = row["xp"]
    streak = run if last and (today-last).days <= 1 else 0
    # P0-7 rolling consistency: headline rhythm is study days in the last 28
    # Shanghai days plus this week's count; `streak` stays as detail only.
    active = [row["day"] for row in days if row["xp"] > 0 and row["day"] <= today]
    monday = today-timedelta(days=today.weekday())
    rolling = dict(
        last28=sum(today-timedelta(days=27) <= d <= today for d in active),
        week_done=sum(monday <= d <= today for d in active),
        week_goal=_week_goal(monday), total_days=len(set(active)))
    goals = [
        ("First mark", "Get your first exam question marked", total["practiced"] >= 1),
        ("New best", "Beat your first mark on an exam question", total["improved"] >= 1),
        ("Card starter", "Review three different flashcards", total["reviewed"] >= 3),
        ("Three in a row", "Earn study XP three days in a row", longest >= 3),
        ("Ten down", "Earn marks on ten different exam questions", total["practiced"] >= 10),
    ]
    return dict(**total, **rolling, streak=streak, today_xp=today_xp, daily_limit=DAILY_LIMIT,
                badges=[dict(name=n, description=d, earned=ok) for n,d,ok in goals])


# School holidays (Aaron: edit to actual dates): Spring Festival break.
HOLIDAYS = ((date(2027, 2, 5), date(2027, 2, 13)),)


def _week_goal(monday):
    holiday = sum(max(0, (min(end, monday + timedelta(days=6)) - max(start, monday)).days + 1)
                  for start, end in HOLIDAYS)
    return max(0, 5 - holiday)


def _iso(day):
    return datetime.combine(day, time.min, LOCAL).isoformat()


def _schedule(previous, today: date, known: bool):
    if not known:
        return 0, today
    if previous and previous["due_on"] > today:
        # Early practice can reveal a gap, but cannot move mastery forward.
        return previous["stage"], previous["due_on"]
    prior = previous["stage"] if previous else 0
    if type(prior) is not int:
        prior = 0
    stage = min(len(INTERVALS), 1 + max(0, prior))
    return stage, today + timedelta(days=INTERVALS[stage-1])


def _result(row):
    return dict(xp_awarded=row["xp"], mastered=row["stage"] > 0, due_at=_iso(row["due_on"]))


class SelfCheck(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    known: bool = Field(strict=True)


async def _read(db, tenant, learner,view="all"):
    today = await db.fetchval(TODAY_SQL)
    days = await db.fetch(DAILY_SQL, tenant, learner, DAILY_LIMIT, today)
    if view=="summary":
        return _summary(days,today)
    state = {r["card_id"]: r for r in await db.fetch(LAST_SQL, tenant, learner)}
    cards = []
    for card in await fetch_cards(db, tenant, learner,saved_only=view=="saved",today=today):
        row = state.get(card["id"])
        cards.append(dict(card, due=row is None or row["due_on"] <= today,
                          mastered=bool(row and row["stage"] > 0),
                          due_at=_iso(row["due_on"]) if row else None))
    return dict(**_summary(days, today), cards=cards)


async def _week(db, tenant, learner, *, today=None, due=None, daily_log=False):
    today = today or await db.fetchval(TODAY_SQL)
    totals = await db.fetch(WEEK_SQL, tenant, learner, DAILY_LIMIT, today)
    lifetime = _summary(totals, today)
    result = {key:lifetime[key] for key in ("xp", "today_xp", "daily_limit", "streak", "badges",
                                            "last28", "week_done", "week_goal", "total_days")}
    if due is None:
        due = await db.fetchrow(DUE_SQL, tenant, learner, CARD_LIMIT, today, [card["id"] for card in CARDS])
    recent = {row["day"]:row for row in totals if row["day"] >= today-timedelta(days=6)}
    days = []
    for offset in range(6, -1, -1):
        day = today-timedelta(days=offset)
        row = recent.get(day, {})
        counts = {k:row.get(k, 0) for k in ("xp", "questions", "improved", "daily", "cards")}
        # A day with attempts but no passes is still available in personal
        # history. Its zero passes must not grant rewards or a check-in.
        if daily_log:
            counts.update(daily_attempted=row.get("daily_attempted",0),daily_first=row.get("daily_first",0))
        days.append(dict(day=day.isoformat(), **counts))
    return dict(**result, **due, days=days, week_xp=sum(d["xp"] for d in days),
                active_days=sum(d["xp"] > 0 for d in days))


async def _check(db, tenant, learner, card_id, check):
    # Serialize all of this student's card writes, not just one card, so
    # distinct requests share a single daily limit. The caller owns the txn.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1, 9618027))",
                     f"{len(tenant)}:{tenant}:{learner}")
    if not await lock_card(db, tenant, card_id):
        raise HTTPException(404, "Card unavailable.")
    replay = await db.fetchrow("""SELECT card_id,xp,stage,due_on FROM school_card_checks
        WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""", tenant, learner, check.request_id)
    if replay:
        if replay["card_id"] != card_id or (replay["stage"] > 0) != check.known:
            raise HTTPException(409, "Use a new request ID for a different activity.")
        return _result(replay)
    today = await db.fetchval(TODAY_SQL)
    previous = await db.fetchrow("""SELECT stage,due_on,checked_on FROM school_card_checks
        WHERE tenant_id=$1 AND learner_id=$2 AND card_id=$3 ORDER BY seq DESC LIMIT 1""",
        tenant, learner, card_id)
    stage, due = _schedule(previous, today, check.known)
    award = 0
    if not previous or (previous["checked_on"] < today and previous["due_on"] <= today):
        used = await db.fetchval("SELECT xp FROM ("+DAILY_SQL+") days WHERE day=$4",
                                 tenant, learner, DAILY_LIMIT, today)
        award = min(2, DAILY_LIMIT - (used or 0))
    row = await db.fetchrow("""INSERT INTO school_card_checks
        (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING stage,due_on,xp""",
        tenant, learner, check.request_id, card_id, today, stage, due, award)
    return _result(row)


# Attendance is derived from actual practice, including zero-XP reviews.
# There is no attendance write endpoint and no award for opening the page.
CHECKIN_SQL = """
    WITH activity(day) AS (
        SELECT checked_on FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2
        UNION
        SELECT day FROM school_daily_checks WHERE tenant_id=$1 AND learner_id=$2 AND correct
        UNION
        SELECT (checked_at AT TIME ZONE 'Asia/Shanghai')::date FROM school_chapter_checks
          WHERE tenant_id=$1 AND learner_id=$2 AND correct
        UNION
        SELECT (checked_at AT TIME ZONE 'Asia/Shanghai')::date FROM school_network_checks
          WHERE tenant_id=$1 AND learner_id=$2 AND correct
        UNION
        SELECT (checked_at AT TIME ZONE 'Asia/Shanghai')::date FROM school_paper_checks
          WHERE tenant_id=$1 AND learner_id=$2 AND correct
        UNION
        SELECT review_day FROM school_recall_checks WHERE tenant_id=$1 AND learner_id=$2
        UNION
        SELECT (created_at AT TIME ZONE 'Asia/Shanghai')::date
          FROM (""" + SCORED_ATTEMPTS_SQL + """) AS graded
         WHERE score BETWEEN 0 AND max_marks
    )
    SELECT day FROM activity WHERE day<=$3 ORDER BY day DESC
"""


def calendar(days,today):
    seen={d for d in days if d<=today}
    # Ordinal arithmetic keeps extreme dates from overflowing timedelta.
    seen_ord={d.toordinal() for d in seen}
    end_ord=today.toordinal() if today in seen else today.toordinal()-1
    streak=0
    while end_ord-streak in seen_ord:
        streak+=1
    monday_ord=max(1,today.toordinal()-today.weekday())
    monday=date.fromordinal(monday_ord)
    week=[date.fromordinal(min(date.max.toordinal(),monday_ord+n)) for n in range(7)]
    # P0-7: rolling consistency headline; streak retained as secondary detail.
    # Make-up days are ordinary activity rows here, so they count as-is.
    return dict(day=today,streak=streak,done=today in seen,
                last28=sum(today.toordinal()-27<=d.toordinal()<=today.toordinal() for d in seen),
                week_done=sum(monday<=d<=today for d in seen),week_goal=_week_goal(monday),
                total_days=len(seen),
                days_since_last=(today-max(seen)).days if seen else None,
                week=[dict(day=d,done=d<=today and d in seen) for d in week])


async def _checkin(db,tenant,learner):
    today=await db.fetchval(TODAY_SQL)
    rows=await db.fetch(CHECKIN_SQL,tenant,learner,today)
    return calendar((r["day"] for r in rows),today)


def routes(student, teacher, budget):
    router = APIRouter()

    @router.get("/v1/study-week")
    async def weekly(request: Request, daily_log: bool=False, who=Depends(student)):
        await budget(request, who, "study-week", 90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _week(db, who["tenant_id"], who["subject_id"], daily_log=daily_log)

    @router.get("/v1/study-growth")
    async def personal(request: Request, view:Literal["all","summary","saved","checkin"]="all",
                       lessons:bool=False, who=Depends(student)):
        await budget(request, who, "study-growth", 90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            if view=="checkin":
                return await _checkin(db,who["tenant_id"],who["subject_id"])
            result=await _read(db, who["tenant_id"], who["subject_id"],view)
            if lessons and view=="summary":
                # Passing a question is immutable and unique per step.
                counts=await db.fetchrow("""
                    SELECT (SELECT count(*) FROM school_chapter_checks
                              WHERE tenant_id=$1 AND learner_id=$2 AND correct) AS one,
                           (SELECT count(*) FROM school_network_checks
                              WHERE tenant_id=$1 AND learner_id=$2 AND correct) AS two
                """,who["tenant_id"],who["subject_id"])
                result["lessons"] = [
                    dict(name="Information representation",description="Pass all 30 Chapter 1 questions.",
                         earned=counts["one"]==30),
                    dict(name="Communication",description="Pass all 36 Chapter 2 questions.",
                         earned=counts["two"]==36)]
            return result

    @router.post("/v1/study-growth/cards/{card_id}")
    async def practice(card_id: str, check: SelfCheck, request: Request, who=Depends(student)):
        await budget(request, who, "flashcard-check", 60)
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _check(db, who["tenant_id"], who["subject_id"], card_id, check)

    return router
