"""Question-level constraints. Never derive marking policy from a learner's answer or history."""
import copy
import os
import re

VERSION = "v0.26.1"

# Reviewed conventions for this school's practice environment only. Public MS remains
# unchanged. No student-specific exceptions, model scores or worked answers belong here.
SCHOOL_RULES = {
    "9618_s22_23_q4": (
        "School test-table convention overrides only row selection and wording: one mark per "
        "different input with consistent type, expected output and in/out-of-range description. "
        "Accept a new normal value, multiple distinct inputs in one class and simple range explanations "
        "at boundaries. Accept unambiguous case or minor spelling slips including a missing repeated "
        "letter. A wrong category still fails. Do not count the printed example."
    ),
    "9618_w24_22_q7": (
        "In (d) assess the iteration arrow independently of hierarchy. A clear iteration symbol "
        "under the controlling module is enough for the iteration mark even with a misplaced child."
    ),
}

def school_policy():
    return os.getenv("SCHOOL_MARKING_POLICY", "ms") == "school"

_DENIED_CREDIT = re.compile(
    r"\b(?:no valid (?:comparison|evidence|explanation|attempt|answer)|"
    r"(?:does not|did not|fails to) (?:meet|satisfy) (?:the )?(?:criterion|requirement)|"
    r"(?:no|zero) (?:marks?|credit) (?:awarded|earned))\b|"
    r"未满足(?:该|此)?(?:得分点|评分要求)|(?:该项|此项|本项)(?:未得分|不给分|不得分)", re.I)

def denies_credit(criterion):
    if not isinstance(criterion,str):return False
    # An "invalid input" may be an excellent test case. Match only direct
    # assessment contradictions, not every occurrence of a negative word.
    return bool(_DENIED_CREDIT.search(criterion))

def mark_schema(template, record):
    """Keep provider constraints per-request. Never share mutable live schemas between jobs."""
    schema = copy.deepcopy(template)
    fields = schema["properties"]
    maximum = record["max_marks"]
    fields["suggested_score"]["maximum"] = maximum
    points = fields["mark_points"]
    points["maxItems"] = maximum
    point = points["items"]["properties"]
    limits = record.get("parts") or {}
    complete = limits and sum(limits.values()) == maximum
    if complete or not limits:
        point["part"]["enum"] = list(limits) or [""]
    point["awarded"]["maximum"] = max(limits.values()) if complete else maximum
    return schema

def guidance(record):
    # Match only on question/mark scheme, never on free-form student text.
    text = (record["prompt"] + "\n" + record["rubric"]).lower()
    rules = []
    if "trace table" in text or "mark by column" in text:
        rules.append("Trace tables: read visual column groupings from the MS figure. Score entire "
                     "columns/groups, not individual correct initial cells. Check missing and extra "
                     "changes. Blank continuation cells keep unchanged state.")
    if "linked list" in text or "free list" in text:
        rules.append("For lists require the actual search/check or unambiguous pointer targets demanded "
                     "by the MS. Do not infer a next pointer, free-space test or traversal from a location.")
    if "pseudocode" in text or "flowchart" in text or "procedure " in text:
        rules.append("For algorithms accept equivalent variable names and count-up/down loops unless fixed "
                     "by the question. Trace bounds. Separate prompts from inputs, selection structure "
                     "from actions, flag reset from update, and field extraction from validation. "
                     "Award independent MPs even after an earlier error. A cap condition earns no mark.")
    if "parameter and return" in text or "structure chart" in text:
        rules.append("Structure charts: check direction AND symbol of each parameter and return "
                     "(hollow=data, filled=control). Evaluate hierarchy, arrows and iteration separately.")
    if "one mark per row" in text or "one mark for each row" in text:
        rules.append("For row marks, identify each credited row by its unique input in criterion. "
                     "Quote a short exact distinctive substring, not a reformatted row.")
    if "boolean algebra" in text or "karnaugh" in text:
        rules.append("Check logically equivalent Boolean expressions, including reordered or factored terms.")
    if "machine learning" in text:
        rules.append("For a description require the training purpose or effect where the scheme requires it. "
                     "A label alone is identification only.")
    if school_policy() and record.get("question_id") in SCHOOL_RULES:
        rules.append(SCHOOL_RULES[record["question_id"]])
    return "\n".join(rules)

_LABEL = re.compile(r"(?im)^[ \t]*(?:q?\d+[ \t]*)?(\([a-z]\)(?:[ \t]*\([ivx]{1,5}\))?)(?=[ \t:：.\r\n]|$)")
_PLACEHOLDER = re.compile(r"(?i)^(?:\[(?:blank|illegible|unreadable|no answer)\]|\([a-z]\)(?:\([ivx]+\))?)$")

def sections(answer, limits):
    """Only infer boundaries from a complete, unique set of explicit subpart headings."""
    if not isinstance(answer, str) or not isinstance(limits, dict) or not limits:
        return {}
    headings = list(_LABEL.finditer(answer))
    labels = [re.sub(r"\s+", "", m[1].lower()) for m in headings]
    if len(labels) != len(limits) or set(labels) != set(limits):
        return {}
    return {key: answer[m.end():headings[i+1].start() if i+1 < len(headings) else len(answer)].strip()
            for i, (key, m) in enumerate(zip(labels, headings))}

def evidence_excerpt(text, quote, citation, layout):
    """Reject placeholders and evidence invented by cutting through words or numbers."""
    if not isinstance(text, str) or not isinstance(quote, str) or len(quote) > 1000:
        return None
    key = quote.strip()
    if not key or _PLACEHOLDER.fullmatch(key):
        return None
    if key not in text:
        return citation(text, key, layout(text))
    # A single digit in "12" or "valid" in "invalid" is not standalone evidence.
    if key[0].isascii() and key[0].isalnum() or key[-1].isascii() and key[-1].isalnum():
        start = r"(?<![A-Za-z0-9_])" if key[0].isascii() and key[0].isalnum() else ""
        end = r"(?![A-Za-z0-9_])" if key[-1].isascii() and key[-1].isalnum() else ""
        if not re.search(start + re.escape(key) + end, text):
            return None
    return key
