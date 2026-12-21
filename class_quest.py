"""One anonymous weekly goal per class, derived from live community reactions."""
from fastapi import APIRouter, Depends, HTTPException, Request

import class_relay


TARGET = 3

# Only helpful_since records when the learner endorsed a post. Saving a
# bookmark also changes changed_at and must not renew an older recommendation.
# One statement gives membership, visibility and the tally the same snapshot.
QUEST = class_relay.MEMBERS + """
, moment AS (
    SELECT coalesce($4::timestamptz,statement_timestamp()) AS at_time
), period AS (
    SELECT at_time,date_trunc('week',at_time AT TIME ZONE 'Asia/Shanghai') AS monday
    FROM moment
), visible AS MATERIALIZED (
    SELECT p.id,p.author_id,p.created_at FROM school_community_posts p
    JOIN members m ON m.learner_id=p.author_id
    WHERE p.tenant_id=$1 AND p.state='published'
      AND p.created_at<=(SELECT at_time FROM period)
)
SELECT EXISTS(SELECT 1 FROM members WHERE learner_id=$3) AS permitted,
       monday::date AS week_start,
       EXISTS(SELECT 1 FROM visible) AS has_posts,
       (SELECT least($5::int,count(DISTINCT i.learner_id))
          FROM school_community_interactions i
          JOIN visible p ON p.id=i.post_id AND p.author_id<>i.learner_id
          JOIN members m ON m.learner_id=i.learner_id
         WHERE i.tenant_id=$1 AND i.helpful AND i.helpful_since>=p.created_at
           AND i.helpful_since>=monday AT TIME ZONE 'Asia/Shanghai'
           AND i.helpful_since<=at_time) AS progress
FROM period
"""


async def read(db, tenant, subject, allowed=None, *, as_of=None):
    """Use the database clock on the live route. Tests can pin a week boundary."""
    row = await db.fetchrow(QUEST, tenant, allowed, subject, as_of, TARGET)
    if not row["permitted"]:
        raise HTTPException(403, "Class quest unavailable for this account.")
    return dict(week_start=row["week_start"], progress=row["progress"],
                target=TARGET, has_posts=row["has_posts"])


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/community/quest")
    async def quest(request: Request, who=Depends(student)):
        await budget(request, who, "community-quest", 90)
        state, tenant = request.app.state, who["tenant_id"]
        return await read(state.pool, tenant, who["subject_id"], class_relay.roster(state, tenant))

    return router
