"""Reviewed short checks shared by the school marker and the study site.

The order of topics and rows fixes existing skill IDs. A link identifies a
printed part and its cap, never a learner or their answer. The empty label
is only valid when the original question has no scored subparts.
"""
from dataclasses import dataclass
from functools import cache
import json
from pathlib import Path
import re


SOURCE = Path(__file__).with_name("bank_data") / "exam_points_v1.json"
FIRST_TOPIC = 68


@dataclass(frozen=True)
class ExamPoint:
    chapter: int
    label: str
    variants: tuple


def _unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate entry in the exam practice index")
    return data


def _read(path):
    # Any shape corruption in the index file must surface as ValueError
    # so callers degrade instead of 500ing on unpacking/indexing errors.
    try:
        return _read_inner(path)
    except (TypeError, KeyError, IndexError, AttributeError) as error:
        raise ValueError("Invalid exam practice index") from error


def _read_inner(path):
    with path.open("rb") as f:
        raw = f.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("Exam practice index is oversize")
    data = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique)
    # Shape corruption must surface as ValueError so callers degrade
    # instead of 500ing on AttributeError from .items() on a list.
    if (not isinstance(data, dict) or not isinstance(data.get("topics"), list)
            or not isinstance(data.get("links"), dict)
            or not isinstance(data.get("conditional"), dict)):
        raise ValueError("Invalid exam practice index")
    points, references, questions = {}, [], {}
    for i, (chapter, _, rows) in enumerate(data["topics"], FIRST_TOPIC):
        if type(chapter) is not int or not 2 <= chapter <= 20 or not 2 <= len(rows) <= 4:
            raise ValueError("Invalid chapter practice group")
        for j, (label, front, back, cases) in enumerate(rows):
            if (len(cases) != 3 or any(len(case) != 6 or len(set(case[1:4])) != 3 for case in cases)
                    or len({case[0] for case in cases}) != 3
                    or not all(isinstance(v, str) and v.strip() for v in [label, front, back, *sum(cases, [])])):
                raise ValueError("Invalid exam check")
            points[i * 4 + j] = ExamPoint(chapter, label, tuple(map(tuple, cases)))
    for qid, (maximum, parts) in data["links"].items():
        if not isinstance(parts, dict):
            raise ValueError("Invalid source question")
        if (not re.fullmatch(r"9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?", qid)
                or type(maximum) is not int or not 1 <= maximum <= 75 or not parts):
            raise ValueError("Invalid source question")
        total = 0
        for part, row in parts.items():
            skill, cap, *limit = row
            if (type(skill) is not int or skill not in points or type(cap) is not int or cap < 1
                    or (not part and (len(parts) != 1 or cap != maximum))
                    or (part and not re.fullmatch(r"\([a-z]\)(?:\([ivx]+\))?", part))):
                raise ValueError("Invalid exam part " + qid + part)
            indices = limit[0] if limit else [0, 1, 2]
            if (len(limit) > 1 or not isinstance(indices, list) or not indices
                    or any(type(n) is not int or n not in (0, 1, 2) for n in indices)
                    or len(set(indices)) != len(indices)):
                raise ValueError("Invalid linked variants")
            total += cap
            references.append((qid, part or None, skill, cap))
            questions[qid, part or None] = tuple(points[skill].variants[n] for n in indices)
        if total > maximum:
            raise ValueError("Linked marks exceed the question total")
    for qid, (maximum, parts) in data["conditional"].items():
        if not isinstance(parts, dict):
            raise ValueError("Invalid mixed question")
        expected, direct = data["links"].get(qid, (maximum, {}))
        if (not re.fullmatch(r"9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?", qid)
                or type(maximum) is not int or not 1 <= maximum <= 75 or maximum != expected
                or not parts or set(parts).intersection(direct)):
            raise ValueError("Invalid mixed question")
        total = sum(row[1] for row in direct.values())
        for part, candidates in parts.items():
            if (not candidates or len({row[0] for row in candidates}) != len(candidates)
                    or any(type(skill) is not int or skill not in points or type(cap) is not int
                           or cap < 1 or cap != candidates[0][1] for skill, cap in candidates)
                    or (not part and (len(parts) != 1 or candidates[0][1] != maximum))
                    or (part and not re.fullmatch(r"\([a-z]\)(?:\([ivx]+\))?", part))):
                raise ValueError("Invalid mixed part " + qid + part)
            total += candidates[0][1]
        if total > maximum:
            raise ValueError("Mixed marks exceed the question total")
    return points, tuple(references), questions


@cache
def _bank():
    return _read(SOURCE)


def get(skill_id):
    return _bank()[0][skill_id]


def links():
    return _bank()[1]


def variants(qid, part):
    return _bank()[2].get((qid, part), ())
