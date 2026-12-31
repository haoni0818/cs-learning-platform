"""A teacher may send one new, locally checked problem after a correction.

Quick checks are private practice. They never create marks, card ratings,
check-ins or XP. A cancelled question remains in the variant exclusion set.
"""
from hashlib import sha256
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

import chapter_run
import diagnostics
from student_accounts import account_slot


SCHEMA = """
CREATE TABLE school_quick_checks (
    tenant_id text NOT NULL, learner_id text NOT NULL, teacher_id text NOT NULL,
    id uuid PRIMARY KEY, batch uuid NOT NULL, request_id uuid NOT NULL,
    unit smallint NOT NULL CHECK (unit BETWEEN 1 AND 6),
    step smallint NOT NULL CHECK (step BETWEEN 0 AND 3),
    variant integer NOT NULL CHECK (variant >= 0),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    cancelled_at timestamptz CHECK (cancelled_at >= created_at),
    answered_at timestamptz CHECK (answered_at >= created_at),
    answer_request_id uuid, answer_digest bytea, correct boolean,
    FOREIGN KEY (tenant_id, learner_id) REFERENCES school_revision_profiles (tenant_id, learner_id),
    UNIQUE (tenant_id, teacher_id, request_id, learner_id),
    UNIQUE (tenant_id, learner_id, answer_request_id),
    UNIQUE (tenant_id, learner_id, unit, step, variant),
    CHECK (cancelled_at IS NULL OR answered_at IS NULL),
    CHECK ((answered_at IS NULL AND answer_request_id IS NULL AND answer_digest IS NULL AND correct IS NULL)
        OR (answered_at IS NOT NULL AND answer_request_id IS NOT NULL AND answer_digest IS NOT NULL
            AND octet_length(answer_digest)=32 AND correct IS NOT NULL))
);
CREATE UNIQUE INDEX school_quick_pending ON school_quick_checks (tenant_id, learner_id)
    WHERE cancelled_at IS NULL AND answered_at IS NULL;
CREATE UNIQUE INDEX school_quick_pass ON school_quick_checks (tenant_id, learner_id, unit, step)
    WHERE correct;
CREATE INDEX school_quick_latest ON school_quick_checks
    (tenant_id, learner_id, unit, step, created_at DESC, id DESC) WHERE cancelled_at IS NULL;
CREATE TRIGGER school_quick_change AFTER INSERT OR UPDATE OF answered_at, cancelled_at
    ON school_quick_checks FOR EACH ROW EXECUTE FUNCTION school_followup_changed();
"""
GRANTS = """GRANT SELECT, INSERT, UPDATE (cancelled_at,answered_at,correct,answer_digest,answer_request_id)
ON school_quick_checks TO school_api;"""


class Assignment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unit: int = Field(strict=True, ge=1, le=6)
    step: int = Field(strict=True, ge=0, le=3)
    views: list[Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]] = Field(min_length=1, max_length=500)
    request_id: UUID

    @field_validator("views")
    @classmethod
    def distinct(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("Select each student only once.")
        return values


class Answer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    answer: str = Field(min_length=1, max_length=32, pattern=r"^[^\x00]+$")


def _task(row):
    unit, step = row["unit"], row["step"]
    # Negative or over-range indices would wrap onto a different skill's
    # label; a damaged row must fail loudly instead of mislabelling.
    if (type(unit) is not int or type(step) is not int
            or not 1 <= unit <= len(chapter_run.TOPICS) or not 0 <= step < 4):
        raise ValueError("quick check unit/step out of range")
    return dict(id=row["id"], unit=unit, step=step, topic=chapter_run.TOPICS[unit-1],
                label=chapter_run.SKILLS[unit-1][step], created_at=row["created_at"],
                status="pending" if row["correct"] is None else "passed" if row["correct"] else "missed")


async def pending(db, tenant, learner):
    row = await db.fetchrow("""
        SELECT id, unit, step, created_at, correct FROM school_quick_checks
        WHERE tenant_id=$1 AND learner_id=$2 AND cancelled_at IS NULL AND answered_at IS NULL
    """, tenant, learner)
    return _task(row) if row else None


async def class_status(db, tenant, ids, teacher=None):
    """Scope to the server-selected class roster. No prompts or response text."""
    result = {learner: {} for learner in ids}
    if not result:
        return result
    rows = await db.fetch("""
        SELECT DISTINCT ON (learner_id,unit,step)
            learner_id,id,unit,step,created_at,answered_at,correct,teacher_id
        FROM school_quick_checks
        WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND cancelled_at IS NULL
        ORDER BY learner_id,unit,step,created_at DESC,id DESC
    """, tenant, list(result))
    for row in rows:
        result[row["learner_id"]][row["unit"],row["step"]] = dict(
            **_task(row), answered_at=row["answered_at"],
            can_cancel=row["answered_at"] is None and row["teacher_id"] == teacher)
    return result


def _conflict(reason):
    return HTTPException(409, reason)


async def _assign(db, state, who, body):
    tenant, teacher = who["tenant_id"], who["subject_id"]
    # A single transaction covers overlapping batches and request replays.
    # New assignments are rare. Answering does not take a class-wide lock.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618053))", tenant)
    roster = await diagnostics._members(db, tenant, state)
    recipients = {account_slot(tenant, learner): learner for learner in roster}
    if len(recipients) != len(roster):
        raise _conflict("Check the class roster. Nothing was sent.")
    if not set(body.views) <= recipients.keys():
        raise HTTPException(404, "Student not in your class.")
    learners = sorted(recipients[view] for view in body.views)
    previous = await db.fetch("""
        SELECT batch, learner_id, unit, step FROM school_quick_checks
        WHERE tenant_id=$1 AND teacher_id=$2 AND request_id=$3 ORDER BY learner_id
    """, tenant, teacher, body.request_id)
    if previous:
        if (sorted(r["learner_id"] for r in previous) != learners or
                any((r["unit"],r["step"]) != (body.unit,body.step) for r in previous)):
            raise _conflict("Use a new request ID for a different quick check.")
        return dict(batch=previous[0]["batch"], count=len(previous))

    if await db.fetchval("""SELECT EXISTS(SELECT FROM school_accounts
        WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND NOT active)""", tenant, learners):
        raise _conflict("A selected account is inactive. Nothing was sent.")
    corrected = await db.fetchval("""
        SELECT count(*) FROM school_chapter_checks
        WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND unit=$3 AND step=$4
            AND correct AND attempt>1
    """, tenant, learners, body.unit, body.step)
    if corrected != len(learners):
        raise _conflict("A selected student has not corrected this skill yet. Nothing was sent.")
    progress = await db.fetchrow("""
        SELECT bool_or(answered_at IS NULL) AS pending,
               bool_or(correct AND unit=$3 AND step=$4) AS passed
        FROM school_quick_checks
        WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND cancelled_at IS NULL
    """, tenant, learners, body.unit, body.step)
    if progress["pending"]:
        raise _conflict("A selected student already has a quick check open. Nothing was sent.")
    if progress["passed"]:
        raise _conflict("A selected student has already passed this check. Nothing was sent.")

    import quick_check_items
    variants = await quick_check_items.select_variants(db, tenant, learners, body.unit, body.step)
    if any(variants.get(learner) is None for learner in learners):
        raise _conflict("No fresh question is available for this skill. Nothing was sent.")
    batch = uuid4()
    await db.execute("""
        INSERT INTO school_quick_checks (tenant_id,learner_id,teacher_id,id,batch,request_id,unit,step,variant)
        SELECT $1,learner,$2,task,$3,$4,$5,$6,variant
        FROM unnest($7::text[], $8::uuid[], $9::int[]) AS rows(learner, task, variant)
    """, tenant, teacher, batch, body.request_id, body.unit, body.step,
        learners, [uuid4() for _ in learners], [variants[learner] for learner in learners])
    return dict(batch=batch, count=len(learners))


async def _cancel(db, state, who, task_id):
    tenant, teacher = who["tenant_id"], who["subject_id"]
    row = await db.fetchrow("""
        SELECT learner_id, answered_at, cancelled_at FROM school_quick_checks
        WHERE tenant_id=$1 AND teacher_id=$2 AND id=$3 FOR UPDATE
    """, tenant, teacher, task_id)
    if not row or row["learner_id"] not in await diagnostics._members(db, tenant, state):
        raise HTTPException(404, "No quick check to cancel.")
    if row["answered_at"] is not None:
        raise _conflict("Already answered. Refresh the class report.")
    if row["cancelled_at"] is None:
        await db.execute("""
            UPDATE school_quick_checks SET cancelled_at=clock_timestamp()
            WHERE tenant_id=$1 AND teacher_id=$2 AND id=$3
        """, tenant, teacher, task_id)
    return dict(id=task_id, ok=True)

async def _question(db, tenant, learner, task_id, body=None):
    import quick_check_items
    lock = " FOR UPDATE" if body is not None else ""
    row = await db.fetchrow("""
        SELECT id,unit,step,variant,created_at,answered_at,cancelled_at,answer_digest,answer_request_id,correct
        FROM school_quick_checks WHERE tenant_id=$1 AND learner_id=$2 AND id=$3
    """ + lock, tenant, learner, task_id)
    if not row:
        raise HTTPException(404, "Quick check not found.")
    if row["cancelled_at"] is not None:
        raise _conflict("Your teacher cancelled this check.")
    seed = tenant, learner, row["unit"], row["step"], row["variant"]
    if body is not None:
        digest = sha256(body.request_id.bytes + body.answer.encode()).digest()
        if row["answered_at"] is not None:
            if (row["answer_request_id"], row["answer_digest"]) != (body.request_id, digest):
                raise _conflict("Already answered. Open this check to see the result.")
        else:
            used = await db.fetchval("""SELECT EXISTS(SELECT FROM school_quick_checks
                WHERE tenant_id=$1 AND learner_id=$2 AND answer_request_id=$3)""",
                tenant, learner, body.request_id)
            if used:
                raise _conflict("Use a new request ID for a different answer.")
            grade = quick_check_items.grade(*seed, body.answer)
            row = await db.fetchrow("""
                UPDATE school_quick_checks
                SET answered_at=clock_timestamp(), answer_request_id=$4, answer_digest=$5, correct=$6
                WHERE tenant_id=$1 AND learner_id=$2 AND id=$3
                RETURNING id,unit,step,created_at,answered_at,correct
            """, tenant, learner, task_id, body.request_id, digest, grade["correct"])
    question = quick_check_items.question(*seed)
    # A GET after the response was lost must show the original result, without
    # resubmission. Project only the documented fields, never the seed or hint.
    worked = quick_check_items.item_for(*seed).explanation if row["answered_at"] else None
    return dict(**_task(row), prompt=question["prompt"], unit_label=question["unit"],
                format=question["format"], options=question["options"],
                correct=row["correct"], worked=worked, answered_at=row["answered_at"])


def routes(student, teacher, budget):
    router = APIRouter()

    @router.post("/v1/teacher/quick-checks")
    async def assign(request: Request, body: Assignment, who=Depends(teacher)):
        await budget(request, who, "quick-assign", 20)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction():
            return await _assign(db, state, who, body)

    @router.put("/v1/teacher/quick-checks/{id}/cancel")
    async def cancel(id: UUID, request: Request, who=Depends(teacher)):
        await budget(request, who, "quick-cancel", 30)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction():
            return await _cancel(db, state, who, id)

    @router.get("/v1/quick-checks/current")
    async def current(request: Request, who=Depends(student)):
        await budget(request, who, "quick-current", 90)
        task = await pending(request.app.state.pool, who["tenant_id"], who["subject_id"])
        return dict(task=task)

    @router.get("/v1/quick-checks/{id}")
    async def read(id: UUID, request: Request, who=Depends(student)):
        await budget(request, who, "quick-read", 90)
        return await _question(request.app.state.pool, who["tenant_id"], who["subject_id"], id)

    @router.post("/v1/quick-checks/{id}/answer")
    async def answer(id: UUID, body: Answer, request: Request, who=Depends(student)):
        await budget(request, who, "quick-answer", 30)
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _question(db, who["tenant_id"], who["subject_id"], id, body)

    return router
