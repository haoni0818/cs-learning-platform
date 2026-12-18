"""One scoped read for the school tutor. No duplicate copy of classroom submissions."""
from production_bank import trusted_topic_refs
from student_memory_exchange import MAX_CONTEXT, memory_context

async def scoped_evidence(conn, tenant, learner, question_id, *, exclude_attempt=None):
    refs = await trusted_topic_refs(conn, tenant, question_id)
    history = await memory_context(conn, tenant, learner, question_id, topic_refs=refs)
    local = await conn.fetch("""
        SELECT review.score AS awarded_marks, q.max_marks
        FROM school_attempts a
        JOIN school_questions q ON q.id = a.question_id
        JOIN LATERAL (
            SELECT score FROM school_reviews WHERE attempt_id = a.id
            ORDER BY revision DESC LIMIT 1
        ) review ON true
        WHERE a.tenant_id = $1 AND a.learner_id = $2 AND a.question_id = $3
          AND ($4::uuid IS NULL OR a.id <> $4)
        ORDER BY a.created_at DESC, a.id DESC LIMIT 2
    """, tenant, learner, question_id, exclude_attempt)
    recent = [
        {**dict(row), "question_part": "", "assistance": "unknown", "quality": "complete",
         "source": "platform_teacher_review"} for row in local
    ]
    imported = [{**row, "source": "school_export"} for row in history["reviewed_marks"]]
    return {**history, "reviewed_marks": (recent + imported)[:MAX_CONTEXT]}

