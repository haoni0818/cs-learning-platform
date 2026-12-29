"""Pin the exact card texts without putting unreviewed content on Pages."""
import argparse
import base64
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.review_flashcard_drafts import COMMIT, ROOT, read_cards

DIGESTS = ROOT / "scripts" / "paper_card_digests.json"
EXAM = ROOT / "scripts" / "paper_card_exam.json"
FIELDS = ("id", "topic", "front", "back")


def fingerprint(card):
    raw = json.dumps([card[key] for key in FIELDS], ensure_ascii=False, separators=(",", ":"))
    return base64.b64encode(sha256(raw.encode("utf-8")).digest()).decode("ascii")


def manifest(cards):
    return {"commit": COMMIT, "digests": {card["id"]: fingerprint(card) for card in cards}}


def exam_edits(ids):
    """Small editorial corrections, separate from the pinned PR and class records."""
    edits = json.loads(EXAM.read_text("utf-8"))
    if not isinstance(edits, dict) or not edits or set(edits) - set(ids):
        raise ValueError("Unknown Paper 3 exam edit")
    for name, edit in edits.items():
        if (not isinstance(edit, dict) or "source" not in edit or len(edit) < 2
                or set(edit) - {"source", "front", "back", "suffix"}
                or not all(isinstance(v, str) and 0 < len(v.strip()) <= 700
                           and "</" not in v and "\x00" not in v for v in edit.values())
                or "suffix" in edit and ("back" in edit or edit["suffix"] not in
                                         ("ENDTYPE", "ENDCLASS", "ENDFUNCTION"))):
            raise ValueError(f"Invalid Paper 3 exam edit: {name}")
    return edits


def client():
    # Ship original fingerprints and editorial wording separately. Reject
    # changes to the revision used for teacher reviews and class publications.
    data = json.loads(DIGESTS.read_text("utf-8"))
    counts = (98, 61, 80, 84, 57)
    ids = {f"p3-{ch}-{n:02d}" for ch, count in enumerate(counts, 13) for n in range(1, count + 1)}
    if (set(data) != {"commit", "digests"} or data["commit"] != COMMIT
            or set(data["digests"]) != ids
            or not all(re.fullmatch(r"[A-Za-z0-9+/]{43}=", s) for s in data["digests"].values())):
        raise ValueError("Invalid Paper 3 review manifest")
    if data != manifest(read_cards()):
        raise ValueError("Paper 3 drafts differ from the reviewed source revision")
    data["exam"] = exam_edits(ids)
    text = (ROOT / "deploy/vercel/paper-card-pack.js").read_text("utf-8")
    slot = "/*PAPER_CARD_MANIFEST*/null"
    if text.count(slot) != 1:
        raise ValueError("Missing Paper 3 review manifest slot")
    return text.replace(slot, json.dumps(data, separators=(",", ":")))


def teacher_pack(out):
    if out.resolve().is_relative_to(ROOT) or out.suffix.lower() != ".json":
        raise ValueError("Choose a private .json destination outside the repository")
    cards = read_cards()
    if manifest(cards) != json.loads(DIGESTS.read_text("utf-8")):
        raise ValueError("The proposed cards do not match the pinned revision")
    payload = json.dumps({"commit": COMMIT, "cards": cards}, ensure_ascii=False, separators=(",", ":"))
    with out.open("x", encoding="utf-8") as handle:
        handle.write(payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    teacher_pack(parser.parse_args().out)
