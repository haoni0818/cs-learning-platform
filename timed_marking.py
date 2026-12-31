"""Explicit requests to mark the immutable answers of a completed practice paper."""
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict

from exam_privacy import ensure_exam_answer
from openai_responses import SensitiveText, screen_local_names
from openai_settings import api_key
from student_feedback import LEGACY_INVALID, student_attempts


SCHEMA = """
CREATE TABLE school_timed_marks(
    session_id uuid NOT NULL,
    question_id text NOT NULL,
    attempt_id uuid NOT NULL UNIQUE REFERENCES school_attempts(id),
    PRIMARY KEY(session_id,question_id),
    FOREIGN KEY(session_id,question_id)
        REFERENCES school_timed_items(session_id,question_id)
);
"""


class Marking(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["ai", "teacher"]


async def _paper(db, who, session_id, lock=False):
    session = await db.fetchrow("""
        SELECT id,status,marks FROM school_timed_sessions
        WHERE id=$1 AND tenant_id=$2 AND learner_id=$3""" + (" FOR UPDATE" if lock else ""),
        session_id, who["tenant_id"], who["subject_id"])
    if not session:
        raise HTTPException(404, "Paper not found.")
    if session["status"] not in ("expired", "submitted"):
        raise HTTPException(409, "Finish the paper before requesting marks.")
    return session


async def _grant(db, who):
    return await db.fetchval("""
        SELECT grant_version FROM school_ai_permissions
        WHERE tenant_id=$1 AND subject_id=$2 AND purpose='grading'
    """, who["tenant_id"], who["subject_id"])


async def _mark(db, who, session_id, mode, local_names):
    # One paper lock covers consent, job creation and all replay IDs. The
    # saved responses never make a round trip through the marking request.
    async with db.transaction():
        tenant, learner = who["tenant_id"], who["subject_id"]
        await _paper(db, who, session_id, lock=True)
        previous = await db.fetchrow("""
            SELECT a.ai_grading_consent FROM school_timed_marks m
            JOIN school_attempts a ON a.id=m.attempt_id
            WHERE m.session_id=$1 AND a.tenant_id=$2 AND a.learner_id=$3 LIMIT 1
        """, session_id, tenant, learner)
        ai = mode == "ai"
        if previous:
            if previous["ai_grading_consent"] != ai:
                raise HTTPException(409, "This paper has already been sent for marking.")
            return
        answers = await db.fetch("""
            SELECT i.number,i.question_id,i.answer,i.fingerprint=q.fingerprint AS verified
            FROM school_timed_items i JOIN school_questions q ON q.id=i.question_id
            WHERE i.session_id=$1 ORDER BY i.number
        """, session_id)
        answers = [a for a in answers if a["answer"].strip()]
        if not answers:
            raise HTTPException(409, "There are no answers to mark.")
        if not all(a["verified"] for a in answers):
            raise HTTPException(409, "A question has changed. Contact your teacher.")
        grant = None
        if ai:
            grant = await _grant(db, who)
            if grant is None or not api_key():
                raise HTTPException(403, "AI marking is unavailable for this account.")
            for a in answers:
                try:
                    ensure_exam_answer(a["answer"], a["question_id"])
                    screen_local_names(a["answer"], local_names)
                except SensitiveText:
                    raise HTTPException(422, f"Check Q{a['number']} for personal details. "
                                        "Nothing was sent. You can still ask your teacher.") from None

        # Use the same submission ordering as ordinary practice.
        await db.execute("SELECT pg_advisory_xact_lock_shared(hashtextextended($1,9618029))", tenant)
        await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1::text||':'||$2::text,9618049))",
                         tenant, learner)
        batch = [(uuid4(), tenant, learner, uuid4(), a["question_id"], a["answer"], ai, grant)
                 for a in answers]
        await db.executemany("""
            INSERT INTO school_attempts
               (id,tenant_id,learner_id,request_id,question_id,answer,ai_grading_consent,
                practice_only,ai_grading_grant_version,created_at)
            VALUES($1,$2,$3,$4,$5,$6,$7,$7,$8,clock_timestamp())
        """, batch)
        # A teacher-only request must never be offered to an external worker.
        await db.executemany("INSERT INTO school_jobs(attempt_id,state) VALUES($1,$2)",
                             [(row[0], "pending" if ai else "manual") for row in batch])
        await db.executemany("""
            INSERT INTO school_timed_marks(session_id,question_id,attempt_id) VALUES($1,$2,$3)
        """, [(session_id, row[4], row[0]) for row in batch])


def _summary(paper, attempts, available):
    # A missing mark is pending, never an invented zero. Only blanks contribute
    # zero to the final practice total. The official grade remains separate.
    mode = None
    items = []
    for a in attempts:
        mode = "ai" if a["practice_only"] else "teacher"
        reviewed = a["revision"] is not None and a["score"] is not None
        score = a["score"] if reviewed else a["ai_score"]
        # A damaged score (NaN, over the maximum, wrong type) is pending,
        # never a total the student is shown.
        cap = a["max_marks"]
        if (type(score) not in (int, float) or type(cap) is not int or cap < 0
                or not 0 <= score <= cap):
            score = None
        items.append(dict(question_id=a["question_id"], score=score, max_marks=a["max_marks"],
                          source="teacher" if reviewed and score is not None
                                 else "ai" if score is not None else None,
                          feedback=a["feedback"] if reviewed else a["ai_feedback"],
                          status=a["status_message"], phase=a["phase"],
                          points=a.get("teacher_points", []) if reviewed else a["ai_points"]))
    done = sum(a["score"] is not None for a in items)
    total = sum(a["score"] for a in items) if items and done == len(items) else None
    return dict(mode=mode, ai_available=available, marked=done, marks=paper["marks"],
                score=total, items=items)


def routes(student, budget, attempt_view):
    router = APIRouter(prefix="/v1/timed")

    async def results(request, who, session_id):
        async with request.app.state.pool.acquire() as db:
            async with db.transaction(isolation="repeatable_read", readonly=True):
                paper = await _paper(db, who, session_id)
                rows = await db.fetch(attempt_view + """
                    JOIN school_timed_marks m ON m.attempt_id=a.id AND m.question_id=a.question_id
                    WHERE a.tenant_id=$1 AND a.learner_id=$2 AND m.session_id=$4
                """, who["tenant_id"], who["subject_id"], LEGACY_INVALID, session_id)
                available = not rows and await _grant(db, who) is not None and bool(api_key())
        return _summary(paper, await student_attempts(rows), available)

    @router.get("/{session_id}/results")
    async def read(session_id: UUID, request: Request, who=Depends(student)):
        await budget(request, who, "timed-results", 90)
        return await results(request, who, session_id)

    @router.post("/{session_id}/results")
    async def request_marks(session_id: UUID, body: Marking, request: Request, who=Depends(student)):
        await budget(request, who, "timed-grade", 5)
        async with request.app.state.pool.acquire() as db:
            await _mark(db, who, session_id, body.mode, getattr(request.app.state, "local_names", {}).values())
        return await results(request, who, session_id)

    return router
