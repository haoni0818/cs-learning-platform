"""Independent checks for unambiguous single-value cells in the private 9618 MS.

Read the verified table at runtime. Do not embed answer keys in the repository.
An uncertain interpretation never generates credit or a replacement score.
"""
import re

from marking_policy import sections

_ROW = re.compile(r"(?m)^[0-9]+((?:\([a-z]+\))+)[ \t]*\|[ \t]*")
_HEADER = re.compile(r"1 mark for(?: (?:a )?correct answer)?:?\s*\|\s*1\s*\n", re.I)
_VALUE = re.compile(r"[-+]?[A-Fa-f0-9](?:[ \t\u2009\u00a0]*[A-Fa-f0-9]){0,39}")


def _literal(text):
    text = text.strip().replace("−", "-")
    if _VALUE.fullmatch(text) and any(c.isdigit() for c in text):
        return "".join(text.split()).upper()
    return None


def literals(rubric, limits):
    table = _ROW.split(rubric.partition('\nVerified marks:')[0])
    labels = table[1::2]
    if len(labels) != len(limits) or set(labels) != set(limits):
        return {}
    keys = {}
    for part, cell in zip(labels, table[2::2]):
        if limits[part] != 1:
            continue
        cell = cell.strip()
        leading = _HEADER.match(cell)
        if leading:
            candidate = cell[leading.end():]
        elif cell.count('|') == 1 and cell.split('|')[1].strip() == '1':
            candidate = cell.split('|')[0]
        else:
            continue
        if value := _literal(candidate):
            keys[part] = value
    return keys


def confirmed_matches(record):
    """Award only an exact, explicitly labelled single-mark match."""
    limits = record["parts"]
    answers = sections(record["answer"], limits)
    if not answers:
        return {}
    keys = literals(record["rubric"], limits)
    return {part: 1 for part, expected in keys.items()
            if _literal(answers[part].lstrip(":：").strip()) == expected}


def agrees(record, points):
    limits = record['parts']
    answers = sections(record['answer'], limits)
    if not answers:
        return True
    expected = literals(record['rubric'], limits)
    for row in points:
        part = row['part']
        if part not in answers:
            return False
        # A syntactically empty answer cannot earn marks, even if another
        # part happens to contain the expected value.
        if not answers[part] and row['awarded']:
            return False
        if part in expected:
            actual = _literal(answers[part].lstrip(':：').strip())
            if actual and (actual == expected[part]) != (row['awarded'] == 1):
                return False
    return True
