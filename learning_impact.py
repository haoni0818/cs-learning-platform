"""Aggregate changes around voluntary peer endorsements. No reader-level API."""
from fastapi import APIRouter, Depends, Request
from learning_progress import SCORED_ATTEMPTS_SQL
import paper_chapters

# Observation unit: one learner and one question. Current published posts
# only. A vote is a time anchor, never proof of exposure or causality.
PAIRS = """
WITH scored AS MATERIALIZED (
    SELECT learner_id,question_id,id,created_at,score
    FROM (""" + SCORED_ATTEMPTS_SQL + """) s
    WHERE score BETWEEN 0 AND max_marks
), anchors AS (
    SELECT i.learner_id,p.question_id,min(i.helpful_since) AS anchor
    FROM school_community_interactions i
    JOIN school_community_posts p ON p.tenant_id=i.tenant_id AND p.id=i.post_id
    JOIN school_revision_profiles r ON r.tenant_id=i.tenant_id AND r.learner_id=i.learner_id
    WHERE i.tenant_id=$1 AND i.helpful AND i.helpful_since IS NOT NULL
      AND p.question_id IS NOT NULL AND p.state='published'
      AND p.author_id<>i.learner_id AND ($3::text[] IS NULL OR i.learner_id=ANY($3))
    GROUP BY i.learner_id,p.question_id
), pairs AS (
    SELECT a.learner_id,
      (array_agg(s.score ORDER BY s.created_at DESC,s.id DESC)
        FILTER (WHERE s.created_at<a.anchor))[1] AS prior,
      (array_agg(s.score ORDER BY s.created_at,s.id)
        FILTER (WHERE s.created_at>a.anchor))[1] AS later
    FROM anchors a JOIN scored s USING (learner_id,question_id)
    GROUP BY a.learner_id,a.question_id
)
SELECT count(DISTINCT learner_id) AS learners,count(*) AS pairs,
  count(*) FILTER (WHERE later>prior) AS improved,
  count(*) FILTER (WHERE later=prior) AS unchanged,
  count(*) FILTER (WHERE later<prior) AS lower
FROM pairs WHERE prior IS NOT NULL AND later IS NOT NULL
"""


async def impact(pool, tenant, visible):
    row = await pool.fetchrow(PAIRS, tenant, None, visible)
    if row["learners"] < 3:
        return {"ready": False}
    return dict(ready=True, **row)


def routes(teacher, budget):
    router = APIRouter()

    @router.get("/v1/teacher/peer-progress")
    async def peer_progress(request: Request, who=Depends(teacher)):
        await budget(request, who, "peer-report", 40)
        state = request.app.state
        tenant = who["tenant_id"]
        slots = getattr(state, "local_slots", None)
        visible = None if slots is None else [
            s for t,s in slots if t==tenant and (t,s) in getattr(state,"local_names",{})
        ]
        return await impact(state.pool, tenant, visible)

    @router.get("/v1/teacher/followup-bank")
    async def bank(request: Request, who=Depends(teacher)):
        await budget(request, who, "followup-bank", 30)
        # The shared student publication table is authoritative. Never suggest
        # an unpublished item just because it exists in the teacher archive.
        rows = await request.app.state.pool.fetch("""
            SELECT id,topic,max_marks,task_type,paper,fingerprint FROM school_questions
            WHERE id ~ '^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$'
            ORDER BY substr(id,7,2) DESC,id
        """)
        return {"items": [paper_chapters.public_row(row) for row in rows]}
    return router
