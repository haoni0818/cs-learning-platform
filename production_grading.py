"""Lease-bound OpenAI practice grading with a validated student projection."""
import asyncio
import json
import os
import random
from uuid import uuid4

import httpx

from graded_feedback import StudentAssessor, grading_material
from marking_policy import VERSION as POLICY_VERSION, school_policy
from grading_recheck import PartRecheck, eligible

MAX_TRIES = 3
LEASE_SECONDS = 60
PROVIDER_TIMEOUT = 30

SCHEMA = """
ALTER TABLE school_attempts ADD COLUMN ai_grading_consent boolean NOT NULL DEFAULT false;
ALTER TABLE school_jobs DROP CONSTRAINT school_jobs_state_check;
ALTER TABLE school_jobs ADD CONSTRAINT school_jobs_state_check
  CHECK(state IN ('pending','claimed','sending','complete','manual'));
ALTER TABLE school_jobs ADD COLUMN lease_id uuid;
ALTER TABLE school_jobs ADD COLUMN lease_until timestamptz;
ALTER TABLE school_jobs ADD COLUMN next_run_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE school_jobs ADD COLUMN tries smallint NOT NULL DEFAULT 0 CHECK(tries BETWEEN 0 AND 3);
ALTER TABLE school_jobs ADD CONSTRAINT school_job_lease CHECK(
  ((state IN ('claimed','sending')) = (lease_id IS NOT NULL))
  AND ((lease_id IS NULL) = (lease_until IS NULL)));
DROP INDEX school_queue;
CREATE INDEX school_queue_ready ON school_jobs(next_run_at,attempt_id) WHERE state='pending';
CREATE INDEX school_queue_lease ON school_jobs(lease_until,attempt_id) WHERE state IN ('claimed','sending');
"""

CLAIM = """
WITH choice AS (
    SELECT attempt_id,state,tries FROM school_jobs
    WHERE (state='pending' AND next_run_at<=now()) OR (state IN ('claimed','sending') AND lease_until<=now())
    ORDER BY next_run_at,attempt_id LIMIT 1 FOR UPDATE SKIP LOCKED
), candidate AS (
    SELECT *, (state='sending' OR tries >= $3) AS uncertain FROM choice
)
UPDATE school_jobs j SET
    state=CASE WHEN c.uncertain THEN 'manual' ELSE 'claimed' END,
    lease_id=CASE WHEN c.uncertain THEN NULL ELSE $1::uuid END,
    lease_until=CASE WHEN c.uncertain THEN NULL ELSE now()+make_interval(secs=>$2) END,
    tries=CASE WHEN c.uncertain THEN c.tries ELSE c.tries+1 END,
    result=CASE WHEN c.uncertain THEN $4::jsonb ELSE NULL END
FROM candidate c WHERE j.attempt_id=c.attempt_id RETURNING j.attempt_id,j.state,j.tries
"""

# These predicates are re-evaluated at reading, dispatch and result acceptance.
REVIEWABLE = """a.ai_grading_consent AND NOT EXISTS
                (SELECT 1 FROM school_reviews r WHERE r.attempt_id=a.id)"""
GRADING_GRANT = """p.tenant_id=a.tenant_id AND p.subject_id=a.learner_id AND p.purpose='grading'
                   AND p.grant_version=a.ai_grading_grant_version"""

READ_APPROVED = f"""SELECT q.id AS question_id,q.fingerprint,q.prompt,q.rubric,q.max_marks,a.answer,p.grant_version FROM school_jobs j
    JOIN school_attempts a ON a.id=j.attempt_id JOIN school_questions q ON q.id=a.question_id
    JOIN school_ai_permissions p ON {GRADING_GRANT}
    WHERE j.attempt_id=$1 AND j.lease_id=$2 AND j.state='claimed'
    AND j.lease_until>now() AND {REVIEWABLE}"""

DISPATCH = f"""UPDATE school_jobs j SET state='sending', lease_until=now()+make_interval(secs=>$3)
    FROM school_attempts a JOIN school_ai_permissions p ON {GRADING_GRANT}
    WHERE j.attempt_id=$1 AND j.lease_id=$2 AND j.state='claimed' AND p.grant_version=$4
    AND j.lease_until>now() AND a.id=j.attempt_id AND {REVIEWABLE} RETURNING 1"""

RECHECK = f"""UPDATE school_jobs j SET lease_until=now()+make_interval(secs=>$3)
    FROM school_attempts a JOIN school_ai_permissions p ON {GRADING_GRANT}
    WHERE j.attempt_id=$1 AND j.lease_id=$2 AND j.state='sending' AND p.grant_version=$4
    AND j.lease_until>now() AND a.id=j.attempt_id AND {REVIEWABLE} RETURNING 1"""

FINISH = f"""UPDATE school_jobs j SET state=$3,result=$4::jsonb,lease_id=NULL,lease_until=NULL
    FROM school_attempts a JOIN school_ai_permissions p ON {GRADING_GRANT}
    WHERE j.attempt_id=$1 AND j.lease_id=$2 AND j.state='sending' AND p.grant_version=$5
    AND j.lease_until>now() AND a.id=j.attempt_id AND {REVIEWABLE} RETURNING 1"""

RETRY = f"""UPDATE school_jobs j SET state='pending',lease_id=NULL,lease_until=NULL,next_run_at=now()+make_interval(secs=>$3)
    FROM school_attempts a JOIN school_ai_permissions p ON {GRADING_GRANT}
    WHERE j.attempt_id=$1 AND j.lease_id=$2 AND j.state='sending' AND p.grant_version=$4
    AND j.lease_until>now() AND a.id=j.attempt_id AND {REVIEWABLE} RETURNING 1"""


def human_review(reason, kind="unavailable"):
    return json.dumps({"suggested_score": None, "next_action": "teacher_review",
                       "assessor": "manual_review", "evidence": reason,"failure_kind":kind})


async def manual(db, aid, lease, reason, kind="unavailable"):
    await db.execute("""UPDATE school_jobs SET state='manual',result=$3::jsonb,lease_id=NULL,lease_until=NULL
                        WHERE attempt_id=$1 AND lease_id=$2 AND state IN ('claimed','sending')""",
                     aid, lease, human_review(reason,kind))


async def process_one(db, client, *, transport=None, model=None):
    from openai_responses import SensitiveText, text_model, post_response, ProviderError
    if hasattr(db, "is_in_transaction") and db.is_in_transaction():
        raise RuntimeError("The grading runner needs an autocommit connection or pool")
    lease = uuid4()
    row = await db.fetchrow(CLAIM, lease, LEASE_SECONDS, MAX_TRIES,
                            human_review("Dispatch outcome unknown or claim limit reached."))
    if not row:
        return False
    if row["state"] == "manual":
        return True
    aid = row["attempt_id"]
    record = await db.fetchrow(READ_APPROVED, aid, lease)
    if record is None:
        await manual(db, aid, lease, "External assessment not authorized or already reviewed.")
        return True
    send = transport or post_response
    try:
        assessor = StudentAssessor(model or os.getenv("OPENAI_GRADING_MODEL") or text_model(), send)
        clean = await asyncio.to_thread(grading_material, dict(record))
        payload = assessor.payload(clean)
    except SensitiveText:
        await manual(db, aid, lease, "Input requires private teacher review.", "private")
        return True
    except (OSError, ValueError, KeyError, ImportError, TypeError):
        await manual(db, aid, lease, "Source material could not be verified.", "material")
        return True
    except ProviderError:
        await manual(db, aid, lease, "Grading model unavailable. Teacher review required.")
        return True
    grant = record["grant_version"]
    if not await db.fetchval(DISPATCH, aid, lease, LEASE_SECONDS, grant):
        await manual(db, aid, lease, "External assessment no longer authorized or lease expired.")
        return True
    try:
        async with asyncio.timeout(PROVIDER_TIMEOUT):
            response = await send(client, payload)
    except ProviderError as exc:
        if exc.retryable and not exc.ambiguous and row["tries"] < MAX_TRIES:
            backoff = 5 * 2 ** (row["tries"] - 1) + random.uniform(0, 1)
            delay = max(backoff, float(exc.retry_after or 0))
            if delay <= 3600:
                if not await db.fetchval(RETRY, aid, lease, delay, grant):
                    await manual(db, aid, lease, "Authorization, review or lease changed during assessment.")
                return True
        await manual(db, aid, lease, "OpenAI assessment unavailable. Teacher review required.")
        return True
    except TimeoutError:
        await manual(db, aid, lease, "OpenAI response timed out. Dispatch outcome unknown.")
        return True
    try:
        result = assessor.parse_response(clean, response)
    except (ValueError, TypeError, KeyError, RecursionError):
        await manual(db, aid, lease, "Assessment response could not be verified. Teacher review required.")
        return True
    if eligible(clean,response,result):
        reason = result["validation_code"]
        try:
            second = PartRecheck(assessor.model, send)
            bounded = second.payload(clean)
            if bounded["input"] != payload["input"]:
                raise ValueError("Input changed during recheck")
            # Remain in 'sending'. A crash here must never requeue a billable job.
            if not await db.fetchval(RECHECK, aid, lease, LEASE_SECONDS, grant):
                await manual(db, aid, lease, "Authorization, review or lease changed before recheck.")
                return True
            async with asyncio.timeout(PROVIDER_TIMEOUT):
                checked_response = await send(client,bounded)
            result = second.parse_response(clean,checked_response)
        except (ProviderError, TimeoutError, ValueError):
            await manual(db, aid, lease, "Recheck unavailable. Teacher review required.")
            return True
        result["recheck_reason"] = reason
    result["assessor"] = "openai_responses_rubric_v2"
    result["model"] = assessor.model
    result["marking_policy"] = POLICY_VERSION + ("-school" if school_policy() else "-ms")
    # Local repairs use the original response. A study tip alone never constitutes a score.
    validated = (result.get("validation_code") == "ok"
                 and type(result.get("suggested_score")) is int
                 and 0 <= result["suggested_score"] <= clean["max_marks"])
    state = "complete" if validated else "manual"
    if not validated:
        result["suggested_score"] = None
    saved = await db.fetchval(FINISH, aid, lease, state, json.dumps(result), grant)
    if not saved:
        await manual(db, aid, lease, "Authorization, review or lease changed during assessment.")
    return True


async def process_batch(db, batch_size=32, *, client=None, transport=None, model=None):
    if type(batch_size) is not int or not 1 <= batch_size <= 256:
        raise ValueError("Invalid grading batch size")
    if client is None:
        async with httpx.AsyncClient(trust_env=False, follow_redirects=False) as owned:
            return await process_batch(db, batch_size, client=owned, transport=transport, model=model)
    processed = 0
    while processed < batch_size and await process_one(db, client, transport=transport, model=model):
        processed += 1
    return processed


async def run_workers(database_url, *, concurrency, once):
    import asyncpg
    if not 1 <= concurrency <= 32:
        raise ValueError("Use between 1 and 32 grading lanes")
    async with asyncpg.create_pool(database_url, min_size=1, max_size=concurrency, command_timeout=8) as pool:
        async with httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=25) as client:
            async def lane():
                while True:
                    try:
                        worked = await process_one(pool, client)
                    except Exception:
                        # One lane's transient failure (e.g. a dropped DB
                        # connection) must not cancel every other lane via
                        # the TaskGroup and stop all grading.
                        if once:
                            raise
                        await asyncio.sleep(1)
                        continue
                    if not worked:
                        if once:
                            return
                        await asyncio.sleep(.5)
            async with asyncio.TaskGroup() as group:
                for _ in range(concurrency):
                    group.create_task(lane())
