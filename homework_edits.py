"""Append-only changes to a student's latest unmarked teacher submission."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

import homework_drafts
from learning_progress import SCORED_ATTEMPTS_SQL


class Edit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    attempt_id: UUID
    revision: int = Field(strict=True, ge=0, le=2_147_483_646)
    request_id: UUID
    answer: str = Field(strict=True, min_length=1, max_length=12000, repr=False)

    @field_validator("answer")
    @classmethod
    def nonblank(cls, value):
        if not value.strip() or "\x00" in value:
            raise ValueError("Enter your answer.")
        return value


# Both student and teacher see one version in a single statement snapshot.
# Leave school_attempts.answer unchanged for the original request's replay.
LATEST = """
    LEFT JOIN LATERAL (
        SELECT e.answer,e.revision FROM school_homework_edits e
        WHERE e.tenant_id=a.tenant_id AND e.learner_id=a.learner_id AND e.attempt_id=a.id
        ORDER BY e.revision DESC LIMIT 1
    ) edited ON true
"""

# Same two assignment sources as homework_drafts. Take cancellation into
# account *after* finding the latest assignment. Never revive an older one.
# An earlier valid mark, including zero, can already close the task even
# if the learner later chose to submit another answer for private practice.
# The owner parameters are $1 (class) and $2 (student) in all callers.
ELIGIBLE = """
    NOT a.practice_only AND NOT a.ai_grading_consent
    AND NOT EXISTS (SELECT FROM school_reviews WHERE attempt_id=a.id)
    AND NOT EXISTS (SELECT FROM school_timed_marks WHERE attempt_id=a.id)
    AND NOT EXISTS (
        SELECT FROM school_timed_sessions
        WHERE tenant_id=a.tenant_id AND learner_id=a.learner_id
          AND status='active' AND deadline>statement_timestamp()
    )
    AND NOT EXISTS (
        SELECT FROM school_attempts newer
        WHERE newer.tenant_id=a.tenant_id AND newer.learner_id=a.learner_id
          AND newer.question_id=a.question_id AND (newer.created_at,newer.id)>(a.created_at,a.id)
    )
    AND EXISTS (
        SELECT FROM (
            SELECT greatest(
                (SELECT CASE WHEN f.cancelled_at IS NULL THEN f.created_at END
                   FROM school_followups f
                  WHERE f.tenant_id=a.tenant_id AND f.learner_id=a.learner_id
                    AND f.question_id=a.question_id
                  ORDER BY f.created_at DESC,f.id DESC LIMIT 1),
                (SELECT s.published_at FROM school_practice_sets s
                    JOIN school_practice_items i USING (tenant_id,learner_id)
                  WHERE s.tenant_id=a.tenant_id AND s.learner_id=a.learner_id
                    AND i.question_id=a.question_id AND NOT i.optional)
            ) AS opened
        ) task
        WHERE a.created_at>=task.opened
          AND NOT EXISTS (
              SELECT FROM (""" + SCORED_ATTEMPTS_SQL + """) graded
              WHERE graded.question_id=a.question_id AND graded.created_at>=task.opened
                AND graded.score BETWEEN 0 AND graded.max_marks
          )
    )
"""


def _stale():
    return HTTPException(409, "Your submission or homework status changed. Check the latest version.")


async def _save(db, state, tenant, learner, body):
    # Match the timed paper and submission lock order. Lock the attempt
    # before a separate read so a competing teacher publication is visible.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618))",
                     f"timed:{len(tenant)}:{tenant}:{learner}")
    await homework_drafts._lock(db, tenant, learner)
    owner = tenant, learner, body.attempt_id
    slots = getattr(state, "local_slots", None)
    if slots is not None and ((tenant, learner) not in slots or
                              (tenant, learner) not in getattr(state, "local_names", {})):
        raise HTTPException(404, "Submission unavailable.")
    if not await db.fetchval("""
        SELECT true FROM school_attempts WHERE tenant_id=$1 AND learner_id=$2 AND id=$3 FOR UPDATE
    """, *owner):
        raise HTTPException(404, "Submission unavailable.")

    # A replay can confirm a committed write after the teacher has marked it.
    # Never return the text of an older revision or treat a replay as a write.
    replay = await db.fetchrow("""
        SELECT revision,attempt_id=$3 AND answer=$4 AS matches
        FROM school_homework_edits WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$5
    """, *owner, body.answer, body.request_id)
    if replay:
        if not replay["matches"] or replay["revision"] != body.revision + 1:
            raise _stale()
        return dict(attempt_id=body.attempt_id, answer_revision=replay["revision"])

    current = await db.fetchval("""
        SELECT coalesce(edited.revision,0) FROM school_attempts a
    """ + LATEST + """
        WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.id=$3 AND """ + ELIGIBLE, *owner)
    if current != body.revision:
        raise _stale()

    # Match the scoped job/review invalidation. No answer, attempt ID or
    # learner name is included. PostgreSQL delivers the event after commit.
    await db.execute("""
        INSERT INTO school_homework_edits(tenant_id,learner_id,attempt_id,revision,request_id,answer)
        VALUES ($1,$2,$3,$4,$5,$6)
        RETURNING pg_notify('school_attempt_changed',
            encode(sha256(convert_to(tenant_id,'UTF8')),'hex') || ':' ||
            encode(sha256(convert_to(tenant_id || '/' || learner_id,'UTF8')),'hex'))
    """, *owner, current+1, body.request_id, body.answer)
    return dict(attempt_id=body.attempt_id, answer_revision=current+1)


def routes(student, budget):
    router = APIRouter()

    @router.put("/v1/homework-edit")
    async def save(request: Request, body: Edit, who=Depends(student)):
        await budget(request, who, "homework-edit", 30)
        if request.query_params:
            raise HTTPException(422, "Send the edited answer in the request body only.")
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _save(db, state, who["tenant_id"], who["subject_id"], body)

    return router
