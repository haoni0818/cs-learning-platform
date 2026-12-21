"""Private, thresholded signals for the writer of published flashcards.

Do not expose the audience, denominators, individual scores, topics or cards.
A checkpoint is attributable to a receipt, not proof that a card caused a gain.
"""
import asyncio
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Request

import class_relay
from impact_evidence import improved
import learning_links
from learning_progress import PASS_PERCENT
import part_evidence
import peer_checkpoint
import skill_progress
import student_path
from study_growth import LOCAL
from study_map import family


MINIMUM = 3
WINDOW = 28

# Use one class-wide audience for this writer. There is no date picker, topic,
# post, class or participant filter, even when the surrounding feed is filtered.
RECEIPTS = class_relay.MEMBERS + """
, posts AS MATERIALIZED (
    SELECT id::text AS card, topic, (created_at AT TIME ZONE 'Asia/Shanghai')::date AS first_day
    FROM school_community_posts
    WHERE tenant_id=$1 AND author_id=$3 AND kind='flashcard' AND state='published'
      AND created_at<=current_timestamp
), readers AS (
    SELECT c.learner_id,c.request_id,c.checked_on,p.topic
    FROM posts p JOIN school_card_checks c ON c.tenant_id=$1 AND c.card_id=p.card
    JOIN members m ON m.learner_id=c.learner_id
    WHERE c.learner_id<>$3 AND c.checked_on BETWEEN $4::date-($5::int-1) AND $4
      AND c.checked_on>=p.first_day
)
"""
THRESHOLD = RECEIPTS + """
SELECT EXISTS(SELECT FROM members WHERE learner_id=$3) AS permitted,
       (SELECT count(*) FROM posts) AS published,
       count(DISTINCT learner_id)>=$6::int AS reached
FROM readers
"""
CHECKS = RECEIPTS + """
SELECT r.learner_id,r.checked_on,s.topic,s.started_at,s.question_id
FROM readers r JOIN school_peer_checkpoints s
     ON s.tenant_id=$1 AND s.learner_id=r.learner_id AND s.card_request_id=r.request_id
    AND s.topic=r.topic
WHERE s.started_at<=current_timestamp
  AND r.checked_on BETWEEN (s.started_at AT TIME ZONE 'Asia/Shanghai')::date-6
                       AND (s.started_at AT TIME ZONE 'Asia/Shanghai')::date
  AND s.topic=ANY($6::text[])
"""
# Include ungraded work between graded events. The condensed score timeline
# intentionally omits such rows and on its own cannot support a comparison.
SUBMISSIONS = """
SELECT learner_id AS owner,id,question_id,created_at,practice_only
FROM school_attempts
WHERE tenant_id=$1 AND learner_id=ANY($2::text[])
  AND created_at >= (($3::date-($4::int*2-1))::timestamp AT TIME ZONE 'Asia/Shanghai')
  AND created_at<=current_timestamp
"""


def _signals(now, bank, groups):
    passed = gains = 0
    for record in groups.values():
        attempts = {r["question_id"]: r for r in record["attempts"]}
        archived = {family(q) for q in record["archive"]}
        first = peer_checkpoint._first(attempts)
        marks = part_evidence.Evidence(bank, attempts, (), ())
        private = {r["id"] for r in record["submissions"] if r["practice_only"]}
        school = {r["id"] for r in record["submissions"] if not r["practice_only"]}
        qualified = False
        for start in record["checks"]:
            earliest = first.get(family(start["question_id"]))
            if not earliest or earliest[1] not in school:
                continue
            result = peer_checkpoint.outcome(start, now, bank, attempts, marks, archived, first)
            if result["phase"] != "passed":
                continue
            qualified = True
            if improved(start, start["checked_on"], result["evidence"], bank, attempts,
                        marks, archived, first, private, submissions=record["submissions"]):
                gains += 1
                break
        passed += int(qualified)
        if gains >= MINIMUM:
            break
    return passed >= MINIMUM, gains >= MINIMUM


async def read(db, tenant, author, allowed):
    now = await db.fetchval("SELECT current_timestamp")
    day = now.astimezone(LOCAL).date()
    params = (tenant, allowed, author, day, WINDOW)
    stats = await db.fetchrow(THRESHOLD, *params, MINIMUM)
    if not stats["permitted"]:
        raise HTTPException(403, "Post insights unavailable for this account.")
    report = dict(window_days=WINDOW, minimum=MINIMUM, percent=PASS_PERCENT,
                  published=stats["published"], reached=stats["reached"], passed=False, improved=False)
    if not stats["reached"]:
        return report
    groups = defaultdict(lambda: defaultdict(list))
    for row in await db.fetch(CHECKS, *params, list(learning_links.LINKS)):
        groups[row["learner_id"]]["checks"].append(row)
    if len(groups) < MINIMUM:
        return report
    ids = list(groups)
    bank = {r["id"]: r for r in await db.fetch(student_path.BANK)}
    for row in await db.fetch(skill_progress._batch(student_path.ATTEMPTS), tenant, ids, PASS_PERCENT):
        groups[row["owner"]]["attempts"].append(row)
    for row in await db.fetch(skill_progress.ARCHIVE, tenant, ids):
        groups[row["owner"]]["archive"].append(row["question_id"])
    for row in await db.fetch(SUBMISSIONS, tenant, ids, day, WINDOW):
        groups[row["owner"]]["submissions"].append(row)
    report["passed"], report["improved"] = await asyncio.to_thread(_signals, now, bank, groups)
    return report


def routes(student, budget):
    router = APIRouter()

    @router.get("/v1/community/impact")
    async def view(request: Request, who=Depends(student)):
        await budget(request, who, "writer-impact", 90)
        state, tenant = request.app.state, who["tenant_id"]
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await read(db, tenant, who["subject_id"], class_relay.roster(state, tenant))

    return router
