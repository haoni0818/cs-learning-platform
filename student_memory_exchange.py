"""Local, versioned handoff of released school evidence to Student Memory.

The producer owns identity mapping, source evidence and stable record IDs. A
consumer receives only typed projections. There is no file discovery or HTTP
ingestion endpoint here. PostgreSQL transactions provide atomic batch replay.
"""
from __future__ import annotations

import argparse
import asyncio
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import uuid


VERSION = "school-learning-evidence/v1"
MAX_BATCH = 1000
MAX_LINE_BYTES = 2048
MAX_CONTEXT = 3
BASE = {"version", "record_id", "learner_id", "revision", "operation"}
OBSERVATION = {"review", "observed_on", "quality", "assistance", "kind"}
QUESTION = re.compile(r"9618_[msw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?")
PART = re.compile(r"(?:\([a-z]\)(?:\([ivx]{1,5}\))?)?")
TOPIC = re.compile(r"9618/(?:[1-9]|1[0-9]|20)(?:\.[1-9][0-9]?){0,2}")
QUALITY = {"complete", "partial", "insufficient"}
ASSISTANCE = {"independently_checked", "assisted", "unknown"}
JUDGEMENT = {"not_assessed", "needs_review", "developing", "secure"}


class EvidenceError(ValueError):
    """Fixed diagnostics: safe to display without leaking field values."""


def _require(condition, message):
    if not condition:
        raise EvidenceError(message)


def _uuid(value, *, random_only=True):
    try:
        parsed = uuid.UUID(value) if isinstance(value, str) else None
    except ValueError:
        return False
    return parsed is not None and (not random_only or parsed.version == 4) and value == str(parsed)


def _member(value, options):
    return isinstance(value, str) and value in options


def _matches(value, pattern):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def validate(event):
    """Validate the entire flat object. Never implicitly coerce a score or ID."""
    _require(isinstance(event, dict) and BASE <= event.keys(), "Invalid event envelope")
    _require(event["version"] == VERSION, "Unsupported evidence version")
    _require(all(_uuid(event[k]) for k in ("record_id", "learner_id")), "Opaque UUIDv4 required")
    _require(type(event["revision"]) is int and 1 <= event["revision"] < 2**31, "Invalid revision")
    if event["operation"] == "withdraw":
        _require(event.keys() == BASE, "Withdrawal must contain only envelope fields")
        return
    _require(event["operation"] == "upsert", "Unsupported operation")
    kind = event.get("kind")
    if kind == "reviewed_marks":
        fields = {"question_id", "question_part", "awarded_marks", "max_marks"}
        _require(event.keys() == BASE | OBSERVATION | fields, "Unexpected or missing marks fields")
        _require(_matches(event["question_id"], QUESTION), "Invalid Cambridge 9618 question ID")
        _require(_matches(event["question_part"], PART), "Invalid question part")
        awarded, maximum = event["awarded_marks"], event["max_marks"]
        _require(type(awarded) is int and type(maximum) is int and 0 <= awarded <= maximum <= 200 and maximum > 0,
                 "Invalid marks")
    elif kind == "topic_judgement":
        _require(event.keys() == BASE | OBSERVATION | {"topic_ref", "judgement"}, "Unexpected or missing topic fields")
        _require(_matches(event["topic_ref"], TOPIC), "Invalid 9618 syllabus topic")
        _require(_member(event["judgement"], JUDGEMENT), "Unsupported tracker judgement")
        if event["judgement"] == "secure":
            _require(event["assistance"] == "independently_checked" and event["quality"] != "insufficient",
                     "Secure judgement requires independent evidence")
    else:
        raise EvidenceError("Unsupported evidence kind")
    _require(event["review"] == "teacher_confirmed", "Explicit teacher review required")
    _require(_member(event["quality"], QUALITY), "Unsupported evidence quality")
    _require(_member(event["assistance"], ASSISTANCE), "Unsupported assistance status")
    try:
        observed = date.fromisoformat(event["observed_on"])
    except (ValueError, TypeError):
        raise EvidenceError("Invalid observation date") from None
    _require(event["observed_on"] == observed.isoformat() and observed >= date(2000, 1, 1),
             "Invalid observation date")
    today = datetime.now(timezone(timedelta(hours=8))).date()
    _require((observed - today).days <= 1, "Observation date is in the future")


def project_examiner(result, *, record_id, learner_id, revision, observed_on, quality,
                     teacher_awarded_marks, teacher_confirmed, assistance="unknown"):
    """Producer-side projection of mvp/student/grading_result.schema.json.

    The teacher's final score and confirmation are separate inputs. The AI
    score, confidence, review flag and all text are intentionally unread.
    """
    _require(teacher_confirmed is True, "Explicit teacher review required")
    _require(isinstance(result, dict), "Invalid examiner object")
    event = dict(version=VERSION, operation="upsert", kind="reviewed_marks", review="teacher_confirmed",
                 record_id=record_id, learner_id=learner_id, revision=revision, quality=quality,
                 assistance=assistance, observed_on=observed_on, question_id=result.get("asset_id"),
                 question_part=result.get("question_part"), max_marks=result.get("max_marks"),
                 awarded_marks=teacher_awarded_marks)
    validate(event)
    return event


def project_tracker(*, record_id, learner_id, revision, observed_on, topic_ref, status,
                    evidence_quality, teacher_confirmed, assistance="unknown"):
    """Map an upstream-approved tracker judgement using its documented vocabulary."""
    _require(teacher_confirmed is True, "Explicit teacher review required")
    statuses = {"Not Assessed": "not_assessed", "Needs Review": "needs_review",
                "Developing": "developing", "Secure": "secure"}
    qualities = {"Complete": "complete", "Partial": "partial", "Insufficient": "insufficient"}
    _require(_member(status, statuses) and _member(evidence_quality, qualities), "Unsupported tracker label")
    event = dict(version=VERSION, operation="upsert", kind="topic_judgement", review="teacher_confirmed",
                 record_id=record_id, learner_id=learner_id, revision=revision, observed_on=observed_on,
                 assistance=assistance, topic_ref=topic_ref, judgement=statuses[status], quality=qualities[evidence_quality])
    validate(event)
    return event


MEMORY_SCHEMA = """
CREATE TABLE IF NOT EXISTS school_learning_evidence (
    tenant_id text NOT NULL,
    record_id uuid NOT NULL,
    learner_id text NOT NULL,
    revision integer NOT NULL CHECK (revision >= 1),
    content_digest bytea NOT NULL,
    evidence jsonb,
    PRIMARY KEY (tenant_id, record_id)
);
CREATE INDEX IF NOT EXISTS school_evidence_question_idx
ON school_learning_evidence (tenant_id, learner_id, (evidence->>'question_id'),
                             (evidence->>'observed_on') DESC, record_id)
WHERE evidence->>'kind' = 'reviewed_marks';
CREATE UNIQUE INDEX IF NOT EXISTS school_evidence_current_topic
ON school_learning_evidence (tenant_id, learner_id, (evidence->>'topic_ref'))
WHERE evidence->>'kind' = 'topic_judgement';
"""

UPSERT = """
INSERT INTO school_learning_evidence AS e (tenant_id, record_id, learner_id, revision, content_digest, evidence)
VALUES ($1, $2, $3, $4, $5, $6::jsonb)
ON CONFLICT (tenant_id, record_id) DO UPDATE SET
    revision = EXCLUDED.revision, content_digest = EXCLUDED.content_digest, evidence = EXCLUDED.evidence
WHERE e.learner_id = EXCLUDED.learner_id AND e.revision < EXCLUDED.revision
RETURNING revision
"""


async def apply_batch(conn, tenant_id, events):
    """Idempotent tenant-scoped import; one transaction even on revision conflicts."""
    _require(_uuid(tenant_id, random_only=False), "Invalid tenant UUID")
    _require(isinstance(events, list) and 0 < len(events) <= MAX_BATCH, "Invalid batch size")
    for event in events:
        validate(event)
    counts = dict(applied=0, replayed=0, stale=0)
    # Consistent key order for overlapping concurrent imports.
    ordered = sorted(events, key=lambda e: (e["record_id"], e["revision"]))
    async with conn.transaction():
        for event in ordered:
            content = {k: v for k, v in event.items() if k not in BASE}
            encoded = json.dumps(content, sort_keys=True, separators=(",", ":")) if content else None
            digest = hashlib.sha256((encoded or "withdraw").encode()).digest()
            record_id = uuid.UUID(event["record_id"])
            try:
                written = await conn.fetchval(UPSERT, tenant_id, record_id, event["learner_id"],
                                              event["revision"], digest, encoded)
            except Exception as exc:
                if getattr(exc, "constraint_name", None) == "school_evidence_current_topic":
                    raise EvidenceError("Use the existing record ID for this learner and topic") from None
                raise
            if written is not None:
                counts["applied"] += 1
                continue
            previous = await conn.fetchrow(
                "SELECT learner_id,revision,content_digest FROM school_learning_evidence WHERE tenant_id=$1 AND record_id=$2",
                tenant_id, record_id)
            _require(previous["learner_id"] == event["learner_id"], "Record owner conflict")
            if previous["revision"] == event["revision"]:
                _require(previous["content_digest"] == digest, "Conflicting payload at the same revision")
                counts["replayed"] += 1
            else:
                counts["stale"] += 1
    return counts


async def memory_context(conn, tenant_id, learner_id, question_id, *, topic_refs=()):
    """Bounded local Student Memory for one authenticated learner and question.

    topic_refs come from the current question's server-side syllabus mapping.
    Only the latest judgement per topic is used; insufficient evidence or an
    explicit reset suppresses the previous judgement.
    """
    topics = tuple(topic_refs)
    _require(len(topics) <= 12 and all(_matches(t, TOPIC) for t in topics), "Invalid context topic scope")
    result = {"version": VERSION, "reviewed_marks": [], "topic_judgements": []}
    if not _matches(question_id, QUESTION) or not _uuid(learner_id):
        return result
    rows = await conn.fetch(
        """SELECT evidence->>'question_part' AS question_part, evidence->>'quality' AS quality,
                  evidence->>'assistance' AS assistance, (evidence->>'awarded_marks')::int AS awarded_marks,
                  (evidence->>'max_marks')::int AS max_marks
           FROM school_learning_evidence WHERE tenant_id=$1 AND learner_id=$2
             AND evidence->>'kind'='reviewed_marks' AND evidence->>'question_id'=$3
             AND evidence->>'quality' IN ('complete','partial')
             -- Legacy/corrupt rows degrade to no context, not a cast error:
             -- only digit marks within the validated range reach ::int.
             AND CASE WHEN evidence->>'awarded_marks' ~ '^[0-9]{1,3}$'
                           AND evidence->>'max_marks' ~ '^[0-9]{1,3}$'
                      THEN (evidence->>'awarded_marks')::int <= (evidence->>'max_marks')::int
                           AND (evidence->>'max_marks')::int BETWEEN 1 AND 200
                      ELSE false END
           ORDER BY evidence->>'observed_on' DESC, record_id LIMIT $4""",
        tenant_id, learner_id, question_id, MAX_CONTEXT)
    result["reviewed_marks"] = [dict(row) for row in rows]
    if topics:
        rows = await conn.fetch(
            """SELECT evidence->>'topic_ref' AS topic_ref, evidence->>'judgement' AS judgement,
                      evidence->>'quality' AS quality, evidence->>'assistance' AS assistance
               FROM school_learning_evidence WHERE tenant_id=$1 AND learner_id=$2
                 AND evidence->>'kind'='topic_judgement' AND evidence->>'topic_ref'=ANY($3::text[])
                 AND evidence->>'quality' IN ('complete','partial') AND evidence->>'judgement' <> 'not_assessed'
               ORDER BY evidence->>'observed_on' DESC, topic_ref LIMIT $4""",
            tenant_id, learner_id, topics, MAX_CONTEXT)
        result["topic_judgements"] = [dict(row) for row in rows]
    return result


def _unique_fields(pairs):
    obj = {}
    for key, value in pairs:
        _require(key not in obj, "Duplicate JSON field")
        obj[key] = value
    return obj


def read_batch(path):
    """One UTF-8 JSON object per line, bounded without first loading all bytes."""
    events = []
    with Path(path).open("rb") as stream:
        while line := stream.readline(MAX_LINE_BYTES + 1):
            n = len(events) + 1
            _require(n <= MAX_BATCH, "Batch exceeds record limit")
            _require(len(line) <= MAX_LINE_BYTES, f"Line {n} exceeds size limit")
            try:
                event = json.loads(line.decode("utf-8"), object_pairs_hook=_unique_fields)
                validate(event)
            except (ValueError, UnicodeError, RecursionError) as exc:
                reason = str(exc) if isinstance(exc, EvidenceError) else "Invalid UTF-8 JSON"
                raise EvidenceError(f"Line {n}: {reason}") from None
            events.append(event)
    _require(events, "Empty batch")
    return events


async def _import(tenant_id, events):
    import asyncpg
    conn = await asyncpg.connect(os.environ["DATABASE_URL"], timeout=10, command_timeout=30)
    try:
        return await apply_batch(conn, tenant_id, events)
    finally:
        # A close failure must not mask a committed import or its error.
        try:
            await conn.close()
        except Exception:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, help="Released v1 JSONL file")
    parser.add_argument("--tenant", required=True, help="Trusted destination tenant from local configuration")
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    try:
        _require(_uuid(args.tenant, random_only=False), "Invalid tenant UUID")
        events = read_batch(args.file)
        counts = {"validated": len(events)} if args.validate_only else asyncio.run(_import(args.tenant, events))
        print(json.dumps(counts))
        return 0
    except EvidenceError as exc:
        print(str(exc), file=sys.stderr)
    except Exception:
        print("Evidence import unavailable. Check local file access, DATABASE_URL and database migrations.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
