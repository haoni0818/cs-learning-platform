"""Display reviewed chapter labels without changing publication or teacher scope."""
import json
from pathlib import Path

_CACHE = None


def _reviews():
    global _CACHE
    if _CACHE is None:
        loaded = _load()
        if loaded is not None:
            _CACHE = loaded
            return loaded
        return {}
    return _CACHE


def _clear_cache():
    global _CACHE
    _CACHE = None


_reviews.cache_clear = _clear_cache


def _load():
    source = Path(__file__).parent / "bank_data" / "paper_chapters_v1.json"
    try:
        with source.open("rb") as handle:
            raw = handle.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024:
            return None
        edits = json.loads(raw.decode("utf-8"))
    except (OSError, ValueError, RecursionError):
        return None
    if not isinstance(edits, dict):
        return None
    def usable(edit):
        return (isinstance(edit, dict)
                and isinstance(edit.get("chapters"), list) and edit["chapters"]
                and isinstance(edit.get("fromChapters"), list) and edit["fromChapters"]
                and isinstance(edit.get("topic"), str)
                and isinstance(edit.get("fingerprint"), str)
                and type(edit.get("marks")) is int)
    # The school API exposes a single primary topic. Extra search tags and
    # secondary chapters in this file belong to the multi-chapter browser.
    # A missing/corrupt file degrades to no relabelling, never a 500.
    return {qid: edit for qid, edit in edits.items()
            if usable(edit) and edit["chapters"][0] != edit["fromChapters"][0]}


def _review(row):
    edit = _reviews().get(row["id"])
    if not edit or row["max_marks"] != edit["marks"]:
        return None
    original = str(edit["fromChapters"][0])
    if "topic" in row:
        if not row["topic"].startswith(f"Chapter {original} · "):
            return None
    elif row.get("chapter") != original:
        return None
    return edit


def public_row(row):
    """Project an already authorised PostgreSQL row, never exposing the digest."""
    result = dict(row)
    fingerprint = result.pop("fingerprint", None)
    edit = _review(result)
    if edit and fingerprint == edit["fingerprint"]:
        result["topic"] = edit["topic"]
    return result


def path_row(row):
    """Keep the original digest for all subsequent evidence checks."""
    edit = _review(row)
    if edit and row["fingerprint"] == edit["fingerprint"]:
        return dict(row, chapter=str(edit["chapters"][0]))
    return row


def teacher_row(bank, row):
    """Check the local source edition even when PostgreSQL is not populated."""
    if row is None:
        return None
    edit = _review(row)
    # All reviewed changes belong to the full-bank release. Its image lookup
    # verifies the original prompt, mark scheme, provenance and image together.
    if edit and not row["practice_ready"] and bank.full_bank_image(row["id"], edit["fingerprint"]):
        return dict(row, topic=edit["topic"])
    return row
