"""Private, versioned working copies for currently assigned questions only."""

from dataclasses import dataclass, field
from hashlib import sha256
import json
import re

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

import followups
from learning_progress import SCORED_ATTEMPTS_SQL


QUESTION = r"^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$"
VERSION = r"^[0-9a-f]{64}$"


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    question_id: str = Field(pattern=QUESTION)
    version: str = Field(pattern=VERSION)
    answer: str = Field(max_length=12000, repr=False)

    @field_validator("answer")
    @classmethod
    def text(cls, value):
        if "\x00" in value:
            raise ValueError("Invalid text.")
        return value


# Only the latest follow-up can still be active, even if it has been
# cancelled. A later assignment of the same question starts a fresh interval.
# A teacher submission closes that interval immediately, before it is marked.
# A private save alone does not. Valid scores use the existing consent checks.
_TASKS = """
, latest AS (
    SELECT DISTINCT ON (f.question_id) f.question_id,f.id,f.created_at,f.cancelled_at
    FROM school_followups f JOIN candidates USING (question_id)
    WHERE f.tenant_id=$1 AND f.learner_id=$2
    ORDER BY f.question_id,f.created_at DESC,f.id DESC
), required AS (
    SELECT i.question_id,s.digest,s.published_at FROM school_practice_sets s
    JOIN school_practice_items i USING (tenant_id,learner_id)
    JOIN candidates USING (question_id)
    WHERE s.tenant_id=$1 AND s.learner_id=$2 AND NOT i.optional
), task AS (
    SELECT c.question_id,q.fingerprint,f.id,f.cancelled_at,s.digest,s.published_at,
           greatest(CASE WHEN f.cancelled_at IS NULL THEN f.created_at END,s.published_at) AS opened
    FROM candidates c JOIN school_questions q ON q.id=c.question_id
    LEFT JOIN latest f ON f.question_id=c.question_id
    LEFT JOIN required s ON s.question_id=c.question_id
)
"""
_ACTIVE = """
FROM task t LEFT JOIN school_homework_drafts d
  ON d.tenant_id=$1 AND d.learner_id=$2 AND d.question_id=t.question_id
WHERE t.opened IS NOT NULL
  AND NOT EXISTS (
    SELECT FROM school_attempts a
    WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.question_id=t.question_id
      AND a.created_at>=t.opened AND NOT a.practice_only
  )
  AND NOT EXISTS (
    SELECT FROM (""" + SCORED_ATTEMPTS_SQL + """) graded
    WHERE graded.question_id=t.question_id AND graded.created_at>=t.opened
      AND graded.score BETWEEN 0 AND graded.max_marks
  )
"""
_CURRENT = ("WITH candidates AS (SELECT $3::text AS question_id)" + _TASKS +
            "SELECT t.*,d.assignment_key,d.revision,d.answer" + _ACTIVE)
_DRAFT_IDS = ("""
    WITH candidates AS (
        SELECT question_id FROM school_homework_drafts
        WHERE tenant_id=$1 AND learner_id=$2 AND answer ~ '[^[:space:]]'
    )
""" + _TASKS + "SELECT t.*,d.assignment_key" + _ACTIVE +
    "ORDER BY d.updated_at DESC,t.question_id")


def _hash(*values):
    return sha256(json.dumps(values, separators=(",", ":"), default=str).encode()).hexdigest()


@dataclass(frozen=True, slots=True)
class _Copy:
    key: str
    revision: int
    answer: str = field(repr=False)
    saved: bool

    def token(self, offset=0):
        return _hash("homework-v1", self.key, self.revision + offset)

    def view(self, qid):
        return dict(active=True, question_id=qid, version=self.token(), answer=self.answer)


def _assignment_key(tenant, learner, row):
    return _hash(tenant, learner, row["question_id"], row["fingerprint"], row["id"], row["cancelled_at"],
                 row["digest"], row["published_at"], row["opened"])


async def draft_ids(db, state, tenant, learner):
    """List resumable questions newest first. The query only returns assignment metadata."""
    # Both assignment tables already require a profile. Apply the additional
    # local directory boundary used by followups._roster without another query.
    slots = getattr(state, "local_slots", None)
    key = tenant, learner
    if slots is not None and (key not in slots or key not in getattr(state, "local_names", {})):
        return []
    rows = await db.fetch(_DRAFT_IDS, tenant, learner)
    return [r["question_id"] for r in rows if r["assignment_key"] == _assignment_key(tenant, learner, r)]


async def _current(db, state, tenant, learner, qid):
    if learner not in await followups._roster(db, state, tenant, learner):
        return None
    row = await db.fetchrow(_CURRENT, tenant, learner, qid)
    if not row:
        return None
    key = _assignment_key(tenant, learner, row)
    saved = row["assignment_key"] == key
    # Keep the revision monotonic across replacements, even when the previous
    # assignment is now hidden and a newly assigned question opens blank.
    return _Copy(key, row["revision"] or 0, row["answer"] if saved else "", saved)


async def _lock(db, tenant, learner):
    # Same ordering as ordinary and timed submissions. Use a separate
    # statement before reading to see the transaction that held either lock.
    await db.execute("SELECT pg_advisory_xact_lock_shared(hashtextextended($1,9618029))", tenant)
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1::text||':'||$2::text,9618049))",
                     tenant, learner)


def _conflict():
    return HTTPException(409, "The assignment or draft changed. Reload your saved answer.")


async def _save(db, state, tenant, learner, body):
    await _lock(db, tenant, learner)
    draft = await _current(db, state, tenant, learner, body.question_id)
    if draft is None:
        return {"active":False}
    if body.version != draft.token():
        # A lost PUT response can be retried. Only the immediately preceding
        # token and the exact saved text qualify, never a later A-B-A edit.
        if not (draft.saved and body.version == draft.token(-1) and body.answer == draft.answer):
            raise _conflict()
    if body.answer == draft.answer:
        return draft.view(body.question_id)
    revision = await db.fetchval("""
        INSERT INTO school_homework_drafts AS d
            (tenant_id,learner_id,question_id,assignment_key,revision,answer)
        VALUES ($1,$2,$3,$4,1,$5)
        ON CONFLICT (tenant_id,learner_id,question_id) DO UPDATE
        SET assignment_key=EXCLUDED.assignment_key,revision=d.revision+1,
            answer=EXCLUDED.answer,updated_at=clock_timestamp()
        RETURNING revision
    """, tenant, learner, body.question_id, draft.key, body.answer)
    return _Copy(draft.key, revision, body.answer, True).view(body.question_id)


def relevant(body):
    return bool(re.fullmatch(QUESTION, body.question_id)) or body.homework_version is not None


async def prepare_submit(db, state, tenant, learner, body):
    """Return a prior receipt or consume a verified draft in the caller's transaction."""
    await _lock(db, tenant, learner)
    receipt = await db.fetchrow("""
        SELECT id,question_id=$4 AND answer=$5 AND NOT practice_only
               AND ai_grading_consent=$6 AS matches
        FROM school_attempts WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3
    """, tenant, learner, body.request_id, body.question_id, body.answer, body.ai_grading_consent)
    if receipt:
        if not receipt["matches"]:
            raise HTTPException(409, "Request ID already used for another answer.")
        return receipt["id"]

    draft = await _current(db, state, tenant, learner, body.question_id)
    if body.homework_version is None:
        if draft and draft.saved:
            raise _conflict()
        return None
    if (not draft or not draft.saved or body.homework_version != draft.token()
            or draft.answer != body.answer):
        raise _conflict()
    cleared = await db.fetchval("""
        UPDATE school_homework_drafts SET answer='',revision=revision+1,updated_at=clock_timestamp()
        WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3 AND assignment_key=$4 AND revision=$5
        RETURNING true
    """, tenant, learner, body.question_id, draft.key, draft.revision)
    if not cleared:
        raise _conflict()
    return None


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/homework-draft")
    async def read(request: Request, question_id: str = Query(pattern=QUESTION), who=Depends(student)):
        await budget(request, who, "homework-read", 120)
        if list(request.query_params.multi_items()) != [("question_id", question_id)]:
            raise HTTPException(422, "Choose one question.")
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            draft = await _current(db, state, who["tenant_id"], who["subject_id"], question_id)
            return draft.view(question_id) if draft else {"active":False}

    @router.put("/v1/homework-draft")
    async def save(request: Request, body: Draft, who=Depends(student)):
        await budget(request, who, "homework-write", 90)
        if request.query_params:
            raise HTTPException(422, "Send the draft in the request body only.")
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction():
            return await _save(db, state, who["tenant_id"], who["subject_id"], body)

    return router
