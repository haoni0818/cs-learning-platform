"""Exact subpart identities and marks from the approved 9618 grading release."""
from functools import lru_cache
import os
import re

import bank_grading
from learning_links import FOCUS


# These are the two levels actually used by this release. A lone (i) has
# no parent and must never be treated as the first child of a guessed part.
_LETTERS = tuple("abcdefgh")
_ROMANS = ("i", "ii", "iii", "iv", "v", "vi")
_KEY = re.compile(r"\(([a-h])\)(?:\(([iv]+)\))?")
_RANGE = re.compile(_KEY.pattern + r"(?:–\(([a-hiv]+)\))?")
_RECORD = re.compile(
    r"(?:(?:第[1-9][0-9]?组 *)?Q?([1-9][0-9]?) *)?"
    r"(?:\(([a-h])\)|([a-h]))(?: *\(([iv]+)\)|([iv]+))?", re.ASCII | re.I)


def _allocation(caps):
    """Require disjoint, gap-free leaf labels. Never split a parent's marks."""
    if not isinstance(caps, dict) or not caps:
        return False
    groups = {}
    for key, cap in caps.items():
        if type(key) is not str or type(cap) is not int or cap <= 0:
            return False
        match = _KEY.fullmatch(key)
        if not match:
            return False
        parent, child = match.groups()
        groups.setdefault(parent, set()).add(child)
    return (set(groups) == set(_LETTERS[:len(groups)]) and
            all(parts == {None} or parts == set(_ROMANS[:len(parts)]) for parts in groups.values()))


@lru_cache(maxsize=1024)
def _verified(source, release, question_id, fingerprint, max_marks):
    # Source path and pinned manifest digest are both part of the cache key.
    # Only keep the immutable mark allocation, never the context or an error.
    record = dict(question_id=question_id, fingerprint=fingerprint, max_marks=max_marks)
    context = bank_grading.grading_context(record, with_images=False)
    parts = context["parts"]
    if (type(context["max_marks"]) is not int or context["max_marks"] != max_marks
            or not _allocation(parts) or sum(parts.values()) != max_marks):
        raise ValueError("No complete subpart allocation")
    return tuple(parts.items())


def limits(question_id: str, fingerprint: str, max_marks: int) -> dict[str, int]:
    """Read only a verified, complete allocation for this publication."""
    source = os.getenv("SCHOOL_CATALOG")
    if (not source or type(question_id) is not str or not bank_grading.QUESTION_ID.fullmatch(question_id)
            or type(fingerprint) is not str or not fingerprint
            or type(max_marks) is not int or max_marks <= 0):
        return {}
    try:
        return dict(_verified(os.path.abspath(source), bank_grading.MANIFEST_SHA256,
                              question_id, fingerprint, max_marks))
    except (OSError, ValueError, TypeError, LookupError, AttributeError, RuntimeError, OverflowError):
        return {}


def labels(topic: str, question_id: str) -> tuple[str, ...]:
    """Expand only explicit scopes. A parent label stays a parent label."""
    if type(topic) is not str or type(question_id) is not str:
        return ()
    scope = FOCUS.get((topic, question_id), "").partition(" · ")[0]
    result = []
    for segment in scope.split("、"):
        match = _RANGE.fullmatch(segment)
        if not match:
            return ()
        letter, roman, end = match.groups()
        options = _ROMANS if roman else _LETTERS
        first = roman or letter
        if first not in options or (end and end not in options):
            return ()
        start = options.index(first)
        stop = options.index(end) if end else start
        if end and stop <= start:
            return ()
        prefix = f"({letter})" if roman else ""
        for entry in options[start:stop + 1]:
            label = f"{prefix}({entry})"
            if any(label.startswith(other) or other.startswith(label) for other in result):
                return ()
            result.append(label)
    return tuple(result)


def normalize(part: str, question_id: str) -> str | None:
    """Parse an explicit historical label without guessing a missing question or parent."""
    if (type(part) is not str or not 1 <= len(part) <= 40 or type(question_id) is not str
            or not bank_grading.QUESTION_ID.fullmatch(question_id)):
        return None
    match = _RECORD.fullmatch(part.strip(" "))
    if not match:
        return None
    number, parent, bare_parent, roman, compact = match.groups()
    if number and number != question_id.rsplit("_q", 1)[1]:
        return None
    # With no delimiters or question number, an ordinary word such as
    # "div" cannot safely be distinguished from a compact subpart code.
    if compact and bare_parent and not number:
        return None
    key = f"({(parent or bare_parent).lower()})"
    if roman or compact:
        child = (roman or compact).lower()
        if child not in _ROMANS:
            return None
        key += f"({child})"
    return key


def validated(scores, caps, total) -> dict[str, int]:
    """Copy a complete, bounded, exactly reconciled score sheet, including zeros."""
    if (type(total) is not int or not isinstance(scores, dict) or not _allocation(caps)
            or scores.keys() != caps.keys()):
        return {}
    if any(type(score) is not int or not 0 <= score <= caps[key] for key, score in scores.items()):
        return {}
    return dict(scores) if sum(scores.values()) == total else {}
