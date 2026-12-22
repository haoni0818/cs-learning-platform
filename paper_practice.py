"""Unscored practice of one objective response on a published paper image.

A check cannot create an attempt, issue a grade, open discussion or earn XP.
The server owns sequence, image provenance, answer keys and feedback.
"""
from hashlib import sha256
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator

from chapter_run import TOPICS
import learning_links
from learning_progress import SCORED_ATTEMPTS_SQL
import paper_drills as content
import production_bank
import network_papers
import network_run


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    chapter: int = Field(default=1,strict=True,ge=1,le=2)
    unit: int = Field(strict=True, ge=1, le=9)
    key: str = Field(min_length=1, max_length=128, pattern=r"^[!-~]+$")
    tries: int = Field(strict=True, ge=0, le=2147483646)
    request_id: UUID
    answer: str = Field(min_length=1, max_length=64)

    @model_validator(mode="after")
    def chapter_unit(self):
        if self.chapter==1 and self.unit>6:
            raise ValueError("Choose a Chapter 1 topic.")
        return self


def _contents(chapter):
    if chapter==2:
        return network_papers.TOPICS,network_papers.catalog()
    return TOPICS,content.DRILLS


def _stored(chapter,unit):
    return unit+100 if chapter==2 else unit


# Use the same valid-score gate and submission date as full attempts. Do
# not let a pending resubmission be masked by an older successful grade.
# A newer followup supersedes the preceding batch even if later cancelled.
HELD = """
WITH grades AS MATERIALIZED (
    SELECT question_id, id, created_at, score BETWEEN 0 AND max_marks AS valid
    FROM (""" + SCORED_ATTEMPTS_SQL + """) a
), latest AS (
    SELECT DISTINCT ON (question_id) question_id, valid
    FROM grades ORDER BY question_id, created_at DESC, id DESC
), jobs AS (
    SELECT DISTINCT ON (question_id) question_id, created_at, cancelled_at
    FROM school_followups WHERE tenant_id=$1 AND learner_id=$2
    ORDER BY question_id,created_at DESC,id DESC
), tasks AS (
    SELECT question_id,created_at AS assigned FROM jobs WHERE cancelled_at IS NULL
    UNION ALL
    SELECT i.question_id, p.published_at AS assigned
    FROM school_practice_items i JOIN school_practice_sets p USING (tenant_id,learner_id)
    WHERE i.tenant_id=$1 AND i.learner_id=$2
)
SELECT question_id FROM latest WHERE valid IS NOT TRUE
UNION
SELECT question_id FROM tasks t WHERE NOT EXISTS (
    SELECT 1 FROM grades g
     WHERE g.question_id=t.question_id AND g.created_at>=t.assigned AND g.valid
)
UNION
SELECT i.question_id FROM school_timed_sessions s
JOIN school_timed_items i ON i.session_id=s.id
WHERE s.tenant_id=$1 AND s.learner_id=$2 AND s.status='active' AND s.deadline>clock_timestamp()
"""

BANK = """
    SELECT id,fingerprint,
           provenance->>'image_sha256' AS image_sha256,
           (provenance->'question_image'='true'::jsonb) IS TRUE AS published,
           (provenance->'full_bank'='true'::jsonb) IS TRUE AS full_bank
    FROM school_questions WHERE id=ANY($1::text[])
"""
LATEST = """
    SELECT DISTINCT ON (drill_key) drill_key,question_id,unit,attempt,correct
    FROM school_paper_checks WHERE tenant_id=$1 AND learner_id=$2
    ORDER BY drill_key,attempt DESC
"""


def _stale():
    return HTTPException(409, "Your progress or the question has changed. Reload to continue.")


def _family(qid):
    return learning_links.FAMILY.get(qid,qid)


def _matches(d, row):
    if row is None:
        return False
    review=production_bank.screenshot_reviews().get(d.question_id)
    if review:
        return (row["fingerprint"]==review["question_fingerprint"]
                and d.image_sha256==review["png_sha256"])
    return (row["published"] and row["full_bank"]
            and row["image_sha256"]==d.image_sha256)


async def _verify(d, row):
    # The screen is only shown when the exact reviewed image can still be
    # retrieved via the ordinary student image route. Never grade stale crops.
    try:
        blob=await production_bank.practice_image(d.question_id,row["fingerprint"],
                                                 row["published"],row["full_bank"])
    except HTTPException as exc:
        if exc.status_code!=503:
            raise
        blob=None
    if not blob or sha256(blob).hexdigest()!=d.image_sha256:
        raise HTTPException(503,"The original image could not be verified. Please try again later.")


async def _state(db,tenant,learner,chapter=1):
    # A combined Today snapshot checks the Ch. 1 and Ch. 2 registries once.
    drills=(*content.DRILLS,*network_papers.catalog()) if chapter is None else _contents(chapter)[1]
    ids=list({d.question_id for d in drills})
    bank={r["id"]:r for r in await db.fetch(BANK,ids)}
    held={_family(r["question_id"]) for r in await db.fetch(HELD,tenant,learner)}
    latest={r["drill_key"]:r for r in await db.fetch(LATEST,tenant,learner)}
    return bank,held,latest


def _plan(unit, bank, held, latest, chapter=1, lessons=None):
    topics,drills=_contents(chapter)
    stats=[dict(unit=n,topic=t,total=0,passed=0,blocked=0,pending=0) for n,t in enumerate(topics,1)]
    resume=None
    fresh=None
    best=-1
    for d in drills:
        if not _matches(d,bank.get(d.question_id)):
            continue
        counter=stats[topics.index(d.topic)]
        counter["total"]+=1
        record=latest.get(d.key)
        if record and (record["question_id"]!=d.question_id or record["unit"]!=_stored(chapter,counter["unit"])):
            raise HTTPException(503,"Question versions differ. Ask your teacher to check the catalogue.")
        if record and record["correct"]:
            counter["passed"]+=1
        elif _family(d.question_id) in held:
            counter["blocked"]+=1
        elif record:
            # A wrong first try counts even before the first pass. Never
            # promote a held item or send its answer, hint or feedback here.
            counter["pending"]+=1
            if unit==counter["unit"]:
                resume=resume or d
        elif unit==counter["unit"]:
            # The most retries on a linked lesson step decide ties between
            # fresh parts. An unfinished paper correction always goes first.
            history=lessons.get((unit,d.skill)) if lessons and chapter==2 else None
            weight=history["attempt"]-int(history["correct"]) if history else 0
            if weight>best:
                best,fresh=weight,d
    return stats,resume or fresh


def network_overview(stats,lessons):
    # A recommendation only directs the learner to a topic. Opening and
    # submitting both re-check holds, eligibility and image provenance.
    available=[g for g in stats if g["total"]>g["passed"]+g["blocked"]]
    def rank(g):
        unit=g["unit"]
        seen=[r for (u,_),r in lessons.items() if u==unit]
        return (bool(g["pending"]),bool(g["passed"]),sum(r["correct"] for r in seen)==3,
                sum(r["attempt"]-int(r["correct"]) for r in seen),len(seen),-unit)
    lead=max(available,key=rank,default=None)
    return dict(chapter=2,recommended=lead["unit"] if lead else None,
                total=sum(g["total"] for g in stats),completed=sum(g["passed"] for g in stats),
                pending=sum(g["pending"] for g in stats),blocked=sum(g["blocked"] for g in stats))


async def _read(db,tenant,learner,unit,chapter=1):
    bank,held,latest=await _state(db,tenant,learner,chapter)
    lessons=await network_run._latest(db,tenant,learner) if chapter==2 else {}
    stats,d=_plan(unit,bank,held,latest,chapter,lessons)
    item=None
    if d:
        await _verify(d,bank[d.question_id])
        tries=latest[d.key]["attempt"] if d.key in latest else 0
        item=dict(unit=unit,key=d.key,topic=d.topic,question_id=d.question_id,part=d.part,
                  task=d.task,start=d.start,end=d.end,format=d.format,tries=tries,
                  hint=d.hint if tries else None)
        if chapter==2:
            item["chapter"]=2
            if d.format=="choice":
                item["options"]=network_papers.selection(d,tenant,learner)
    if chapter==2:
        for g in stats:
            g["title"]=network_papers.TITLES[g["unit"]-1]
        return dict(units=stats,unit=unit,item=item,**network_overview(stats,lessons))
    return dict(units=stats,unit=unit,item=item,completed=sum(s["passed"] for s in stats),
                total=sum(s["total"] for s in stats))


def _result(d,unit,tries,correct):
    return dict(unit=unit,key=d.key,tries=tries,correct=correct,
                hint=None if correct else d.hint,
                explanation=d.explanation if correct else None)


async def _check(db,tenant,learner,body):
    # Also taken by whole-paper submission. A formal answer that commits
    # first must already block this check, including same-ID retries.
    # Take the timed-session lock first. Expiry can update a session row
    # that marking holds before it acquires the paper-submission lock.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618))",
                     f"timed:{len(tenant)}:{tenant}:{learner}")
    await db.execute("""SELECT pg_advisory_xact_lock(
        hashtextextended($1::text||':'||$2::text,9618049))""",tenant,learner)
    old=await db.fetchrow("""SELECT drill_key,question_id,unit,attempt,correct,answer_digest
        FROM school_paper_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
        tenant,learner,body.request_id)
    chapter=body.chapter
    topics,drills=_contents(chapter)
    stored=_stored(chapter,body.unit)
    bank,held,latest=await _state(db,tenant,learner,chapter)
    digest=sha256(body.request_id.bytes+body.answer.encode("utf8")).digest()
    used=body.tries+1
    if old:
        d=next((d for d in drills if d.key==body.key),None)
        if (not d or (old["unit"],old["drill_key"],old["question_id"],old["attempt"],old["answer_digest"])
                != (stored,body.key,d.question_id,used,digest)
                or topics[body.unit-1]!=d.topic or _family(d.question_id) in held
                or not _matches(d,bank.get(d.question_id))):
            raise _stale()
        await _verify(d,bank[d.question_id])
        return _result(d,body.unit,used,old["correct"])
    lessons=await network_run._latest(db,tenant,learner) if chapter==2 else {}
    _,d=_plan(body.unit,bank,held,latest,chapter,lessons)
    if not d or d.key!=body.key or body.tries!=latest.get(body.key,{}).get("attempt",0):
        raise _stale()
    try:
        correct=(network_papers.check(d,tenant,learner,body.answer) if chapter==2
                 else content.check(d,body.answer))
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    await _verify(d,bank[d.question_id])
    await db.execute("""INSERT INTO school_paper_checks
          (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)""",tenant,learner,body.request_id,d.key,
          d.question_id,stored,used,correct,digest)
    return _result(d,body.unit,used,correct)


def routes(student,budget):
    router=APIRouter(prefix="/v1/paper-drill")

    @router.get("")
    async def read(request:Request,unit:int=Query(0,ge=0,le=9),
                   chapter:int=Query(1,ge=1,le=2),who=Depends(student)):
        if chapter==1 and unit>6:
            raise HTTPException(422,"Choose a Chapter 1 topic.")
        await budget(request,who,"paper-drill-read",100)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who["tenant_id"],who["subject_id"],unit,chapter)

    @router.post("/check")
    async def check(request:Request,body:Check,who=Depends(student)):
        await budget(request,who,"paper-drill-check",45)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
