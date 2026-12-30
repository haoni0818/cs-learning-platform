"""One optional re-mark on a known validation failure. No draft or teacher result is forwarded."""
import copy
import os
from graded_feedback import StudentAssessor, BANK_ID
from rubric_assessor import STUDY_TIPS, _reject
from openai_responses import validate_payload

_REPAIRABLE = {"invalid_points", "invalid_quote", "duplicate_criterion", "score_mismatch", "invalid_evidence"}

def eligible(record, response, first):
    if os.getenv("SCHOOL_GRADING_RECHECK") != "1" or not isinstance(record,dict) or not isinstance(first,dict) or not isinstance(record.get("question_id"),str) or not BANK_ID.fullmatch(record["question_id"]):
        return False
    if not isinstance(response,dict) or not isinstance(response.get("output"),list):
        return False
    for item in response["output"]:
        if not isinstance(item,dict) or not isinstance(item.get("content",[]),list):
            return False
        if any(not isinstance(piece,dict) or piece.get("type")=="refusal" for piece in item.get("content",[])):
            return False
    code = first.get("validation_code")
    if response.get("status")=="completed":
        return code in _REPAIRABLE
    why = response.get("incomplete_details")
    return (response.get("status")=="incomplete" and code=="incomplete" and
            isinstance(why,dict) and why.get("reason")=="max_output_tokens")

def _object(fields):
    return dict(type="object", additionalProperties=False, properties=fields, required=list(fields))

def _limits(record):
    return record.get("parts") or {"whole":record["max_marks"]}

class PartRecheck(StudentAssessor):
    """Constrain each subquestion separately. The server computes all totals."""
    def payload(self, record):
        body = super().payload(record)
        item = _object({"criterion":{"type":"string"}, "quote":{"type":"string"}})
        slots = {k:dict(type="array",items=copy.deepcopy(item),maxItems=v)
                 for k,v in _limits(record).items()}
        schema = _object({"assessable":{"type":"boolean"}, "credits":_object(slots),
                          "evidence":{"type":"string"}, "study_tip":{"type":"string","enum":list(STUDY_TIPS)},
                          "student_feedback":{"type":"string"}})
        body["text"]["format"].update(name="practice_recheck_v1",schema=schema)
        body["max_output_tokens"] = min(4096, max(1600, 720+record['max_marks']*130))
        body["instructions"] += (
            "\nUse the per-part credits format instead of a reported total. Each array item represents "
            "exactly ONE independent earned mark. 'whole' means no labelled subparts. Use [] when none. "
            "List only actual positive criteria, never restrictions, cap conditions, headings unless "
            "explicitly rewarded, or explanations of mistakes. For each credit copy a small exact span "
            "of the student's actual work in that same section. Avoid whole lines of code when a shorter "
            "exact phrase will do. No invented characters or ellipses. If reliable marking is impossible "
            "set assessable to false with all arrays empty. Never award for [blank] or [illegible].")
        validate_payload(body)
        return body

    def validate_draft(self, record, draft, repairs):
        fields = {"assessable","credits","evidence","study_tip","student_feedback"}
        limits = _limits(record)
        if (not isinstance(draft,dict) or set(draft)!=fields or type(draft["assessable"]) is not bool or
                not isinstance(draft["credits"],dict) or draft["credits"].keys()!=limits.keys()):
            return _reject("invalid_response")
        points = []
        for part,cap in limits.items():
            units = draft["credits"][part]
            if not isinstance(units,list) or len(units)>cap:
                return _reject("invalid_points")
            for entry in units:
                if not isinstance(entry,dict) or set(entry)!={"quote","criterion"}:
                    return _reject("invalid_points")
                points.append(dict(entry,part="" if part=="whole" else part,awarded=1))
        # Repeat every validation, including abstention, per-part evidence,
        # cross-part allocation, unique criteria, and student feedback safety.
        base = {k:draft[k] for k in ("evidence","study_tip","student_feedback")}
        base.update(mark_points=points,suggested_score=len(points) if draft["assessable"] else None)
        return super().validate_draft(record,base,repairs)
