"""Private Daily three history. Reconstruct only attempted variants from receipts."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request

import daily_items
import daily_path
import daily_quick
import mistake_guide
import quick_check_items
import recall


WINDOW = 28
PAGE = 8
SOURCE_LIMIT = 512

# At most three indexed latest-attempt lookups per calendar day. A saved plan
# without any attempts is not evidence of participation.
_DAYS = """
    SELECT p.day, count(*) AS attempted, count(*) FILTER (WHERE last.correct) AS completed
      FROM school_daily_paths p
      CROSS JOIN generate_series(0,2) AS slot(i)
      CROSS JOIN LATERAL (
          SELECT c.correct FROM school_daily_checks c
           WHERE c.tenant_id=p.tenant_id AND c.learner_id=p.learner_id
             AND c.day=p.day AND c.step_index=slot.i
           ORDER BY c.attempt DESC LIMIT 1
      ) last
     WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.day BETWEEN $3 AND $4
     GROUP BY p.day ORDER BY p.day DESC
"""

# Assign stable round numbers in attempt order, independently of generator
# versions and skipped seed values. Page each step separately, newest first.
_ROUNDS = """
    SELECT slot.i AS step_index, p.topics[slot.i+1] AS topic, page.*
      FROM school_daily_paths p
      CROSS JOIN generate_series(0,2) AS slot(i)
      CROSS JOIN LATERAL (
          SELECT * FROM (
              SELECT variant, bool_or(correct) AS passed, count(*) AS attempts,
                     max(attempt) AS last_attempt, max(guide_code) AS guide_code,
                     row_number() OVER (ORDER BY min(attempt)) AS round_no
                FROM school_daily_checks c
               WHERE c.tenant_id=p.tenant_id AND c.learner_id=p.learner_id
                 AND c.day=p.day AND c.step_index=slot.i
               GROUP BY variant
          ) rounds
          WHERE $5::bigint IS NULL OR round_no < $5
          ORDER BY round_no DESC LIMIT $6
      ) page
     WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.day=$3
       AND ($4::int IS NULL OR slot.i=$4)
     ORDER BY slot.i, page.round_no
"""

_OPEN = """
    SELECT p.topics[slot.i+1] AS topic, p.start_variants[slot.i+1] AS start_variant, last.variant, last.attempt, last.correct
      FROM school_daily_paths p
      CROSS JOIN generate_series(0,2) AS slot(i)
      LEFT JOIN LATERAL (
          SELECT c.correct, c.attempt, c.variant FROM school_daily_checks c
           WHERE c.tenant_id=p.tenant_id AND c.learner_id=p.learner_id
             AND c.day=p.day AND c.step_index=slot.i
           ORDER BY c.attempt DESC LIMIT 1
      ) last ON TRUE
     WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.day=$3
       AND last.correct IS NOT TRUE
"""

# The same ordering as recall._daily_sources, restricted to visible topics.
_MISSES = """
    SELECT DISTINCT ON (c.day,c.step_index,c.variant)
           c.day,c.variant,c.request_id,p.topics[c.step_index+1] AS topic
      FROM school_daily_checks c
      JOIN school_daily_paths p USING (tenant_id,learner_id,day)
     WHERE c.tenant_id=$1 AND c.learner_id=$2 AND NOT c.correct AND c.day<=$3
       AND p.topics[c.step_index+1]=ANY($4::text[])
     ORDER BY c.day DESC,c.step_index,c.variant DESC,c.attempt DESC LIMIT $5
"""


async def _locked_stems(db, tenant, learner, today):
    pending = await db.fetchrow("""
        SELECT unit,step,variant FROM school_quick_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND answered_at IS NULL AND cancelled_at IS NULL
    """, tenant, learner)
    stems = set()
    if pending:
        q = quick_check_items.item_for(tenant, learner, pending["unit"], pending["step"], pending["variant"])
        stems.add(q.stem or q.prompt)
    for row in await db.fetch(_OPEN, tenant, learner, today):
        if row["topic"] not in daily_items.SUPPORTED_TOPICS:
            continue
        # A saved plan already has live next and locked questions. Without
        # a receipt, either generator may be shown. The same is true for a
        # replacement after a pair of misses on a legacy question.
        last = row if row["attempt"] is not None else None
        either_mode = last is None or (last["attempt"] % 2 == 0 and last["variant"] < daily_quick.BASE)
        for quick in ((False, True) if either_mode else (True,)):
            try:
                _, q = daily_path._current(tenant, learner, today, row["topic"], last, quick=quick, start_variant=row["start_variant"])
            except HTTPException as exc:
                if exc.status_code != 503:
                    raise
                # No live question in an exhausted pool. Keep history readable.
                continue
            stems.add(q.stem or q.prompt)
    return stems


def _skill(tenant, learner, day, topic, variant):
    return daily_items.skill_for(topic, daily_path.item_seed(tenant, learner, day, topic, variant))


async def _reviews(db, tenant, learner, today, keys):
    if not keys:
        return {}, set()
    chapters = await recall._chapter_sources(db, tenant, learner, today)
    topics = sorted({key[0] for key in keys})
    rows = await db.fetch(_MISSES, tenant, learner, today, topics, SOURCE_LIMIT+1)
    sources = {}
    for row in rows[:SOURCE_LIMIT]:
        topic = row["topic"]
        key = topic, _skill(tenant, learner, row["day"], topic, row["variant"])
        if key in keys and key not in sources:
            sources[key] = recall._effective_source(dict(row, source="daily"), chapters.get(key))
            if len(sources)==len(keys):
                break
    # If a student has unusually many distinct retries, never guess a missing
    # schedule. Today’s chapter entry still wins every earlier or same-day tie.
    unavailable = set()
    for key in keys - sources.keys():
        chapter = chapters.get(key)
        if len(rows)>SOURCE_LIMIT and (not chapter or chapter["day"]<rows[-1]["day"]):
            unavailable.add(key)
        elif chapter:
            sources[key] = chapter
    if not sources:
        return {}, unavailable
    history = await db.fetch("""
        SELECT DISTINCT ON (topic,skill) topic,skill,source_id,source_day,review_day,stage,correct
          FROM school_recall_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND review_day<=$3 AND topic=ANY($4::text[])
         ORDER BY topic,skill,review_day DESC
    """, tenant, learner, today, topics)
    prior = {(r["topic"],r["skill"]):r for r in history}
    return {key:recall._entry(key, source, prior.get(key), today)
            for key, source in sources.items()}, unavailable


def _describe(tenant, learner, selected, today, row, locked_stems):
    topic, variant = row["topic"], row["variant"]
    skill = _skill(tenant, learner, selected, topic, variant)
    item = daily_path.item_for(tenant, learner, selected, topic, variant)
    if row["passed"]:
        status = "passed"
    elif row["last_attempt"]%2 == 0:
        status = "replaced"
    else:
        status = "open" if selected == today else "incomplete"
    locked = status=="open" or (item.stem or item.prompt) in locked_stems
    reminder = None if locked else mistake_guide.public(row["guide_code"], brief=True).get("reminder")
    return dict(step_index=row["step_index"], round=row["round_no"], attempts=row["attempts"],
                topic=topic, skill=skill, label=recall._label(topic, skill),
                prompt=item.prompt, stem=item.stem or None, unit=item.unit, options=list(item.options),
                status=status, locked=locked, worked=None if locked else item.explanation,
                reminder=reminder, review=None)


async def _read(db, tenant, learner, selected=None, step=None, before_round=None):
    today = await db.fetchval(daily_path.TODAY_SQL)
    start = today - timedelta(days=WINDOW-1)
    if selected is not None and not start <= selected <= today:
        raise HTTPException(422, "Choose a date within the last 28 days, including today.")
    days = [dict(row, finished=row["completed"]==3)
            for row in await db.fetch(_DAYS, tenant, learner, start, today)]
    if selected is None and days:
        selected = days[0]["day"]
    result = dict(today=today, from_day=start, selected=selected, days=days,
                  items=[], earlier=[], omitted=0)
    if not any(d["day"]==selected for d in days):
        return result
    rows = await db.fetch(_ROUNDS, tenant, learner, selected, step, before_round, PAGE)
    # Retired topics still count towards the day, but only readable steps
    # can offer earlier versions. Filter before creating pagination cursors.
    rows = [row for row in rows if row["topic"] in daily_items.SUPPORTED_TOPICS]
    if not rows:
        return result
    locked = await _locked_stems(db, tenant, learner, today)
    first = {}
    for row in rows:
        first.setdefault(row["step_index"], row["round_no"])
        result["items"].append(_describe(tenant, learner, selected, today, row, locked))
    for index, number in first.items():
        if number>1:
            result["earlier"].append(dict(step_index=index, before_round=number, remaining=number-1))
            result["omitted"] += number-1
    keys = {(item["topic"], item["skill"]) for item in result["items"] if not item["locked"]}
    reviews, unavailable = await _reviews(db, tenant, learner, today, keys)
    for item in result["items"]:
        if not item["locked"]:
            key = item["topic"], item["skill"]
            item["review"] = reviews.get(key)
            if key in unavailable:
                item["review_unavailable"] = True
    return result


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/daily-path/history")
    async def history(request: Request, day: str | None = Query(None, pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"),
                      step: str | None = Query(None, pattern=r"^[0-2]$"),
                      before_round: str | None = Query(None, pattern=r"^[1-9][0-9]{0,9}$"),
                      who=Depends(student)):
        await budget(request, who, "daily-history", 60)
        params = request.query_params
        if len(params.multi_items()) != len(params) or set(params) not in (
                set(), {"day"}, {"day", "step", "before_round"}):
            raise HTTPException(422, "Choose a date, or a date with a step and an earlier round.")
        try:
            selected = date.fromisoformat(day) if day else None
        except ValueError:
            raise HTTPException(422, "Use a valid calendar date in YYYY-MM-DD format.") from None
        before = int(before_round) if before_round else None
        if before and before>2_147_483_647:
            raise HTTPException(422, "Invalid round number.")
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _read(db, who["tenant_id"], who["subject_id"], selected,
                               int(step) if step is not None else None, before)

    return router
