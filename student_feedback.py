"""Keep teacher evidence private. Return only explicitly released student results."""
import asyncio
import json

TIPS = {
    "check_terms": "核对答案中的计算机术语。试着用一句话说清每个术语指的对象。",
    "add_detail": "找出答案中最笼统的一句，补上由谁执行、执行了什么操作。",
    "explain_link": "把原因和结果连起来，用“因为……所以……”补全中间的一步。",
    "show_work": "把解题过程逐步写出来，标明每个中间结果和单位。",
    "label_parts": "按试卷上的小题编号分行作答，逐项检查有没有漏答。",
    "check_calculation": "重新核对每一步计算、位权和单位，再用另一种方法验算。",
    "give_example": "补一个符合题目情境的例子，说明它怎样支持你的结论。",
    "try_variant": "换一组数据或一个相似情境，再独立做一次，检查方法是否仍然成立。",
    "ask_teacher": "标出最不确定的一步，试着解释理由，再向老师或导师追问。",
}

INVALID = {
    'invalid_response', 'invalid_score', 'invalid_evidence', 'invalid_points',
    'invalid_quote', 'duplicate_criterion', 'score_mismatch',
}
LEGACY_INVALID = 'Invalid mark or supporting evidence; teacher review required.'
NEXT_STEP = '先按小题编号核对漏答，补上推理步骤。可以向导师追问，再回到作答区订正。'


def _tip(code):
    return TIPS.get(code) if isinstance(code, str) else None


def _released(raw, maximum):
    if not raw:
        return None
    try:
        obj = json.loads(raw) if isinstance(raw,str) else raw
        score = obj['score']
        feedback = obj['feedback']
        if type(score) is not int or not 0 <= score <= maximum or not isinstance(feedback,str):
            return None
        detail = []
        for p in obj['points']:
            if (type(p['awarded']) is not int or not 0 <= p['awarded'] <= maximum or
                    not isinstance(p['part'],str) or not isinstance(p['feedback'],str)):
                return None
            detail.append({key:p[key] for key in ('part','awarded','feedback')})
        if sum(p['awarded'] for p in detail) != score:
            return None
        return dict(ai_score=score,ai_feedback=feedback,ai_points=detail)
    except (TypeError, KeyError, ValueError):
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
    except (KeyError,TypeError,ValueError,OSError):
        # Preserve the released total if the pinned part scheme is unavailable.
        pass
    return []


def student_attempt(row):
    # Never return the teacher-only draft score, rubric, quotes or free-form AI evidence.
    public = {field: row[field] for field in (
        'id', 'question_id', 'answer', 'created_at', 'state', 'score', 'feedback', 'revision', 'max_marks'
    )}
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
        phase,message='practice','自主练习 · AI 自查完成' if public['self_feedback'] else '已保存为自主练习'
    elif row['revision']:
        phase, message = 'published', '教师已批改'
        points = _teacher_points(row)
        if points:
            public["teacher_points"] = points
    elif not row['ai_grading_consent']:
        phase, message = 'teacher', '已交教师批改 · 本次未选 AI 初评'
    elif released:
        public.update(released)
        phase, message = 'assessed', 'AI 批改完成'
        tip = _tip(row['study_tip'])
    elif public['practice_only'] and state in ('complete','manual'):
        phase = 'review'
        if not row.get('current_grant',True):
            message = '作答已保存。当前没有有效的 AI 批改授权。'
        elif row.get('failure_kind') == 'private':
            message = '作答已保存。请删除个人信息后再提交。'
        elif row.get('failure_kind') == 'material':
            message = '作答已保存。当前无法核对这道题的原卷或评分标准。'
        elif code in INVALID or code == 'abstained':
            message = '作答已保存。评分依据不足，暂不计分。请检查小题编号和作答步骤。'
        else:
            message = '作答已保存。暂未收到可用的 AI 评分，可以稍后重试。'
        tip = _tip(row['study_tip'])
    elif state == 'complete':
        phase, message = 'assessed', 'AI 初评完成 · 等待教师确认'
        if code == 'ok':
            tip = _tip(row['study_tip'])
    elif state == 'manual':
        phase = 'review'
        if row['private_only']:
            message = '本次作答由教师在校内批改。'
            tip = '请在作答区核对小题编号与推理过程，订正时省略姓名、联系方式等个人信息。'
        elif row['legacy_invalid']:
            message = '初评依据未通过校验，正式评分由教师发布。'+NEXT_STEP
        else:
            message = '本次未能给出可靠初评。正式评分由教师发布。'
            if code in INVALID and row['study_tip'] != 'try_variant':
                tip = _tip(row['study_tip'])
            tip = (tip+' 可向导师追问，或回到作答区订正。') if tip else NEXT_STEP
    elif state == 'pending' and row['tries']:
        phase, message = 'retry', 'AI 服务繁忙，系统会自动重试。'
    elif state == 'pending':
        phase, message = 'queued', '作答已保存 · 正在排队批改'
    else:
        phase, message = 'grading', 'AI 正在按评分标准批改，结果会自动显示。'
    return dict(public, phase=phase, status_message=message, study_tip=tip)
