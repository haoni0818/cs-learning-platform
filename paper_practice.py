"""Unscored practice of one objective response on a published paper image.

A check cannot create an attempt, issue a grade, open discussion or earn XP.
The server owns sequence, image provenance, answer keys and feedback.
"""
from hashlib import sha256
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from chapter_run import TOPICS
import learning_links
from learning_progress import SCORED_ATTEMPTS_SQL
import paper_drills as content
import production_bank


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unit: int = Field(strict=True, ge=1, le=6)
    key: str = Field(min_length=1, max_length=128, pattern=r"^[!-~]+$")
    tries: int = Field(strict=True, ge=0, le=2147483646)
    request_id: UUID
    answer: str = Field(min_length=1, max_length=64)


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


async def _state(db,tenant,learner):
    ids=list({d.question_id for d in content.DRILLS})
    bank={r["id"]:r for r in await db.fetch(BANK,ids)}
    held={_family(r["question_id"]) for r in await db.fetch(HELD,tenant,learner)}
    latest={r["drill_key"]:r for r in await db.fetch(LATEST,tenant,learner)}
    return bank,held,latest


def _plan(unit, bank, held, latest):
    stats=[dict(unit=n,topic=t,total=0,passed=0,blocked=0,pending=0) for n,t in enumerate(TOPICS,1)]
    resume=None
    fresh=None
    for d in content.DRILLS:
        if not _matches(d,bank.get(d.question_id)):
            continue
        counter=stats[TOPICS.index(d.topic)]
        counter["total"]+=1
        record=latest.get(d.key)
        if record and (record["question_id"]!=d.question_id or record["unit"]!=counter["unit"]):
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
            fresh=fresh or d
    return stats,resume or fresh


async def _read(db,tenant,learner,unit):
    bank,held,latest=await _state(db,tenant,learner)
    stats,d=_plan(unit,bank,held,latest)
    item=None
    if d:
        await _verify(d,bank[d.question_id])
        tries=latest[d.key]["attempt"] if d.key in latest else 0
        item=dict(unit=unit,key=d.key,topic=d.topic,question_id=d.question_id,part=d.part,
                  task=d.task,start=d.start,end=d.end,format=d.format,tries=tries,
                  hint=d.hint if tries else None)
    return dict(units=stats,unit=unit,item=item,completed=sum(s["passed"] for s in stats),
                total=sum(s["total"] for s in stats))


def _result(d,unit,tries,correct):
    return dict(unit=unit,key=d.key,tries=tries,correct=correct,
                hint=None if correct else d.hint,
                explanation=d.explanation if correct else None)


async def _check(db,tenant,learner,body):
    # Also taken by whole-paper submission. A formal answer that commits
    # first must already block this check, including same-ID retries.
    await db.execute("""SELECT pg_advisory_xact_lock(
        hashtextextended($1::text||':'||$2::text,9618049))""",tenant,learner)
    old=await db.fetchrow("""SELECT drill_key,question_id,unit,attempt,correct,answer_digest
        FROM school_paper_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
        tenant,learner,body.request_id)
    bank,held,latest=await _state(db,tenant,learner)
    digest=sha256(body.request_id.bytes+body.answer.encode("utf8")).digest()
    used=body.tries+1
    if old:
        d=next((d for d in content.DRILLS if d.key==body.key),None)
        if (not d or (old["unit"],old["drill_key"],old["question_id"],old["attempt"],old["answer_digest"])
                != (body.unit,body.key,d.question_id,used,digest)
                or TOPICS[body.unit-1]!=d.topic or _family(d.question_id) in held
                or not _matches(d,bank.get(d.question_id))):
            raise _stale()
        await _verify(d,bank[d.question_id])
        return _result(d,body.unit,used,old["correct"])
    _,d=_plan(body.unit,bank,held,latest)
    if not d or d.key!=body.key or body.tries!=latest.get(body.key,{}).get("attempt",0):
        raise _stale()
    try:
        correct=content.check(d,body.answer)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    await _verify(d,bank[d.question_id])
    await db.execute("""INSERT INTO school_paper_checks
          (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)""",tenant,learner,body.request_id,d.key,
          d.question_id,body.unit,used,correct,digest)
    return _result(d,body.unit,used,correct)


def routes(student,budget):
    router=APIRouter(prefix="/v1/paper-drill")

    @router.get("")
    async def read(request:Request,unit:int=Query(0,ge=0,le=6),who=Depends(student)):
        await budget(request,who,"paper-drill-read",100)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who["tenant_id"],who["subject_id"],unit)

    @router.post("/check")
    async def check(request:Request,body:Check,who=Depends(student)):
        await budget(request,who,"paper-drill-check",45)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
