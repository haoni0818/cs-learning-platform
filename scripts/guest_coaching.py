"""Build exact, optional feedback for the public Chapter 1 question variants."""
from unicodedata import normalize

import daily_items
import mistake_guide


def _wrong_key(item, value):
    """Use the browser's answer format, retaining bit width and letter case."""
    if not isinstance(value, str) or len(value) > 32:
        return None
    value = normalize("NFKC", value).replace("−", "-").strip()
    try:
        if daily_items.check(item, value):
            return None
    except ValueError:
        return None
    if item._notation == "letter":
        return value
    if item._notation in ("binary", "hex"):
        prefix = "0b" if item._notation == "binary" else "0x"
        if value[:2].lower() == prefix:
            value = value[2:]
        return value.replace(" ", "").upper()
    # The public exercises use small whole numbers. Never turn an imprecise
    # JavaScript Number into a diagnosis for a different integer.
    digits = value.removesuffix("%").split(".")[0].replace(" ", "").replace(",", "")
    number = int(digits)
    return str(number) if abs(number) < 2**53 else None


def _matches(item):
    candidates = {}
    for code, value in item._mistakes:
        key = _wrong_key(item, value)
        if key is not None:
            candidates.setdefault(key, set()).add(code)
    # Resolve ambiguity before looking up public codes. An unknown cause
    # colliding with a known one still makes the diagnosis unreliable.
    result = {}
    for key, causes in candidates.items():
        if len(causes) == 1:
            code, = causes
            if mistake_guide.public(code):
                result[key] = code
    return result


def coaching():
    """Index by the same skill and variant positions as the public bank."""
    from scripts.build_vercel import TOPICS, _examples

    matches = [[_matches(item) for item in _examples(topic, step)]
               for topic, _, labels in TOPICS for step in range(len(labels))]
    used = {code for skill in matches for row in skill for code in row.values()}
    fields = ("title", "tip", "prompt", "options", "key", "why")
    guides = {}
    for code in sorted(used):
        guide = mistake_guide.public(code)["guide"]
        guides[code] = {field: guide[field] for field in fields}
    return {"matches": matches, "guides": guides}
