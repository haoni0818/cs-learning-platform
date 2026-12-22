"""Offer at most one fresh daily item from a previous feedback check.

Read the signed-in learner's own current reviews only. A frozen path contains
a topic and a starting variant, never an exam ID, score or submitted text.
"""
from datetime import timedelta

import daily_items
import daily_network
import daily_quick
import feedback_checks
import feedback_items
import homework_skills
import paper_practice


# Receipt time, not the original submission date, determines the review day.
# Subsequent clean passes here still benefited from a hint on this exercise.
_CANDIDATES = """
WITH misses AS (
    SELECT DISTINCT ON (attempt_id,revision) attempt_id,revision,check_key,
           (created_at AT TIME ZONE 'Asia/Shanghai')::date AS checked
    FROM school_feedback_checks
    WHERE tenant_id=$1 AND learner_id=$2 AND NOT correct
      AND created_at >= ($3::date - 7)::timestamp AT TIME ZONE 'Asia/Shanghai'
    ORDER BY attempt_id,revision,try_no DESC
)
SELECT m.*,a.question_id,q.fingerprint,NOT EXISTS (
    SELECT FROM school_feedback_checks c
    WHERE c.tenant_id=$1 AND c.learner_id=$2 AND c.attempt_id=m.attempt_id
      AND c.revision=m.revision AND c.correct
) AS unfinished
FROM misses m
JOIN school_attempts a ON a.id=m.attempt_id AND a.tenant_id=$1 AND a.learner_id=$2
JOIN school_questions q ON q.id=a.question_id
JOIN LATERAL (
    SELECT revision,score FROM school_reviews WHERE attempt_id=a.id ORDER BY revision DESC LIMIT 1
) r ON r.revision=m.revision
WHERE m.checked<$3 AND r.score>=0 AND r.score<q.max_marks AND NOT a.practice_only
  AND NOT EXISTS (
    SELECT 1 FROM school_attempts other WHERE other.tenant_id=$1 AND other.learner_id=$2
      AND other.question_id=a.question_id AND (other.created_at,other.id)>(a.created_at,a.id)
  )
  AND NOT EXISTS (
    SELECT 1 FROM school_timed_sessions WHERE tenant_id=$1 AND learner_id=$2
      AND status='active' AND deadline>clock_timestamp()
  )
ORDER BY unfinished DESC,m.checked DESC,m.attempt_id LIMIT 24
"""


def _pick(owner, day, topic, slot, previous):
    import daily_path
    for offset in range(128):
        variant = daily_quick.BASE + offset
        seed = daily_path.item_seed(*owner, day, topic, variant)
        if isinstance(slot, int):
            if daily_items.skill_for(topic,seed) != slot:
                continue
        else:
            unit, skill, case = daily_network.scope(topic,seed)
            if (unit,skill) != slot[:2] or slot[2] not in (None,case):
                continue
        item = daily_quick.make(topic, seed)
        stem = item.stem or item.prompt
        if stem != previous and item.prompt != previous:
            return variant
    return None


def _insert(plan, topic, start):
    # Retain the Chapter 1 lead for a Chapter 2 transfer. If there is no
    # eligible foundation, keep the first normal task at the front.
    order = [(t,r,0) for t,r in zip(plan["topics"], plan["reasons"]) if t!=topic]
    order.insert(0 if topic in daily_items.TOPICS else 1, (topic,"Homework review",start))
    topics, reasons, starts = zip(*order[:3])
    return dict(topics=list(topics),reasons=list(reasons),start_variants=list(starts))


async def include(db, tenant, learner, day, plan, waiting):
    owner = (tenant, learner)
    rows = await db.fetch(_CANDIDATES, *owner, day)
    if not rows:
        return plan
    held = {paper_practice._family(r["question_id"])
            for r in await db.fetch(paper_practice.HELD, *owner)}
    scheduled = await db.fetch("""
        SELECT p.topics[i] AS topic,p.day FROM school_daily_paths p,generate_series(1,3) i
        WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.day >= $3 AND p.day < $4
          AND p.start_variants[i]>0
    """, *owner, day-timedelta(days=7), day)
    for row in rows:
        key = row["check_key"]
        target = homework_skills.target(key)
        if (not target or feedback_items.describe(key)["related"]
                or paper_practice._family(row["question_id"]) in held):
            continue
        topic,slot = target
        if topic in waiting or any(r["topic"]==topic and r["day"]>row["checked"] for r in scheduled):
            continue
        # Keep the exact original prompt out of the next day's practice.
        seed = feedback_checks._hash("feedback-v1", *owner, str(row["attempt_id"]), row["revision"],
                                     row["question_id"], row["fingerprint"])
        try:
            prior = feedback_items.make(key,seed,1)
            start = _pick(owner,day,topic,slot,prior.stem or prior.prompt)
        except ValueError:
            continue
        if start is not None:
            return _insert(plan,topic,start)
    return plan
