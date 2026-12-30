"""Three daily short answers. Keep topic choices and receipts, never the submitted text."""
from datetime import date
from hashlib import sha256
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

import daily_items
import daily_quick
import mistake_guide
import daily_coach
from as_cards import CARDS


SCHEMA = """
CREATE TABLE school_daily_paths (
    tenant_id text NOT NULL, learner_id text NOT NULL, day date NOT NULL,
    topics text[] NOT NULL, reasons text[] NOT NULL,
    PRIMARY KEY (tenant_id,learner_id,day),
    CHECK (cardinality(topics)=3 AND cardinality(reasons)=3),
    CHECK (topics[1]<>topics[2] AND topics[1]<>topics[3] AND topics[2]<>topics[3])
);
CREATE TABLE school_daily_checks (
    tenant_id text NOT NULL, learner_id text NOT NULL, day date NOT NULL,
    request_id uuid NOT NULL, step_index smallint NOT NULL CHECK (step_index BETWEEN 0 AND 2),
    attempt integer NOT NULL CHECK (attempt>0), correct boolean NOT NULL,
    variant integer NOT NULL CHECK (variant>=0),
    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest)=32),
    PRIMARY KEY (tenant_id,learner_id,request_id),
    FOREIGN KEY (tenant_id,learner_id,day) REFERENCES school_daily_paths,
    UNIQUE (tenant_id,learner_id,day,step_index,attempt)
);
CREATE UNIQUE INDEX school_daily_pass ON school_daily_checks(tenant_id,learner_id,day,step_index)
    WHERE correct;
"""
GRANTS = "GRANT SELECT, INSERT ON school_daily_paths, school_daily_checks TO school_api;"
TODAY_SQL = "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date"


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    day: date
    index: int = Field(strict=True, ge=0, le=2)
    topic: str = Field(min_length=1, max_length=40)
    tries: int = Field(strict=True, ge=0, le=2_147_483_646)
    answer: str = Field(min_length=1, max_length=32)
    request_id: UUID
    quick: bool = Field(default=False, strict=True)
    start_variant: int | None = Field(None, strict=True, ge=daily_quick.BASE, le=daily_quick.BASE+1023)

    @field_validator("day", mode="before")
    @classmethod
    def calendar_day(cls, value):
        if type(value) is date or isinstance(value, str) and len(value)==10 and value[4]==value[7]=="-":
            return value
        raise ValueError("Use YYYY-MM-DD for dates.")


async def _plan(db, tenant, learner, day, practice=None):
    # A clean first attempt on a later day resolves an earlier mistake.
    history = await db.fetch("""
        SELECT p.topics[c.step_index+1] AS topic, max(c.day) AS practiced,
               max(c.day) FILTER (WHERE NOT c.correct) AS wrong,
               max(c.day) FILTER (WHERE c.correct AND c.attempt=1) AS clean
        FROM school_daily_checks c JOIN school_daily_paths p USING (tenant_id,learner_id,day)
        WHERE c.tenant_id=$1 AND c.learner_id=$2 AND c.day<$3
        GROUP BY 1""", tenant, learner, day)
    cards = await db.fetch("""
        WITH latest AS (
            SELECT DISTINCT ON (card_id) card_id,stage,checked_on
            FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2 AND checked_on<=$3
            ORDER BY card_id,seq DESC
        )
        SELECT c.*, p.topic FROM latest c LEFT JOIN school_community_posts p
          ON p.tenant_id=$1 AND p.id::text=c.card_id AND p.kind='flashcard' AND p.state='published'
        """, tenant, learner, day)
    topics = daily_items.PRACTICE_TOPICS
    practiced, clean, wrong, missed = {}, {}, {}, {}
    for row in history:
        topic = row["topic"]
        if topic not in topics:
            continue
        practiced[topic] = row["practiced"]
        clean[topic] = row["clean"] or date.min
        if row["wrong"] and row["wrong"] > clean[topic] and (day-row["wrong"]).days <= 7:
            wrong[topic] = row["wrong"]
    starter = {c["id"]:c["topic"] for c in CARDS}
    for card in cards:
        topic = starter.get(card["card_id"], card["topic"])
        if topic not in topics:
            continue
        checked = card["checked_on"]
        practiced[topic] = max(practiced.get(topic,date.min),checked)
        if card["stage"]==0 and checked>clean.get(topic,date.min):
            missed[topic] = max(missed.get(topic,date.min),checked)

    practice = practice or await daily_coach.current(db,tenant,learner,day)
    import homework_daily
    plan = daily_coach.select(practice,practiced,clean,wrong,missed)
    return await homework_daily.include(db,tenant,learner,day,plan,practice.plan.waiting)


def item_seed(tenant, learner, day, topic, variant=0):
    variant %= daily_quick.BASE
    key = f"daily-1\0{tenant}\0{learner}\0{day}\0{topic}\0{variant}"
    return sha256(key.encode()).hexdigest()


def item_for(tenant, learner, day, topic, variant=0):
    make = daily_quick.make if variant >= daily_quick.BASE else daily_items.make
    return make(topic, item_seed(tenant,learner,day,topic,variant))


def _current(tenant, learner, day, topic, last, *, quick=False, start_variant=0):
    # An open first retry always uses the exact question in its previous receipt.
    variant = last["variant"] if last else start_variant or (daily_quick.BASE if quick else 0)
    item = item_for(tenant, learner, day, topic, variant)
    if not last or last["correct"] or last["attempt"]%2:
        return variant, item
    # Every second mistake reveals the solution. Give a fresh problem, even
    # when two different seeds happen to produce the same question or answer.
    start = (variant % daily_quick.BASE) + 1
    if quick or variant >= daily_quick.BASE:
        start += daily_quick.BASE
    for candidate in range(start, start+64):
        replacement = item_for(tenant, learner, day, topic, candidate)
        if ((replacement.stem or replacement.prompt)!=(item.stem or item.prompt)
                and replacement.answer!=item.answer):
            return candidate, replacement
    raise HTTPException(503, "Could not generate another question. Try again later.")


async def _state(db, tenant, learner, day, until_step=2, until_attempt=2_147_483_647, *, practice=None):
    plan = await db.fetchrow("""SELECT topics,reasons,start_variants,TRUE AS persisted FROM school_daily_paths
        WHERE tenant_id=$1 AND learner_id=$2 AND day=$3""",tenant,learner,day)
    if not plan:
        return await _plan(db,tenant,learner,day,practice), {}
    # Checks are sequential. A retry can reconstruct its exact historical
    # response using only the last receipt per step up to this submission.
    rows = await db.fetch("""SELECT DISTINCT ON (step_index) step_index,attempt,correct,variant,guide_code
        FROM school_daily_checks WHERE tenant_id=$1 AND learner_id=$2 AND day=$3
        AND (step_index,attempt)<=($4::smallint,$5::integer)
        ORDER BY step_index,attempt DESC""",tenant,learner,day,until_step,until_attempt)
    return plan, {r["step_index"]:dict(r) for r in rows}


def _topics(plan):
    # A persisted plan can name a topic retired by a later deploy. Substitute
    # a supported topic deterministically (same in render and check) instead
    # of 500-ing the student's Daily for the rest of the day.
    supported = daily_items.SUPPORTED_TOPICS
    out = []
    for topic in plan["topics"]:
        if topic in supported and topic not in out:
            out.append(topic)
        else:
            out.append(next(t for t in supported if t not in out
                            and t not in plan["topics"]))
    return out


def _render(tenant, learner, day, plan, rows, *, quick=False):
    completed = sum(r["correct"] for r in rows.values())
    steps = []
    for index,topic in enumerate(_topics(plan)):
        last = rows.get(index)
        start = plan.get("start_variants",(0,0,0))[index]
        _, item = _current(tenant,learner,day,topic,last,quick=quick,start_variant=start)
        tries = last["attempt"] if last else 0
        status = "passed" if index<completed else "next" if index==completed else "locked"
        steps.append(dict(topic=topic, reason=plan["reasons"][index], prompt=item.prompt,
                          unit=item.unit, status=status, tries=tries,
                          worked=item.explanation if status=="passed" else None,
                          hint=item.hint if status=="next" and tries%2 else None))
        if start:
            steps[-1]["start_variant"] = start
        if status=="next" and tries%2:
            steps[-1].update(mistake_guide.public(last.get("guide_code")))
        if item.options:
            steps[-1].update(stem=item.stem,options=list(item.options))
    view = dict(day=day.isoformat(), steps=steps, completed=completed, finished=completed==3)
    if quick:
        view["quick"] = True
    return view


async def _read(db, tenant, learner, *, guided=False, quick=False):
    day = await db.fetchval(TODAY_SQL)
    practice = await daily_coach.current(db,tenant,learner,day) if guided else None
    plan, rows = await _state(db,tenant,learner,day,practice=practice)
    view = _render(tenant,learner,day,plan,rows,quick=quick)
    # Derive links at read time. Marks are never frozen into a plan or replay receipt.
    if guided:
        view["guide"] = await daily_coach.guide(db,tenant,learner,day,plan,practice)
        if view["finished"]:
            # A savepoint isolates this optional read from the daily snapshot.
            # Omit unavailable reviews instead of incorrectly claiming no misses.
            import recall
            try:
                async with db.transaction():
                    view["reviews"] = await recall.daily_reviews(db, tenant, learner, day)
            except Exception as exc:
                logging.getLogger(__name__).warning("Daily review list unavailable (%s)", type(exc).__name__)
    return view


def _stale():
    return HTTPException(409, "Today’s challenge has changed. Reload to continue.")


async def _check(db, tenant, learner, body):
    # Share the learner's card-write lock so a first answer freezes one
    # consistent plan. The caller owns a read-committed transaction.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618027))",
                     f"{len(tenant)}:{tenant}:{learner}")
    day = await db.fetchval(TODAY_SQL)
    if body.day!=day:
        raise _stale()
    index, attempt = body.index, body.tries+1
    digest = sha256(body.request_id.bytes+body.answer.encode()).digest()
    replay = await db.fetchrow("""SELECT day, step_index, attempt, answer_digest
        FROM school_daily_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
        tenant,learner,body.request_id)
    if replay and tuple(replay)!=(day,index,attempt,digest):
        raise _stale()
    boundary = (index,attempt) if replay else ()
    plan, rows = await _state(db,tenant,learner,day,*boundary)
    starts = plan.get("start_variants",[0,0,0])
    topics = _topics(plan)
    if topics[index]!=body.topic or (body.start_variant or 0)!=starts[index]:
        raise _stale()
    last = rows.get(index)
    if replay:
        item = item_for(tenant,learner,day,body.topic,last["variant"])
        correct = last["correct"]
        code = last["guide_code"]
    else:
        if index!=sum(r["correct"] for r in rows.values()) or body.tries!=(last["attempt"] if last else 0):
            raise _stale()
        variant, item = _current(tenant,learner,day,body.topic,last,quick=body.quick,start_variant=starts[index])
        try:
            correct = daily_items.check(item,body.answer)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        # A restored plan can exist even before the first check. Preserve its topics.
        if not plan.get("persisted"):
            await db.execute("""INSERT INTO school_daily_paths(tenant_id,learner_id,day,topics,reasons,start_variants)
                VALUES($1,$2,$3,$4,$5,$6)""",tenant,learner,day,topics,plan["reasons"],starts)
        code = mistake_guide.identify(item,body.answer) if not correct and attempt%2 else None
        await db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest,guide_code)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            RETURNING pg_notify('school_daily_changed',encode(sha256(convert_to(tenant_id,'UTF8')),'hex'))
            """,tenant,learner,day,body.request_id,
            index,attempt,correct,variant,digest,code)
        rows[index] = dict(attempt=attempt, correct=correct, variant=variant,guide_code=code)
    return dict(correct=correct, hint=None if correct else item.hint,
                explanation=item.explanation if correct or attempt%2==0 else None,
                path=_render(tenant,learner,day,plan,rows,quick=body.quick),**mistake_guide.public(code))


def routes(student, teacher, budget):
    router = APIRouter()

    @router.get("/v1/daily-path")
    async def daily(request: Request, guided: bool=False, quick: bool=False, who=Depends(student)):
        await budget(request,who,"daily-path",90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who["tenant_id"],who["subject_id"],guided=guided,quick=quick)

    @router.post("/v1/daily-path/check")
    async def check(body: Check, request: Request, who=Depends(student)):
        await budget(request,who,"daily-check",40)
        if request.query_params:
            raise HTTPException(422,"Send daily answers in the request body.")
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
