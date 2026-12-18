"""Narrow syntax exception for a record declaration on a published 9618 paper."""
import re

from openai_responses import ensure_deidentified


# The public record exercise specifies this field. This grammar has no value
# slot, optional comments, assignments, additional identifiers or Unicode folds.
_CLUB_RECORD = "9618_w21_22_q3"
_DECLARATION = re.compile(
    r"^[ \t]*DECLARE[ \t]+StudentID[ \t]*:[ \t]*STRING\.?[ \t]*(?=\r?\n|\Z)",
    re.MULTILINE | re.IGNORECASE | re.ASCII,
)


def ensure_exam_answer(value, question_id):
    """Screen the complete answer. The API must still check local names on value.

    Mask just the type separator in the screening copy. Keep both the stored
    answer and the grading text identical for exact evidence verification.
    """
    if question_id != _CLUB_RECORD or not isinstance(value, str):
        return ensure_deidentified(value)
    screened = _DECLARATION.sub(lambda m: m[0].replace(":", " "), value)
    ensure_deidentified(screened)
    return value
