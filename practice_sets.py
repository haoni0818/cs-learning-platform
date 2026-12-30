"""One current, private set of published bank questions per revision profile.

Only the local operator publishes. The API role has read access only. Guides and
optional self-checks are learner-facing text and are never sent to the grader.
"""
import hashlib
import json
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from learning_progress import SCORED_ATTEMPTS_SQL


SCHEMA = """
CREATE TABLE school_practice_sets(
    tenant_id text NOT NULL, learner_id text NOT NULL,
    set_key text NOT NULL, title text NOT NULL, intro text NOT NULL,
    digest text NOT NULL, published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(tenant_id, learner_id),
    FOREIGN KEY(tenant_id, learner_id) REFERENCES school_revision_profiles(tenant_id, learner_id)
);
CREATE TABLE school_practice_items(
    tenant_id text NOT NULL, learner_id text NOT NULL, position smallint NOT NULL CHECK(position BETWEEN 1 AND 12),
    question_id text NOT NULL REFERENCES school_questions(id),
    title text NOT NULL, guide text NOT NULL, optional boolean NOT NULL, self_check jsonb,
    PRIMARY KEY(tenant_id, learner_id, position),
    UNIQUE(tenant_id, learner_id, question_id),
    FOREIGN KEY(tenant_id, learner_id) REFERENCES school_practice_sets(tenant_id, learner_id) ON DELETE CASCADE
);
"""


class _Text(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class SelfCheck(_Text):
    prompt: str = Field(min_length=1, max_length=300)
    answers: list[Annotated[str, Field(pattern=r"^-?[0-9]+$", max_length=12)]] = Field(min_length=1, max_length=5)
    feedback: str = Field(min_length=1, max_length=220)


class PracticeItem(_Text):
    question_id: str = Field(pattern=r"^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$")
    title: str = Field(min_length=1, max_length=100)
    guide: str = Field(min_length=1, max_length=500)
    optional: bool = False
    check: SelfCheck | None = None


class PracticeSet(_Text):
    key: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")
    title: str = Field(min_length=1, max_length=100)
    intro: str = Field(min_length=1, max_length=500)
    items: list[PracticeItem] = Field(min_length=1, max_length=12)


async def publish(conn, tenant, learner, spec):
    """Atomically replace the active list. Identical replays preserve its start date."""
    plan = PracticeSet.model_validate(spec)
    if len({item.question_id for item in plan.items}) != len(plan.items):
        raise ValueError("Duplicate practice question")
    if all(item.optional for item in plan.items):
        raise ValueError("At least one required question is needed")
    digest = hashlib.sha256(plan.model_dump_json().encode()).hexdigest()
    tenant, learner = str(tenant), str(learner)
    async with conn.transaction():
        # Serialize replacements with assignments and student writes.
        await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618029))", tenant)
        changed = await conn.fetchval("""
            INSERT INTO school_practice_sets AS s(tenant_id,learner_id,set_key,title,intro,digest,published_at)
            VALUES($1,$2,$3,$4,$5,$6,clock_timestamp())
            ON CONFLICT(tenant_id,learner_id) DO UPDATE
              SET set_key=EXCLUDED.set_key, title=EXCLUDED.title, intro=EXCLUDED.intro,
                  digest=EXCLUDED.digest, published_at=EXCLUDED.published_at
              WHERE s.digest<>EXCLUDED.digest
            RETURNING true
        """, tenant, learner, plan.key, plan.title, plan.intro, digest)
        if not changed:
            return False
        await conn.execute("DELETE FROM school_practice_items WHERE tenant_id=$1 AND learner_id=$2", tenant, learner)
        # Foreign keys reject unavailable questions and profiles, rolling back the entire change.
        await conn.executemany("""
            INSERT INTO school_practice_items
              (tenant_id,learner_id,position,question_id,title,guide,optional,self_check)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        """, [(tenant, learner, index, item.question_id, item.title, item.guide, item.optional,
               item.check.model_dump_json() if item.check else None)
              for index, item in enumerate(plan.items, 1)])
    return True


# Rank only attempts made after publication. A newer saved draft never conceals
# a valid score and a zero is a valid score. No private answers or rubrics leave SQL.
READ_SQL = """
WITH attempts AS (""" + SCORED_ATTEMPTS_SQL + """)
SELECT DISTINCT ON (s.learner_id, i.position)
       s.learner_id, s.set_key, s.title, s.intro,
       i.question_id, i.title AS item_title, i.guide, i.optional, i.self_check,
       q.max_marks, a.id IS NOT NULL AS attempted, a.id AS attempt_id,
       CASE WHEN a.score BETWEEN 0 AND q.max_marks THEN a.score END AS score
FROM school_practice_sets s
JOIN school_practice_items i USING (tenant_id, learner_id)
JOIN school_questions q ON q.id=i.question_id
LEFT JOIN attempts a ON a.learner_id=s.learner_id AND a.question_id=i.question_id
                      AND a.created_at>=s.published_at
                      AND (i.optional OR NOT a.practice_only OR a.score BETWEEN 0 AND q.max_marks)
WHERE s.tenant_id=$1 AND ($2::text IS NULL OR s.learner_id=$2)
ORDER BY s.learner_id, i.position,
         (a.score BETWEEN 0 AND q.max_marks) DESC NULLS LAST, a.created_at DESC, a.id DESC
"""


def _self_check(raw):
    """A corrupt stored self-check degrades to none, not a 500 for the
    whole set/roster (the column has no CHECK constraint)."""
    if not raw:
        return None
    try:
        return SelfCheck.model_validate(json.loads(raw)).model_dump()
    except (ValueError, TypeError, RecursionError):
        return None


async def _read(pool, tenant, learner):
    rows = await pool.fetch(READ_SQL, str(tenant), learner)
    result = {}
    for r in rows:
        plan = result.setdefault(r["learner_id"], {
            "key": r["set_key"], "title": r["title"], "intro": r["intro"], "items": []
        })
        plan["items"].append({
            "question_id": r["question_id"], "title": r["item_title"], "guide": r["guide"],
            "optional": r["optional"], "check": _self_check(r["self_check"]),
            "max_marks": r["max_marks"], "attempted": r["attempted"], "score": r["score"],
        })
        if learner is not None:
            plan["items"][-1]["attempt_id"] = str(r["attempt_id"]) if r["attempt_id"] else None
    return result


async def current(pool, tenant, learner):
    learner = str(learner)
    return (await _read(pool, tenant, learner)).get(learner)


async def roster(pool, tenant):
    return await _read(pool, tenant, None)
