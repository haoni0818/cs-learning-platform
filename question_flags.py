"""A personal review list shared by homework and ordinary past papers."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

import feedback_checks
import homework_edits
from homework_drafts import QUESTION


_PREVIOUS = """
    SELECT coalesce(edited.answer,a.answer) AS answer, q.max_marks, r.score, r.feedback
    FROM school_attempts a JOIN school_questions q ON q.id=a.question_id
""" + homework_edits.LATEST + """
    LEFT JOIN LATERAL (
        SELECT score,feedback FROM school_reviews
        WHERE attempt_id=a.id ORDER BY revision DESC LIMIT 1
    ) r ON NOT a.practice_only AND r.score BETWEEN 0 AND q.max_marks
    WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.question_id=$3
      AND NOT EXISTS (SELECT FROM school_timed_marks WHERE attempt_id=a.id)
    ORDER BY a.created_at DESC, a.id DESC LIMIT 1
"""


class Flag(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question_id: str = Field(pattern=QUESTION)
    flagged: bool = Field(strict=True)


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/question-flags")
    async def read(request: Request, who=Depends(student)):
        await budget(request, who, "question-flags-read", 60)
        if request.query_params:
            raise HTTPException(422, "This list takes no parameters.")
        rows = await request.app.state.pool.fetch("""
            SELECT question_id FROM school_question_flags
            WHERE tenant_id=$1 AND learner_id=$2
            ORDER BY created_at DESC, question_id
        """, who["tenant_id"], who["subject_id"])
        return {"question_ids": [row["question_id"] for row in rows]}

    @router.get("/v1/question-flags/review")
    async def review(request: Request, question_id: str = Query(pattern=QUESTION), who=Depends(student)):
        await budget(request, who, "question-flags-review", 60)
        if list(request.query_params.multi_items()) != [("question_id", question_id)]:
            raise HTTPException(422, "Choose one question.")
        owner = who["tenant_id"], who["subject_id"], question_id
        # Read the flag, assessment holds and latest edits in one snapshot.
        # Comparing a saved answer never opens a feedback receipt or a draft.
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            if not await db.fetchval("""
                SELECT 1 FROM school_question_flags
                WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3
            """, *owner):
                raise HTTPException(404, "Flagged question unavailable.")
            if await feedback_checks._held(db, *owner):
                return dict(question_id=question_id, status="held", previous=None)
            previous = await db.fetchrow(_PREVIOUS, *owner)
            if previous is None:
                return dict(question_id=question_id, status="empty", previous=None)
            return dict(question_id=question_id, status="ready", previous=dict(previous))

    @router.put("/v1/question-flags")
    async def put(request: Request, body: Flag, who=Depends(student)):
        await budget(request, who, "question-flags-write", 90)
        if request.query_params:
            raise HTTPException(422, "Send the question and flag in the request body only.")
        owner = who["tenant_id"], who["subject_id"], body.question_id
        async with request.app.state.pool.acquire() as db, db.transaction():
            if not await db.fetchval("SELECT 1 FROM school_questions WHERE id=$1", body.question_id):
                raise HTTPException(404, "This question is unavailable.")
            # Set the requested state. A retry after a lost reply cannot reverse it.
            if body.flagged:
                await db.execute("""
                    INSERT INTO school_question_flags(tenant_id,learner_id,question_id)
                    VALUES ($1,$2,$3) ON CONFLICT DO NOTHING
                """, *owner)
            else:
                await db.execute("""
                    DELETE FROM school_question_flags
                    WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3
                """, *owner)
        return {"question_id": body.question_id, "flagged": body.flagged}

    return router
