"""Display reviewed chapter labels without changing publication or teacher scope."""
import json
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def _reviews():
    source = Path(__file__).parent / "bank_data" / "paper_chapters_v1.json"
    try:
        edits = json.loads(source.read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError):
        return {}
    if not isinstance(edits, dict):
        return {}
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
