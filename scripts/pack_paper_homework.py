"""Make a private, ordered set of complete 9618 question images for local import.

Use an approved catalog.sqlite3 with its adjacent catalog.pages directory.
Keep the output in a private directory outside Git and any web root.
"""
from __future__ import annotations

import argparse
from base64 import b64encode
from contextlib import closing
import json
import os
from pathlib import Path
import re
import sqlite3
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from question_bank import Catalog, question_total
from scripts.publish_full_bank import QUESTION_ID, check_snapshot


MAX_PNG = 2 * 1024 * 1024
MAX_FILE = 16 * 1024 * 1024
DEFAULT_TITLE = "Cambridge 9618"
TITLE = re.compile(r"[A-Za-z0-9][A-Za-z0-9 .,&()'·–-]{0,59}")


def validate_request(title, ids):
    if (not isinstance(title, str) or not TITLE.fullmatch(title) or title != title.strip()
            or re.search(r"CS-[A-Z0-9]{8}", title, re.IGNORECASE)):
        raise ValueError("Use a short English title of up to 60 characters without personal details.")
    if not 1 <= len(ids) <= 12:
        raise ValueError("Choose between 1 and 12 question IDs.")
    if any(not isinstance(q, str) or not q.isascii() or not QUESTION_ID.fullmatch(q) for q in ids):
        raise ValueError("Use complete question IDs such as 9618_s24_13_q1.")
    if len(set(ids)) != len(ids):
        raise ValueError("List each question only once.")


def image_url(qid, png):
    if (not isinstance(png, bytes) or not 45 <= len(png) <= MAX_PNG
            or not png.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
            or not png.endswith(b"\x00\x00\x00\x00IEND\xaeB\x60\x82")):
        raise ValueError("Missing or unsupported question PNG for " + qid)
    width, height = struct.unpack_from(">II", png, 16)
    if not (0 < width * height <= 16_000_000 and max(width, height) <= 12_000):
        raise ValueError("Question image exceeds the display limits for " + qid)
    return "data:image/png;base64," + b64encode(png).decode("ascii")


def pack(catalog, ids, title=DEFAULT_TITLE):
    """Read only the selected QP crops and fields used to verify their marks."""
    ids = list(ids)
    validate_request(title, ids)
    bank = Catalog(catalog)
    # The reviewed snapshot pins every crop, including the questions outside
    # the small automatic marking subset. Never accept an arbitrary database.
    check_snapshot(bank)
    items = []
    with closing(sqlite3.connect(bank.path.as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        db.row_factory = sqlite3.Row
        for qid in ids:
            row = db.execute("""
                SELECT q.id, q.max_marks, q.practice_ready, q.provenance, i.png
                FROM questions AS q JOIN question_images AS i ON i.question_id = q.id
                WHERE q.id = ?
            """, (qid,)).fetchone()
            if row is None or not row["png"]:
                raise ValueError("No complete question image found for " + qid)
            marks = question_total(row)
            if type(marks) is not int or not 1 <= marks <= 100:
                raise ValueError("Invalid mark total for " + qid)
            # Two old crops omit part (b). Catalog substitutes the complete
            # page only when both reviewed digests match, or refuses the pack.
            try:
                png = bank._question_png(qid, row["png"])
            except (OSError, ValueError) as error:
                raise ValueError("Missing or invalid catalog.pages supplement for " + qid) from error
            items.append({"id": qid, "marks": marks, "images": [image_url(qid, png)]})
    check_snapshot(bank)
    data = {"format": "cs-paper-pack-v1", "title": title, "items": items}
    encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(encoded) > MAX_FILE:
        raise ValueError("This pack exceeds 16 MiB. Select fewer questions.")
    return encoded


def write_pack(catalog, out, ids, title=DEFAULT_TITLE):
    out = Path(out)
    target = out.resolve()
    if (out.is_symlink() or target.suffix.lower() != ".json" or ":" in target.name
            or target.is_relative_to(ROOT) or out.absolute().is_relative_to(ROOT)
            or any((parent / ".git").exists() for parent in target.parents)):
        raise ValueError("Choose a new private .json file outside Git repositories.")
    if target.exists():
        raise FileExistsError("The output already exists.")
    if not target.parent.is_dir():
        raise ValueError("Choose an existing private output folder.")
    payload = pack(catalog, ids, title)
    # Exclusive creation also handles another writer arriving during validation.
    with open(target, "xb", opener=lambda name, flags: os.open(name, flags, 0o600)) as handle:
        handle.write(payload)
    return len(payload)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", required=True, type=Path, help="Approved local catalog.sqlite3")
    parser.add_argument("--out", required=True, type=Path, help="New private .json outside Git")
    parser.add_argument("--title", default=DEFAULT_TITLE, help="Short title without student or account details")
    parser.add_argument("ids", nargs="+", help="Question IDs in display order, e.g. 9618_s24_13_q1")
    args = parser.parse_args(argv)
    try:
        size = write_pack(args.catalog, args.out, args.ids, args.title)
    except FileExistsError:
        parser.error("Refusing to overwrite an existing file.")
    except (OSError, sqlite3.Error):
        parser.error("Check the local catalogue and the output folder permissions.")
    except ValueError as error:
        parser.error(str(error))
    print(f"Private pack saved with {len(args.ids)} question(s) and {size} bytes. Keep it off public sites.")


if __name__ == "__main__":
    main()
