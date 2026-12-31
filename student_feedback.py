"""Keep teacher evidence private. Return only explicitly released student results."""
import asyncio
import json

TIPS = {
    "check_terms": "Check each technical term. Can you define it in a sentence?",
    "add_detail": "Find the vaguest sentence. Name the component and describe what it does.",
    "explain_link": "Link the cause to the result. Explain the missing step.",
    "show_work": "Show each step, intermediate result and unit.",
    "label_parts": "Start each part on its own line and check for missing answers.",
    "check_calculation": "Check place values, arithmetic and units. Verify with another method.",
    "give_example": "Give an example from the question and explain how it supports your conclusion.",
    "try_variant": "Use different data to check whether the method still works.",
    "ask_teacher": "Choose the step you are least sure of and explain it. Ask for help if needed.",
}

INVALID = {
    'invalid_response', 'invalid_score', 'invalid_evidence', 'invalid_points',
    'invalid_quote', 'duplicate_criterion', 'score_mismatch',
}
LEGACY_INVALID = 'Invalid mark or supporting evidence; teacher review required.'
NEXT_STEP = 'Check for missing parts and explain your reasoning. Ask the tutor, then revise your answer.'


def _tip(code):
    return TIPS.get(code) if isinstance(code, str) else None


def _released(raw, maximum):
    if not raw or (isinstance(raw,str) and len(raw)>200000):
        return None
    try:
        obj = json.loads(raw) if isinstance(raw,str) else raw
        score = obj['score']
        feedback = obj['feedback']
        if (type(score) is not int or not 0 <= score <= maximum or
                not isinstance(feedback,str) or len(feedback)>10000 or
                not isinstance(obj['points'],list) or len(obj['points'])>64):
            return None
        detail = []
        for p in obj['points']:
            if (type(p['awarded']) is not int or not 0 <= p['awarded'] <= maximum or
                    not isinstance(p['part'],str) or len(p['part'])>200 or
                    not isinstance(p['feedback'],str) or len(p['feedback'])>10000):
                return None
            detail.append({key:p[key] for key in ('part','awarded','feedback')})
        if sum(p['awarded'] for p in detail) != score:
            return None
        return dict(ai_score=score,ai_feedback=feedback,ai_points=detail)
    except (TypeError, KeyError, ValueError, RecursionError):
        return None


async def student_attempts(rows):
    """A cold part-limit lookup may read signed local material. Skip it for total-only pages."""
    def present():
        return [student_attempt(row) for row in rows]
    if any(r.get("revision") and r.get("part_scores") is not None for r in rows):
        return await asyncio.to_thread(present)
    return present()


def _teacher_points(row):
    raw = row.get("part_scores")
    if raw is None or not row.get("fingerprint"):
        return []
    import part_marks
    try:
        scores = json.loads(raw) if isinstance(raw,str) else raw
        caps = part_marks.limits(row["question_id"],row["fingerprint"],row["max_marks"])
        validated = part_marks.validated(scores,caps,row["score"])
        if validated:
            return [dict(part=k,awarded=validated[k],max_marks=cap) for k,cap in caps.items()]
    except (KeyError,TypeError,ValueError,OSError,RecursionError):
        # Preserve the released total if the pinned part scheme is unavailable.
        pass
    return []


def student_attempt(row):
    # Never return the teacher-only draft score, rubric, quotes or free-form AI evidence.
    public = {field: row[field] for field in (
        'id', 'question_id', 'answer', 'created_at', 'state', 'score', 'feedback', 'revision', 'max_marks'
    )}
    if row.get('answer_revision'):
        public['answer_revision'] = row['answer_revision']
    if row.get('can_edit') and not (row['revision'] or row['ai_grading_consent'] or row.get('practice_only')):
        public['can_edit'] = True
    state = row['state']
    code = row['validation_code']
    if not row['revision']:
        public['score'] = public['feedback'] = None
    tip = None
    public['practice_only']=bool(row.get('practice_only'))
    public.update(ai_score=None,ai_feedback=None,ai_points=[])
    public['self_feedback']=row.get('self_feedback') if public['practice_only'] else None
    allowed=(not row['revision'] and row['ai_grading_consent'] and row.get('current_grant') and
             state=='complete' and code=='ok')
    released = _released(row.get('released_ai'),row['max_marks']) if allowed else None
    if public['practice_only'] and not row['ai_grading_consent']:
        phase,message='practice','Practice · AI check complete' if public['self_feedback'] else 'Saved as practice'
    elif row['revision']:
        phase, message = 'published', 'Marked by teacher'
        points = _teacher_points(row)
        if points:
            public["teacher_points"] = points
    elif not row['ai_grading_consent']:
        phase, message = 'teacher', 'Sent to teacher · No AI marking requested'
    elif released:
        public.update(released)
        phase, message = 'assessed', 'AI marking complete'
        tip = _tip(row['study_tip'])
    elif public['practice_only'] and state in ('complete','manual'):
        phase = 'review'
        if not row.get('current_grant',True):
            message = 'Saved. AI marking is disabled for this account.'
        elif row.get('failure_kind') == 'private':
            message = 'Saved. Remove personal details before submitting again.'
        elif row.get('failure_kind') == 'material':
            message = 'Saved. Could not verify the question or mark scheme.'
        elif code in INVALID or code == 'abstained':
            message = 'Saved without a mark. Check your part labels and show your working so the evidence can be verified.'
        else:
            message = 'Saved. No usable AI mark received yet. Try again later.'
        tip = _tip(row['study_tip'])
    elif state == 'complete':
        phase, message = 'assessed', 'AI mark ready · Awaiting teacher confirmation'
        if code == 'ok':
            tip = _tip(row['study_tip'])
    elif state == 'manual':
        phase = 'review'
        if row['private_only']:
            message = 'Your teacher will mark this answer at school.'
            tip = 'Check the part labels and your reasoning. Remove names and contact details before correcting your answer.'
        elif row['legacy_invalid']:
            message = 'Marking evidence could not be verified. Your teacher will publish the mark. '+NEXT_STEP
        else:
            message = 'The initial mark was unreliable. Your teacher will publish the mark.'
            if code in INVALID and row['study_tip'] != 'try_variant':
                tip = _tip(row['study_tip'])
            tip = (tip+' Ask the tutor or revise your answer.') if tip else NEXT_STEP
    elif state == 'pending' and row['tries']:
        phase, message = 'retry', 'The AI service is busy. Retrying automatically.'
    elif state == 'pending':
        phase, message = 'queued', 'Saved · Waiting to be marked'
    else:
        phase, message = 'grading', 'Marking against the mark scheme. Your result will appear automatically.'
    return dict(public, phase=phase, status_message=message, study_tip=tip)
