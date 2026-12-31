"""Optional, offline-verified print layout for released written questions only."""
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path

from bank_grading import QUESTION_ID

# Pin the approved output. Never treat arbitrary catalogue text as layout instructions.
LAYOUT_SHA256 = "73a516abb6420c3314d533b5f405fb169fbd07493b43a6eec03d70ba1227ab79"
MAX_BYTES = 12 * 1024 * 1024


@lru_cache(maxsize=2)
def _load(path, digest):
    with path.open("rb") as source:
        raw = source.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES or hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Unrecognised reading edition")
    data = json.loads(raw)
    if data["version"] != 1 or not isinstance(data["items"], dict):
        raise ValueError("Unsupported reading edition")
    return data["items"]


def question_pages(question_id, fingerprint, marks):
    """A missing, corrupt or stale supplement must leave the original view intact."""
    if not os.getenv("SCHOOL_CATALOG") or not isinstance(question_id,str) or not QUESTION_ID.fullmatch(question_id):
        return None
    try:
        path = Path(os.environ["SCHOOL_CATALOG"]).resolve(strict=True).with_suffix(".reading.json")
        entry = _load(path, LAYOUT_SHA256).get(question_id)
        if not entry or entry["fingerprint"] != fingerprint:
            return None
        if sum(b.get("marks") or 0 for b in entry["blocks"]) != marks:
            return None
        pages = entry["pages"]
        if not 1 <= len(pages) <= 8:
            return None
        packed = []
        for page in pages:
            w, h = page["width"], page["height"]
            if not (0 < w <= 900 and 0 < h <= 1200 and 1 <= len(page["runs"]) <= 2000):
                return None
            words = []
            for r in page["runs"]:
                x, y, width, size = r["x"], r["y"], r["width"], r["size"]
                if not (0 <= x < w and 0 < y < h and width > 0 and x + width <= w + 0.1 and 6 <= size <= 24):
                    return None
                text = r["text"]
                if not isinstance(text, str) or not 0 < len(text) <= 1024:
                    return None
                style = int(r["bold"]) | (int(r["italic"]) << 1) | (int(r["monospace"]) << 2)
                # Compact positions, font flags and repeated writing lines. The
                # client creates text nodes only. No PDF or arbitrary SVG is sent.
                words.append([x, y, width, size, style, len(text) if not text.strip(".") else text])
            packed.append({"width": w, "height": h, "runs": words})
        return packed
    except (OSError, KeyError, TypeError, ValueError, AttributeError, RecursionError, OverflowError):
        pass
    return None
