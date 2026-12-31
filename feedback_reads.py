"""Private acknowledgements of individual published teacher review revisions."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field


class Acknowledgement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    attempt_id: UUID
    revision: int = Field(strict=True, ge=1, le=2_147_483_647)


def _displayed(work):
    """Match the assignment merge in Insights.publishWork before fetching reviews."""
    current = {}
    items = work.get("items") if isinstance(work, dict) else None
    for item in items if isinstance(items, (list, tuple)) else ():
        if (isinstance(item, dict) and isinstance(item.get("question_id"), str)
                and not item.get("cancelled") and not item.get("superseded")):
            current.setdefault(item["question_id"], item)
    practice = work.get("practice_set") if isinstance(work, dict) else None
    practice_items = practice.get("items") if isinstance(practice, dict) else None
    for item in practice_items if isinstance(practice_items, (list, tuple)) else ():
        if (not isinstance(item, dict) or item.get("optional")
                or not isinstance(item.get("question_id"), str)):
            continue
        question = item["question_id"]
        task = current.get(question)
        # When either required copy is unanswered or awaiting marks, the UI
        # displays that outstanding task. When both are marked it uses the set.
        if task is None or (task.get("attempted") and task.get("score") is not None):
            current[question] = item
    shown = []
    for item in current.values():
        if not item.get("attempted") or item.get("score") is None or not item.get("attempt_id"):
            continue
        try:
            shown.append(UUID(str(item["attempt_id"])))
        except (ValueError, AttributeError, TypeError):
            continue
    return shown


async def unread(db, tenant, learner, work):
    """Read only the displayed attempts in the caller's consistent work snapshot."""
    ids = _displayed(work)
    if not ids:
        return []
    rows = await db.fetch("""
        SELECT a.id::text AS attempt_id,a.question_id,r.revision
        FROM school_attempts a
        JOIN school_questions q ON q.id=a.question_id
        JOIN LATERAL (
            SELECT revision,created_at,score FROM school_reviews
            WHERE attempt_id=a.id ORDER BY revision DESC LIMIT 1
        ) r ON true
        LEFT JOIN school_feedback_reads seen
          ON seen.tenant_id=a.tenant_id AND seen.learner_id=a.learner_id AND seen.attempt_id=a.id
        WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.id=ANY($3::uuid[]) AND NOT a.practice_only
          AND r.score BETWEEN 0 AND q.max_marks AND r.revision>coalesce(seen.revision,0)
        ORDER BY r.created_at DESC,a.id DESC
    """, tenant, learner, ids)
    return [dict(row) for row in rows]


def _unavailable():
    return HTTPException(404, "Teacher feedback is unavailable.")


async def _acknowledge(db, tenant, learner, body):
    # Teacher publication locks this attempt FOR UPDATE. Fetch the revision
    # in a second statement so we see any publication we waited for.
    maximum = await db.fetchval("""
        SELECT q.max_marks FROM school_attempts a JOIN school_questions q ON q.id=a.question_id
        WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.id=$3 AND NOT a.practice_only
        FOR SHARE OF a
    """, tenant, learner, body.attempt_id)
    if maximum is None:
        raise _unavailable()
    review = await db.fetchrow("""
        SELECT revision,score FROM school_reviews WHERE attempt_id=$1 ORDER BY revision DESC LIMIT 1
    """, body.attempt_id)
    if not review or not 0 <= review["score"] <= maximum:
        raise _unavailable()
    if body.revision != review["revision"]:
        raise HTTPException(409, "Your teacher updated the feedback. Open the latest version.")
    # The compact homework snapshot polls for these receipts. Sending a
    # class or attempt change here would redraw unrelated open activities.
    await db.execute("""
        INSERT INTO school_feedback_reads AS old (tenant_id,learner_id,attempt_id,revision)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (tenant_id,learner_id,attempt_id) DO UPDATE
        SET revision=EXCLUDED.revision,read_at=clock_timestamp()
        WHERE old.revision<EXCLUDED.revision
    """, tenant, learner, body.attempt_id, body.revision)
    return {"ok":True}


def routes(student, budget):
    router = APIRouter()

    @router.put("/v1/feedback-read")
    async def acknowledge(request: Request, body: Acknowledgement, who=Depends(student)):
        await budget(request, who, "feedback-read", 90)
        if request.query_params:
            raise HTTPException(422, "Send the attempt and revision in the request body only.")
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _acknowledge(db, who["tenant_id"], who["subject_id"], body)

    return router
