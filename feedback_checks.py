"""Private three-try transfer questions after a published teacher mark."""

import asyncio
from hashlib import sha256
from hmac import compare_digest
import json
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

import bank_grading
import paper_practice
import part_marks

_MAX_REVISION = 2_147_483_647
_LIMIT = 3


class Answer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    attempt_id: UUID
    revision: int = Field(strict=True, ge=1, le=_MAX_REVISION)
    request_id: UUID
    token: str = Field(pattern=r"^[0-9a-f]{64}$")
    answer: Literal["1", "2", "3"] = Field(repr=False)


def _stale():
    return HTTPException(409, "Your feedback or practice changed. Open the latest version.")


def _hash(*values):
    return sha256(json.dumps(values, separators=(",", ":")).encode()).hexdigest()


def _losses(qid, fingerprint, maximum, score, parts):
    """Distinguish an unverified paper from a verified overall-only score."""
    try:
        context = bank_grading.grading_context(
            dict(question_id=qid, fingerprint=fingerprint, max_marks=maximum), with_images=False)
    except (ValueError, OSError):
        return None
    caps = context["parts"]
    if parts is None:
        # Only an officially unsplit question can be targeted from the total.
        # An overall score for a multipart question retains the v1 fallback.
        return {None: (score, maximum)} if caps == {} else {}
    try:
        scores = part_marks.validated(json.loads(parts), caps, score)
    except (TypeError, ValueError, RecursionError):
        return None
    if not scores:
        return None
    return {key:(value, caps[key]) for key, value in scores.items() if value < caps[key]}


async def _held(db, tenant, learner, qid):
    # Keep every feedback check out of an active timed sitting. The ordinary
    # paper-drill rules additionally cover related pending marks and homework.
    if await db.fetchval("""
        SELECT true FROM school_timed_sessions
        WHERE tenant_id=$1 AND learner_id=$2 AND status='active' AND deadline>clock_timestamp()
    """, tenant, learner):
        return True
    family = paper_practice._family(qid)
    rows = await db.fetch(paper_practice.HELD, tenant, learner)
    return any(paper_practice._family(r["question_id"]) == family for r in rows)


async def _lock(db, tenant, learner):
    # Timed start, assignment publication, then whole-answer submission.
    # Each following read uses a fresh statement snapshot after waiting.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618))",
                     f"timed:{len(tenant)}:{tenant}:{learner}")
    await db.execute("SELECT pg_advisory_xact_lock_shared(hashtextextended($1,9618029))", tenant)
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1::text||':'||$2::text,9618049))",
                     tenant, learner)


def _token(seed, key, question, number):
    # Bind an attempt to the exact visible prompt and option order. Neither
    # the solution nor a hash of the correct option is exposed to the client.
    return _hash("feedback-check-v1", seed, key, question.stem, question.options, number)


def _view(seed, key, question, tries, passed):
    import feedback_items
    item = dict(tries=tries, skill=feedback_items.describe(key), stem=question.stem,
                options=list(question.options))
    if passed or tries >= _LIMIT:
        return dict(item, status="passed" if passed else "exhausted",
                    correct_answer=question.options[int(question.answer)-1],
                    explanation=question.explanation)
    return dict(item, status="retry" if tries else "ready", hint=question.hint if tries else None,
                token=_token(seed, key, question, tries+1))


async def _check(db, tenant, learner, attempt_id, revision, body=None):
    import feedback_items
    if body:
        await _lock(db, tenant, learner)
    # Teacher publication takes FOR UPDATE on this attempt. Read the review
    # afterwards, never from the statement that may have waited on its lock.
    row = await db.fetchrow("""
        SELECT a.question_id,a.practice_only,q.fingerprint,q.max_marks
        FROM school_attempts a JOIN school_questions q ON q.id=a.question_id
        WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.id=$3
    """ + (" FOR SHARE OF a" if body else ""), tenant, learner, attempt_id)
    if not row:
        raise HTTPException(404, "Feedback is unavailable.")
    review = await db.fetchrow("""
        SELECT revision,score,part_scores FROM school_reviews
        WHERE attempt_id=$1 ORDER BY revision DESC LIMIT 1
    """, attempt_id)
    if review and review["revision"] != revision:
        raise _stale()
    qid = row["question_id"]
    if (not review or row["practice_only"] or not 0 <= review["score"] < row["max_marks"]
            or not feedback_items.available(qid) or await _held(db, tenant, learner, qid)):
        return {"status":"unavailable"}
    losses = await asyncio.to_thread(_losses, qid, row["fingerprint"], row["max_marks"],
                                     review["score"], review["part_scores"])
    if losses is None:
        return {"status":"unavailable"}

    history = await db.fetch("""
        SELECT check_key,try_no,correct FROM school_feedback_checks
        WHERE tenant_id=$1 AND learner_id=$2 AND attempt_id=$3 AND revision=$4 ORDER BY try_no
    """, tenant, learner, attempt_id, revision)
    seed = _hash("feedback-v1", tenant, learner, str(attempt_id), revision, qid, row["fingerprint"])
    key = history[0]["check_key"] if history else feedback_items.choose(qid, losses, seed)
    if not key:
        return {"status":"unavailable"}
    tries = len(history)
    if any(r["try_no"] != n or r["check_key"] != key or (r["correct"] and n != tries)
           for n,r in enumerate(history, 1)):
        raise _stale()
    # Keep this same original practice item for all three tries. A hint on
    # the first miss remains relevant and cannot expose another paper answer.
    try:
        question = feedback_items.make(key, seed, 1)
    except ValueError:
        # A retired practice version must never be silently remapped to
        # another target or accept a stale answer after a release change.
        return {"status":"unavailable"}
    if len(question.options) != 3 or question.answer not in ("1", "2", "3"):
        return {"status":"unavailable"}
    passed = bool(history and history[-1]["correct"])
    if not body:
        return _view(seed, key, question, tries, passed)

    digest = sha256(body.request_id.bytes + body.token.encode() + body.answer.encode()).digest()
    previous = await db.fetchrow("""
        SELECT attempt_id,revision,check_key,try_no,answer_digest FROM school_feedback_checks
        WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3
    """, tenant, learner, body.request_id)
    if previous:
        if (previous["attempt_id"] != attempt_id or previous["revision"] != revision
                or previous["check_key"] != key or not compare_digest(previous["answer_digest"], digest)
                or not compare_digest(body.token, _token(seed, key, question, previous["try_no"]))):
            raise _stale()
        # A delayed replay must not undo progress made on another device.
        return _view(seed, key, question, tries, passed)
    if passed or tries >= _LIMIT or not compare_digest(body.token, _token(seed, key, question, tries+1)):
        raise _stale()
    correct = body.answer == question.answer
    accepted = await db.fetchval("""
        INSERT INTO school_feedback_checks
            (tenant_id,learner_id,attempt_id,revision,request_id,check_key,try_no,answer_digest,correct)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT DO NOTHING RETURNING true
    """, tenant, learner, attempt_id, revision, body.request_id, key, tries+1, digest, correct)
    if not accepted:
        raise _stale()
    return _view(seed, key, question, tries+1, correct)


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/feedback-check")
    async def read(request: Request, attempt_id: UUID, revision: int = Query(ge=1, le=_MAX_REVISION),
                   who=Depends(student)):
        await budget(request, who, "feedback-check-read", 90)
        query = request.query_params
        if (len(query.multi_items()) != 2 or query["attempt_id"].lower() != str(attempt_id)
                or query["revision"] != str(revision)):
            raise HTTPException(422, "Choose one attempt and revision.")
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _check(db, who["tenant_id"], who["subject_id"], attempt_id, revision)

    @router.post("/v1/feedback-check")
    async def check(request: Request, body: Answer, who=Depends(student)):
        await budget(request, who, "feedback-check-write", 45)
        if request.query_params:
            raise HTTPException(422, "Send practice answers in the request body only.")
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _check(db, who["tenant_id"], who["subject_id"], body.attempt_id, body.revision, body)

    return router
