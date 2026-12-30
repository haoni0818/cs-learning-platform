"""Read only staff-approved, source-bound grading material. Never read learner files."""
from __future__ import annotations

from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re


# Updated only after independently reproducing and comparing the official QP/MS release.
MANIFEST_SHA256 = "5ee632508349eda827a96970f7d58e53386f9686d8fefd75cb5827179a27a66b"
QUESTION_ID = re.compile(r"9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?")
MAX_IMAGE_BYTES = 1536 * 1024


def _read(path, expected, limit):
    with path.open("rb") as source:
        raw = source.read(limit + 1)
    if not raw or len(raw) > limit or hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("Grading release integrity check failed")
    return raw


@lru_cache(maxsize=4)
def _manifest(path, digest):
    manifest = json.loads(_read(path, digest, 512 * 1024))
    if manifest["schema"] != 1 or len(manifest["entries"]) != 970:
        raise ValueError("Invalid grading release")
    return manifest["entries"]


def grading_context(record, *, with_images=True):
    """Load the staff-side context for exactly one PG release, excluding the answer."""
    try:
        qid = record["question_id"]
        if not QUESTION_ID.fullmatch(qid):
            raise ValueError("Unknown grading question")
        root = Path(os.environ["SCHOOL_CATALOG"]).resolve(strict=True).with_suffix(".grading")
        entries = _manifest(root / "manifest.json", MANIFEST_SHA256)
        proof = entries[qid]
        if proof["fingerprint"] != record["fingerprint"]:
            raise ValueError("Wrong grading release")
        data = json.loads(_read(root / (qid + ".json"), proof["sha256"], 100_000))
        if (data["question_id"] != qid or data["max_marks"] != record["max_marks"]
                or not data["prompt"].strip() or not data["rubric"].strip()):
            raise ValueError("Mismatched grading question")
        parts = data["parts"]
        if parts and (sum(parts.values()) != data["max_marks"] or any(
                not re.fullmatch(r"(?:\([a-z]+\))+", key) or type(value) is not int or value <= 0
                for key, value in parts.items())):
            raise ValueError("Invalid subpart allocation")
        images = []
        for i, item in enumerate(data["images"] if with_images else (), 1):
            # No filenames, URLs or source paths from a request can enter this lookup.
            image = _read(root / f"{qid}-{i}.png", item["sha256"], MAX_IMAGE_BYTES)
            if not image.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Invalid grading evidence")
            images.append(image)
        return {key: data[key] for key in ("prompt", "rubric", "max_marks", "parts")} | {"images": images}
    except (OSError, KeyError, TypeError, IndexError, UnicodeError,
            AttributeError, RecursionError) as error:
        raise ValueError("Approved grading context unavailable") from error


def release_text(qid, fingerprint, maximum):
    """Optional display correction. Grading always uses the strict loader above."""
    if not os.getenv("SCHOOL_CATALOG") or not isinstance(qid, str) or not QUESTION_ID.fullmatch(qid):
        return {}
    try:
        data=grading_context(dict(question_id=qid,fingerprint=fingerprint,max_marks=maximum),with_images=False)
        return {"prompt":data["prompt"], "rubric":data["rubric"]}
    except ValueError:
        return {}
