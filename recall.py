"""Private spaced practice from chapter, daily and corrected paper mistakes.

No action on the practice schedule can change marks, mastery, or rewards. Reads
derive enrolment from immutable source receipts, so no backfill or scheduled job
is required. A later source error starts a new cycle for that topic and skill.
"""
from datetime import date, timedelta
from hashlib import sha256
from random import Random
from secrets import compare_digest, token_hex
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

import chapter_run
import daily_items
import daily_path
import mistake_guide
import paper_drills
import paper_variants

TODAY_SQL = daily_path.TODAY_SQL
INTERVALS = (1, 3, 7)
PAPER_PREFIX = "paper:"
PRACTICE_NONCE = r"^[0-9a-f]{96}$"


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(min_length=1, max_length=80)
    skill: int = Field(strict=True, ge=0, le=4)
    token: str = Field(min_length=64, max_length=64, pattern=r"^[0-9a-f]{64}$")
    request_id: UUID
    answer: str = Field(min_length=1, max_length=32)


class PracticeAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(min_length=1, max_length=80)
    skill: int = Field(strict=True, ge=0, le=4)
    nonce: str = Field(pattern=PRACTICE_NONCE)
    answer: str = Field(min_length=1, max_length=32)


def _paper(topic, skill):
    if skill != 4 or not topic.startswith(PAPER_PREFIX):
        return None
    key = topic[len(PAPER_PREFIX):]
    drill = next((d for d in paper_drills.DRILLS if d.key == key), None)
    if drill is None:
        raise _stale()
    return drill


def _label(topic, skill):
    drill = _paper(topic,skill)
    if drill:
        return paper_variants.label(drill.key)
    return chapter_run.SKILLS[chapter_run.TOPICS.index(topic)][skill] if skill < 4 else topic


def _due(day, stage):
    return day + timedelta(days=INTERVALS[stage]) if stage < 3 else None


def item_for(tenant, learner, topic, skill, day, variant):
    key = f"9618-recall-v1:{len(tenant)}:{tenant}:{len(learner)}:{learner}:{topic}:{skill}:{day}:{variant}"
    if skill < 4:
        return daily_items._BUILDERS[topic](Random(key),skill)
    drill = _paper(topic,skill)
    if drill:
        seed = sha256(f"{key}:{drill.question_id}".encode()).hexdigest()
        return paper_variants.make(drill.key,seed)
    return daily_items.make(topic,sha256(key.encode()).hexdigest())


def _changed(question, earlier):
    # A shuffled list of answer choices is not a fresh stem.
    return all((question.stem or question.prompt)!=(q.stem or q.prompt)
               and question.answer!=q.answer for q in earlier)


async def _paper_sources(db, tenant, learner, day):
    # A pass, not the original miss, anchors the first interval. The unique
    # pass index bounds this scan even for a drill with many prior retries.
    rows = await db.fetch("""
        SELECT p.drill_key,p.question_id,p.unit,p.request_id,
               (p.checked_at AT TIME ZONE 'Asia/Shanghai')::date AS day
          FROM school_paper_checks p
         WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.correct AND p.attempt>1
           AND (p.checked_at AT TIME ZONE 'Asia/Shanghai')::date <= $3
           AND EXISTS (
               SELECT 1 FROM school_paper_checks m
                WHERE m.tenant_id=p.tenant_id AND m.learner_id=p.learner_id
                  AND m.drill_key=p.drill_key AND m.question_id=p.question_id
                  AND m.unit=p.unit AND NOT m.correct AND m.attempt<p.attempt
                  AND m.checked_at<=p.checked_at
           )""",tenant,learner,day)
    catalog = {d.key:d for d in paper_drills.DRILLS}
    found = {}
    for row in rows:
        drill = catalog.get(row["drill_key"])
        if (not drill or drill.question_id != row["question_id"]
                or drill.topic != chapter_run.TOPICS[row["unit"]-1]):
            continue
        topic = PAPER_PREFIX + drill.key
        if len(topic) <= 80:
            found[topic,4] = dict(source="paper",request_id=row["request_id"],day=row["day"])
    return found


async def _sources(db, tenant, learner, day):
    # Each base skill and the later mixed challenge may refer to the same skill.
    # The mixed selector is fixed once all 24 foundation steps have passed.
    found = {}
    wrong = await db.fetch("""
        SELECT DISTINCT ON (unit,step) unit,step,attempt,variant,request_id,
            (checked_at AT TIME ZONE 'Asia/Shanghai')::date AS day
          FROM school_chapter_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND NOT correct
           AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date <= $3
         ORDER BY unit,step,attempt DESC""",tenant,learner,day)
    steps = await chapter_run._latest(db,tenant,learner) if any(r["unit"]==7 for r in wrong) else {}
    for row in wrong:
        unit, step = row["unit"], row["step"]
        topic = chapter_run.TOPICS[step if unit==7 else unit-1]
        if unit==7 and any((step+1,i) not in steps for i in range(4)):
            continue
        skill = chapter_run._skill(steps,unit,step)
        key = topic,skill
        if key not in found or found[key]["day"]<=row["day"]:
            found[key] = dict(row,source="chapter")

    # One row per failed daily variant, newest first. Daily variants can change
    # the skill after two errors, so collapsing by day alone loses information.
    wrong = await db.fetch("""
        SELECT c.day,c.variant,c.request_id,p.topics[c.step_index+1] AS topic
          FROM (SELECT DISTINCT ON (day,step_index,variant)
                    day,step_index,variant,request_id,tenant_id,learner_id
                  FROM school_daily_checks
                 WHERE tenant_id=$1 AND learner_id=$2 AND NOT correct AND day<=$3
                 ORDER BY day DESC,step_index,variant DESC,attempt DESC) c
          JOIN school_daily_paths p USING(tenant_id,learner_id,day)
         ORDER BY c.day DESC,c.step_index,c.variant DESC""",tenant,learner,day)
    for row in wrong:
        topic = row["topic"]
        if topic not in daily_items.PRACTICE_TOPICS:
            continue
        seed = daily_path.item_seed(tenant,learner,row["day"],topic,row["variant"])
        key = topic,daily_items.skill_for(topic,seed)
        # Same-day sources have no shared time ordering. Prefer chapter practice
        # deterministically, never rank the learner by the number of errors.
        if key not in found or found[key]["day"]<row["day"]:
            found[key] = dict(row,source="daily")
    found.update(await _paper_sources(db,tenant,learner,day))
    return found


async def _state(db, tenant, learner, day):
    sources = await _sources(db,tenant,learner,day)
    history = {}
    if sources:
        rows = await db.fetch("""
            SELECT DISTINCT ON (topic,skill) topic,skill,source_id,source_day,
                   review_day,variant,stage,correct,guide_code
              FROM school_recall_checks
             WHERE tenant_id=$1 AND learner_id=$2 AND review_day<=$3
             ORDER BY topic,skill,review_day DESC""",tenant,learner,day)
        history = {(r["topic"],r["skill"]):r for r in rows}
    return sources,history


def _entry(key, source, prior, day):
    topic,skill = key
    active = prior and prior["source_id"]==source["request_id"] and prior["source_day"]==source["day"]
    stage = prior["stage"] if active else 0
    last = prior["review_day"] if active else None
    due = _due(last or source["day"],stage)
    status = "kept" if not due else "due" if due<=day else "waiting"
    entry = dict(topic=topic,skill=skill,label=_label(topic,skill),
                 source=source["source"],source_day=source["day"],stage=stage,
                 due_on=due,status=status,last_on=last,last_correct=prior["correct"] if active else None)
    drill = _paper(topic,skill)
    if drill:
        entry.update(display_topic=drill.topic,question_id=drill.question_id,part=drill.part)
    return entry


async def _read(db, tenant, learner, summary=False):
    day = await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day)
    items = [_entry(key,src,history.get(key),day) for key,src in sources.items()]
    counts = {name:sum(i["status"]==name for i in items) for name in ("due","waiting","kept")}
    upcoming = [i["due_on"] for i in items if i["status"]=="waiting"]
    result = dict(day=day,next_on=min(upcoming,default=None),
                  reviewed_today=sum(r["review_day"]==day for r in history.values()),**counts)
    if not summary:
        items.sort(key=lambda i:(i["due_on"] or date.max,i["stage"],i["topic"],i["skill"]))
        # Only a past *review* has a worked solution here, never a pending
        # exercise or the student's original wrong entry.
        for entry in items:
            if entry["last_on"] and entry["status"]!="due":
                key = entry["topic"],entry["skill"]
                prior = history[key]
                q = item_for(tenant,learner,*key,prior["review_day"],prior["variant"])
                entry["review"] = dict(prompt=q.prompt,worked=q.explanation,
                                       **mistake_guide.public(prior["guide_code"],brief=True))
        result["items"] = items
    return result


def _stale():
    return HTTPException(409,"Review schedule updated. Return to Mistakes.")


def _previous(tenant, learner, topic, skill, source, prior):
    # Paper reviews use original local templates. Only the identity and the
    # correction date are needed from the receipt, never a submitted answer.
    avoid = []
    if source["source"]=="chapter":
        old = chapter_run.item_for(tenant,learner,source["unit"],source["step"],source["variant"],skill)
        avoid.append(old)
    elif source["source"]=="daily":
        old = daily_path.item_for(tenant,learner,source["day"],topic,source["variant"])
        avoid.append(old)
    if prior:
        avoid.append(item_for(tenant,learner,topic,skill,prior["review_day"],prior["variant"]))
    return avoid


def _scheduled(tenant, learner, topic, skill, day, avoid):
    drill = _paper(topic,skill)
    for variant in range(256):
        q = item_for(tenant,learner,topic,skill,day,variant)
        if drill and ((q.stem or q.prompt)==drill.task or q.answer==drill.answer):
            continue
        if _changed(q,avoid):
            return q,variant
    raise HTTPException(503,"No new question available. Please try again later.")


def _view(entry,day,q):
    view = dict(day=day,topic=entry["topic"],skill=entry["skill"],label=entry["label"],
                stage=entry["stage"],prompt=q.prompt,stem=q.stem,unit=q.unit,
                options=list(q.options),format=q._notation)
    if entry["source"]=="paper":
        view.update(source="paper",display_topic=entry["display_topic"])
    return view


async def _challenge(db, tenant, learner, topic, skill):
    day = await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day)
    key = topic,skill
    source,prior = sources.get(key),history.get(key)
    if not source:
        raise _stale()
    entry = _entry(key,source,prior,day)
    if entry["status"]!="due":
        raise _stale()
    avoid = _previous(tenant,learner,topic,skill,source,prior)
    q,variant = _scheduled(tenant,learner,topic,skill,day,avoid)
    view = _view(entry,day,q)
    # Preserve the original precondition for already-open scheduled reviews.
    view["token"] = sha256(f"{len(tenant)}:{tenant}:{len(learner)}:{learner}:{source['source']}:{source['request_id']}:{source['day']}:{day}:{topic}:{skill}:{variant}:{q.prompt}".encode()).hexdigest()
    return view,q,source,variant


def _grade(drill,q,answer):
    try:
        correct = (paper_variants.check if drill else daily_items.check)(q,answer)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    return correct,None if correct else mistake_guide.identify(q,answer)


async def _practice(db, tenant, learner, topic, skill, nonce=None, answer=None):
    """Optional extra variants. Both operations use a fresh, read-only snapshot."""
    day = await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day)
    key = topic,skill
    source,prior = sources.get(key),history.get(key)
    if not source:
        raise _stale()
    entry = _entry(key,source,prior,day)
    if entry["status"]=="due":
        raise _stale()

    avoid = _previous(tenant,learner,topic,skill,source,prior)
    # Never use the next scheduled question in free practice, even if two
    # independent random seeds happen to draw the same small-domain item.
    if entry["due_on"]:
        reserved,_ = _scheduled(tenant,learner,topic,skill,entry["due_on"],avoid)
        avoid.append(reserved)

    def generate(salt):
        # A scheduled variant is always an integer. Bind the practice
        # precondition to this student's cycle and Shanghai day across workers.
        item = item_for(tenant,learner,topic,skill,day,"extra-v1:"+salt)
        binding = (tenant,learner,topic,skill,day,source["source"],source["request_id"],
                   source["day"],entry["last_on"],entry["stage"],salt,item.prompt)
        return item,salt+sha256(repr(binding).encode()).hexdigest()

    def fresh(item):
        return all((item.stem or item.prompt)!=(old.stem or old.prompt) for old in avoid)

    if nonce:
        earlier,expected = generate(nonce[:32])
        if not compare_digest(nonce,expected) or not fresh(earlier):
            raise _stale()
        if answer is not None:
            correct,code = _grade(_paper(topic,skill),earlier,answer)
            return dict(correct=correct,worked=earlier.explanation,
                        **mistake_guide.public(code,brief=True))
        avoid.append(earlier)

    for attempt in range(128):
        q,nonce = generate(token_hex(16))
        # Multiple-choice or small integer domains can exhaust every answer.
        # A different stem is mandatory even in that case.
        if _changed(q,avoid) or (attempt>=32 and fresh(q)):
            return dict(**_view(entry,day,q),nonce=nonce,hint=q.hint)
    raise HTTPException(503,"No new question available. Please try again later.")


async def _item(db, tenant, learner, topic, skill):
    return (await _challenge(db,tenant,learner,topic,skill))[0]


def _result(topic, skill, day, q, correct, stage, code):
    result = dict(topic=topic,skill=skill,label=_label(topic,skill),day=day,
                  correct=correct,stage=stage,due_on=_due(day,stage),worked=q.explanation,
                  **mistake_guide.public(code,brief=True))
    drill = _paper(topic,skill)
    if drill:
        result.update(source="paper",display_topic=drill.topic)
    return result


async def _check(db, tenant, learner, body):
    # Use existing source locks in fixed order, so a newly recorded miss
    # and a review cannot race. Caller owns the read-committed transaction.
    for salt in (9618027,9618045):
        await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,$2))",
                         f"{len(tenant)}:{tenant}:{learner}",salt)
    topic,skill = body.topic,body.skill
    drill = _paper(topic,skill)
    if drill:
        # Use the exact owner key and salt of paper_practice._check.
        await db.execute("""SELECT pg_advisory_xact_lock(
            hashtextextended($1::text||':'||$2::text,9618049))""",tenant,learner)
    digest = sha256(body.request_id.bytes+bytes.fromhex(body.token)+body.answer.encode()).digest()
    old = await db.fetchrow("""SELECT topic,skill,source_id,source_day,variant,review_day,correct,stage,guide_code,answer_digest
          FROM school_recall_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
          tenant,learner,body.request_id)
    if old:
        if (topic,skill,digest)!=(old["topic"],old["skill"],old["answer_digest"]):
            raise _stale()
        if drill:
            sources = await _paper_sources(db,tenant,learner,old["source_day"])
            anchor = sources.get((topic,skill))
            if not anchor or (anchor["request_id"],anchor["day"])!=(old["source_id"],old["source_day"]):
                raise _stale()
        q = item_for(tenant,learner,topic,skill,old["review_day"],old["variant"])
        return _result(topic,skill,old["review_day"],q,old["correct"],old["stage"],old["guide_code"])
    view,q,source,variant = await _challenge(db,tenant,learner,topic,skill)
    if view["token"]!=body.token:
        raise _stale()
    correct,code = _grade(drill,q,body.answer)
    stage = view["stage"]+1 if correct else 0
    await db.execute("""INSERT INTO school_recall_checks
          (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,
           variant,correct,stage,answer_digest,guide_code)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)""",
          tenant,learner,body.request_id,topic,skill,source["request_id"],source["day"],
          view["day"],variant,correct,stage,digest,code)
    return _result(topic,skill,view["day"],q,correct,stage,code)


def routes(student,budget):
    router = APIRouter(prefix="/v1/recall")

    async def read(request,who,fn,*args):
        await budget(request,who,"recall-read",180)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await fn(db,who["tenant_id"],who["subject_id"],*args)

    @router.get("")
    async def notebook(request:Request,who=Depends(student)):
        return await read(request,who,_read)

    @router.get("/summary")
    async def summary(request:Request,who=Depends(student)):
        return await read(request,who,_read,True)

    @router.get("/item")
    async def item(request:Request,topic:str=Query(min_length=1,max_length=80),
                   skill:int=Query(ge=0,le=4),who=Depends(student)):
        return await read(request,who,_item,topic,skill)

    @router.get("/practice")
    async def practice(request:Request,topic:str=Query(min_length=1,max_length=80),
                       skill:int=Query(ge=0,le=4),last:str|None=Query(None,pattern=PRACTICE_NONCE),
                       who=Depends(student)):
        return await read(request,who,_practice,topic,skill,last)

    @router.post("/practice")
    async def practice_answer(request:Request,body:PracticeAnswer,who=Depends(student)):
        return await read(request,who,_practice,body.topic,body.skill,body.nonce,body.answer)

    @router.post("/check")
    async def check(request:Request,body:Check,who=Depends(student)):
        await budget(request,who,"recall-check",90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
