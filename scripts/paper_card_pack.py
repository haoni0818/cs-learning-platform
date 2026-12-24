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
FIELDS = ("id", "topic", "front", "back")


def fingerprint(card):
    raw = json.dumps([card[key] for key in FIELDS], ensure_ascii=False, separators=(",", ":"))
    return base64.b64encode(sha256(raw.encode("utf-8")).digest()).decode("ascii")


def manifest(cards):
    return {"commit": COMMIT, "digests": {card["id"]: fingerprint(card) for card in cards}}


def client():
    # The public site gets fingerprints only. Block a build if a draft has
    # drifted from the revision used for teacher reviews or published cards.
    data = json.loads(DIGESTS.read_text("utf-8"))
    counts = (98, 61, 80, 84, 57)
    ids = {f"p3-{ch}-{n:02d}" for ch, count in enumerate(counts, 13) for n in range(1, count + 1)}
    if (set(data) != {"commit", "digests"} or data["commit"] != COMMIT
            or set(data["digests"]) != ids
            or not all(re.fullmatch(r"[A-Za-z0-9+/]{43}=", s) for s in data["digests"].values())):
        raise ValueError("Invalid Paper 3 review manifest")
    if data != manifest(read_cards()):
        raise ValueError("Paper 3 drafts differ from the reviewed source revision")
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
