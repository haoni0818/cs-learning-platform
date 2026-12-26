"""Build the public item allowlist from a privately reviewed Paper 3 export."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "scripts/p3_round_digests.json"


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def pin(items):
    out = {}
    for item in items:
        key = item["key"]
        if key in out:
            raise ValueError(f"duplicate item {key}")
        digest = hashlib.sha256(compact(item).encode()).digest()
        out[key] = base64.b64encode(digest).decode()
    return out


# Selection codes encode positions, so an order change requires a new revision.
REVISION_HASH = "789656cfdfad5f4d3054aa14fc90f3198e38816bbac87d2cb5c1c1064e46a764"


def manifest():
    data = json.loads(INDEX.read_text("utf-8"))
    if hashlib.sha256(compact(data).encode()).hexdigest() != REVISION_HASH:
        raise ValueError("Invalid round1 manifest or item order")
    return data


def client():
    # The private file (including unselected questions) is never a build input.
    template = (ROOT / "deploy/vercel/p3-pack.js").read_text("utf-8")
    slot = "/*P3_INDEX*/{}"
    if template.count(slot) != 1:
        raise ValueError("Missing Paper 3 round manifest slot")
    return template.replace(slot, compact(manifest()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify a private Paper 3 round pack")
    parser.add_argument("pack", type=Path)
    source = json.loads(parser.parse_args().pack.read_text("utf-8"))
    if (set(source) != {"revision", "items"} or source["revision"] != "round1"
            or pin(source["items"]) != manifest()):
        raise SystemExit("File does not match the round1 manifest")
    print("Verified 305 cards and 55 problems.")
