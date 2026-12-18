"""Student history. Keep the question index separate from paged, private answers."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse

from learning_progress import SCORED_ATTEMPTS_SQL
from student_feedback import LEGACY_INVALID, student_attempt, student_attempts


LATEST_FIELDS = (
    "id", "question_id", "created_at", "phase", "practice_only", "revision",
    "score", "max_marks", "ai_score", "status_message",
)


def history_router(student, attempt_view):
    router = APIRouter(prefix="/v1/attempts")
    # Rank the most recent submission independently from the most recent valid
    # grade. A newer unscored save must not obscure an earlier mark, even zero.
    # One statement keeps both views consistent during a concurrent submission.
    overview_sql = """
        WITH latest AS (
            SELECT DISTINCT ON (question_id) id,
                   count(*) OVER (PARTITION BY question_id) AS n
            FROM school_attempts WHERE tenant_id=$1 AND learner_id=$2
            ORDER BY question_id,created_at DESC,id DESC
        ), scored AS MATERIALIZED (
            -- Compute the JSON mark-point checks once, not once per side of
            -- BETWEEN and again for the projected score. Omit large prompts.
            SELECT id,question_id,score,source,created_at,max_marks
            FROM (""" + SCORED_ATTEMPTS_SQL + """) AS eligible
        ), graded AS (
            SELECT DISTINCT ON (question_id) id,question_id,score,source,created_at
            FROM scored
            WHERE score BETWEEN 0 AND max_marks
            ORDER BY question_id,created_at DESC,id DESC
        ), cards AS (
            """ + attempt_view + """ WHERE a.tenant_id=$1 AND a.learner_id=$2
        )
        SELECT l.n, c.id,c.question_id,c.created_at,c.state,c.score,c.revision,c.max_marks,
               c.ai_grading_consent,c.tries,c.practice_only,c.current_grant,c.released_ai,
               c.failure_kind,c.validation_code,c.study_tip,c.legacy_invalid,c.private_only,
               c.self_feedback IS NOT NULL AS self_feedback,
               NULL::text AS answer, NULL::text AS feedback,
               g.id AS graded_id,g.score AS graded_score,g.source AS graded_source,
               g.created_at AS graded_at
        FROM latest l JOIN cards c ON c.id=l.id
        LEFT JOIN graded g ON g.question_id=c.question_id
        ORDER BY c.created_at DESC,c.id DESC
    """
    # Include the cursor in the SQL slice so an unknown/out-of-scope cursor is
    # distinguishable from a valid last row, without a second lookup or a race.
    page_sql = attempt_view + """
        WHERE a.tenant_id=$1 AND a.learner_id=$2
          AND ($4::text IS NULL OR a.question_id=$4)
          AND ($5::uuid IS NULL OR (a.created_at,a.id) <= (
              SELECT b.created_at,b.id FROM school_attempts b
              WHERE b.id=$5 AND b.tenant_id=$1 AND b.learner_id=$2
                AND ($4::text IS NULL OR b.question_id=$4)
          ))
        ORDER BY a.created_at DESC,a.id DESC LIMIT $6
    """

    @router.get("/overview")
    async def overview(request: Request, who=Depends(student)):
        rows = await request.app.state.pool.fetch(
            overview_sql, who["tenant_id"], who["subject_id"], LEGACY_INVALID
        )
        questions = []
        for row in rows:
            # Reuse release/status rules but never expose answers, AI point text,
            # teacher feedback or any other free-form text in the index.
            public = student_attempt(row)
            latest = {k: public[k] for k in LATEST_FIELDS}
            latest.update(id=str(row["id"]), created_at=row["created_at"].isoformat())
            graded = None
            if row["graded_id"] is not None:
                graded = dict(id=str(row["graded_id"]), score=row["graded_score"],
                              max_marks=row["max_marks"], source=row["graded_source"],
                              created_at=row["graded_at"].isoformat())
            questions.append(dict(question_id=row["question_id"], count=row["n"],
                                  latest=latest, graded=graded))
        return JSONResponse({"total": sum(q["count"] for q in questions), "questions": questions})

    @router.get("/history")
    async def page(request: Request, who=Depends(student),
                   question_id: str | None = Query(None, min_length=1, max_length=120),
                   before: UUID | None = None, anchor: UUID | None = None,
                   limit: int = Query(30, ge=1, le=50)):
        if (before is not None and anchor is not None
                or question_id is not None and not question_id.strip()
                or any(len(request.query_params.getlist(k)) > 1
                       for k in ("before", "anchor", "question_id", "limit"))):
            raise HTTPException(422, "Invalid request fields")
        cursor = before if before is not None else anchor
        skip = 1 if before is not None else 0
        rows = await request.app.state.pool.fetch(
            page_sql, who["tenant_id"], who["subject_id"], LEGACY_INVALID,
            question_id, cursor, limit + skip + 1,
        )
        if cursor is not None and (not rows or rows[0]["id"] != cursor):
            raise HTTPException(404, "Unknown attempt")
        return {"rows": await student_attempts(rows[skip:skip+limit]),
                "has_more": len(rows) > skip+limit}

    return router
