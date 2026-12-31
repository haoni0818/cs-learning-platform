"""Chapter 1–8 scored practice coverage. This is not a claim of independent mastery.

One tenant-scoped query selects the latest score per distinct question stem.
Each chapter has five equal exam slots. Unfilled slots score zero. Chapter 1
reserves 20% for the seven fixed warm-ups. The overall value weights all eight
chapters equally, using unrounded fractions throughout.
"""
from fractions import Fraction

import chapter_one


REQUIRED = 5
PASS_PERCENT = 80
WARMUPS = tuple(item["id"] for item in chapter_one.exercises())


# A teacher's latest revision supersedes AI on the same submission, including
# a zero. A later saved draft cannot erase a previous score. Only an authorized
# v2 learner result with a matching validated score and point sum is eligible.
# No student answer, feedback, name, rubric or teacher note leaves PostgreSQL.
# Shared by chapter progress and personal practice sets. Unscored attempts
# remain available so a save can count as attempted without granting marks.
SCORED_ATTEMPTS_SQL = r"""
    SELECT a.id, a.learner_id, a.created_at, a.question_id, q.max_marks, a.practice_only,
           q.topic, q.prompt,
           CASE WHEN r.score IS NOT NULL THEN r.score
                WHEN a.ai_grading_consent AND g.grant_version IS NOT NULL
                 AND j.state='complete' AND j.result->>'validation_code'='ok'
                 AND j.result->>'assessor'='openai_responses_rubric_v2'
                 AND (j.result->'suggested_score')::text ~ '^[0-9]{1,3}$'
                 AND j.result->'suggested_score' = j.result #> '{learner,score}'
                 AND jsonb_typeof(j.result #> '{learner,feedback}')='string'
                 AND jsonb_typeof(j.result #> '{learner,points}')='array'
                 AND (SELECT coalesce(sum(CASE
                       WHEN (pt->'awarded')::text ~ '^[0-9]{1,3}$'
                         AND jsonb_typeof(pt->'feedback')='string'
                         AND jsonb_typeof(pt->'part')='string'
                       THEN (pt->>'awarded')::int ELSE 1000 END),0)
                      FROM jsonb_array_elements(CASE
                        WHEN jsonb_typeof(j.result #> '{learner,points}')='array'
                        THEN j.result #> '{learner,points}' ELSE '[]'::jsonb END) AS pt
                     )::text = j.result->>'suggested_score'
                THEN (j.result->>'suggested_score')::integer
           END AS score,
           CASE WHEN r.score IS NULL THEN 'ai' ELSE 'teacher' END AS source
    FROM school_attempts a
    JOIN school_questions q ON q.id=a.question_id
    LEFT JOIN school_jobs j ON j.attempt_id=a.id
    LEFT JOIN school_ai_permissions g
      ON g.tenant_id=a.tenant_id AND g.subject_id=a.learner_id
     AND g.purpose='grading' AND g.grant_version=a.ai_grading_grant_version
    LEFT JOIN LATERAL (
        SELECT score FROM school_reviews WHERE attempt_id=a.id ORDER BY revision DESC LIMIT 1
    ) r ON true
    WHERE a.tenant_id=$1 AND ($2::text IS NULL OR a.learner_id=$2)
      AND q.id ~ '^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$'
"""


PROGRESS_SQL = r"""
WITH members AS (
    SELECT learner_id FROM school_revision_profiles
    WHERE tenant_id=$1 AND ($2::text IS NULL OR learner_id=$2)
    UNION
    SELECT subject_id FROM school_tokens
    WHERE tenant_id=$1 AND role='student' AND expires_at>now()
      AND ($2 IS NULL OR subject_id=$2)
    UNION
    SELECT learner_id FROM school_attempts
    WHERE tenant_id=$1 AND ($2 IS NULL OR learner_id=$2)
), warm AS (
    SELECT learner_id, count(DISTINCT exercise) FILTER (WHERE correct) AS passed
    FROM school_revision_checks
    WHERE tenant_id=$1 AND ($2 IS NULL OR learner_id=$2) AND exercise=ANY($3::text[])
    GROUP BY learner_id
), eligible AS (
    SELECT a.id, a.learner_id, a.created_at, a.question_id, a.max_marks, a.score, a.source,
           substring(a.topic FROM '(?i)^chapter\s+([1-8])(?:\D|$)')::integer AS chapter,
           sha256(convert_to(lower(regexp_replace(
               regexp_replace(a.prompt, '^\s*\d{1,2}(?=\s|\()', ''),
               '[[:space:]]+|\.{4,}', '', 'g')), 'UTF8')) AS stem
    FROM (""" + SCORED_ATTEMPTS_SQL + r""") a
), latest AS (
    SELECT DISTINCT ON (learner_id, stem) learner_id, chapter, question_id, score, max_marks, source
    FROM eligible WHERE chapter IS NOT NULL AND score BETWEEN 0 AND max_marks
    ORDER BY learner_id, stem, created_at DESC, id DESC
)
SELECT m.learner_id, coalesce(w.passed,0) AS warmups,
       l.chapter, l.question_id, l.score, l.max_marks, l.source
FROM members m
LEFT JOIN warm w ON w.learner_id=m.learner_id
LEFT JOIN latest l ON l.learner_id=m.learner_id
ORDER BY m.learner_id, l.chapter, l.question_id
"""


def _rounded(value):
    return int(value + Fraction(1, 2))


def _summary(records, warmups):
    # Corrupt rows/counts degrade to no evidence instead of crashing the
    # progress view or reporting a percentage outside 0-100. The SQL count
    # of distinct warm-ups can never exceed the fixed warm-up list.
    warmups = min(max(warmups, 0), len(WARMUPS)) if type(warmups) is int else 0
    clean = []
    if isinstance(records, (list, tuple)):
        for r in records:
            try:
                row = {key: r[key] for key in
                       ("chapter", "question_id", "score", "max_marks", "source")}
            except (TypeError, KeyError, IndexError):
                continue
            if (type(row["chapter"]) is int and isinstance(row["question_id"], str)
                    and type(row["score"]) is int and type(row["max_marks"]) is int
                    and 0 <= row["score"] <= row["max_marks"] and row["max_marks"] > 0):
                clean.append(row)
    records = clean
    chapters = []
    total = Fraction()
    for chapter in range(1, 9):
        candidates = [(Fraction(r["score"], r["max_marks"]), r)
                      for r in records if r["chapter"] == chapter]
        candidates.sort(key=lambda pair: (-pair[0], pair[1]["question_id"]))
        best = candidates[:REQUIRED]
        exam = sum((ratio for ratio, _ in best), Fraction()) / REQUIRED
        warm_weight = 20 if chapter == 1 else 0
        exam_weight = 100 - warm_weight
        value = exam * exam_weight + Fraction(warm_weight * warmups, len(WARMUPS))
        total += value
        evidence = [{key: r[key] for key in ("question_id", "score", "max_marks", "source")}
                    for _, r in best]
        chapters.append({
            "chapter": chapter, "percent": _rounded(value),
            "attempted": len(candidates), "counted": len(best), "required": REQUIRED,
            "passed": sum(100 * ratio >= PASS_PERCENT for ratio, _ in candidates),
            "warmup_passed": warmups if chapter == 1 else 0,
            "warmup_required": len(WARMUPS) if chapter == 1 else 0,
            "warmup_weight": warm_weight, "exam_weight": exam_weight,
            "exam_percent": _rounded(exam * 100),
            "teacher_count": sum(e["source"] == "teacher" for e in evidence),
            "ai_count": sum(e["source"] == "ai" for e in evidence),
            "evidence": evidence,
        })
    return {
        "percent": _rounded(total / len(chapters)), "chapters": chapters,
        "attempted": sum(c["attempted"] for c in chapters),
        "passed": sum(c["passed"] for c in chapters), "required": REQUIRED * len(chapters),
        "warmup_passed": warmups, "warmup_required": len(WARMUPS), "pass_percent": PASS_PERCENT,
    }


async def learning_progress(pool, tenant, learner=None):
    """Return only the requested learner, or the authenticated tenant's roster."""
    learner = None if learner is None else str(learner)
    rows = await pool.fetch(PROGRESS_SQL, str(tenant), learner, list(WARMUPS))
    grouped = {}
    if learner is not None:
        grouped[learner] = []
    for row in rows or ():
        try:
            owner = row["learner_id"]
        except (TypeError, KeyError, IndexError):
            continue
        if isinstance(owner, str):
            grouped.setdefault(owner, []).append(row)
    result = {}
    for key, records in grouped.items():
        try:
            warmups = records[0]["warmups"] if records else 0
        except (TypeError, KeyError, IndexError):
            warmups = 0
        result[key] = _summary(records, warmups)
    return result
