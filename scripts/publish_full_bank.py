"""Explicit, append-only 9618 full release. No switches means offline validation only."""
from __future__ import annotations

import argparse
import asyncio
from collections import Counter
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from question_bank import Catalog, MARK_FIXES, PAGE_SUPPLEMENTS, publication_fingerprint


# Audience expansion requires a reviewed snapshot, never an arbitrary teacher database.
# The offline release audit fully decoded each PNG and compared the original QP crops.
RELEASE_SHA256 = "e6eedf387dc1c7971d937b310cafc65b014fc1444336b60d930f310ca6844b23"
PAPERS = {"1": 270, "2": 251, "3": 353, "4": 96}
EXPECTED = sum(PAPERS.values())
QUESTION_ID = re.compile(r"9618_([sw]\d\d)_([1-4][1-3])_q([1-9]\d?)")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def check_snapshot(bank):
    with bank.path.open("rb") as data:
        digest = hashlib.file_digest(data, "sha256").hexdigest()
    check(digest == RELEASE_SHA256, "Unrecognized full-bank release SHA-256")
    for suffix in ("-wal", "-journal"):
        check(not Path(str(bank.path) + suffix).exists(), "Provide a closed, immutable snapshot")


def inspect_bank(bank, expected):
    check(expected == EXPECTED, f"This release requires exactly {EXPECTED} questions")
    check_snapshot(bank)
    summary = bank.summary()
    with closing(bank._connect()) as db:
        check(db.execute("PRAGMA integrity_check").fetchall()[0][0] == "ok", "Invalid SQLite snapshot")
        check(db.execute("SELECT count(*) FROM question_images").fetchone()[0] == expected,
              "Image count differs from expected count")
    strict = json.loads((ROOT / "bank_data/practice_screenshots_v1.json").read_text(encoding="utf8"))
    items, manifest = [], {}
    papers, sources, strict_ids = Counter(), {}, set()
    for row, png in bank.iter_bank_releases():
        qid = row["id"]
        match = QUESTION_ID.fullmatch(qid)
        check(match and qid not in manifest, "Invalid or duplicate question identifier")
        session, variant, number = match.groups()
        origin = row["provenance"]
        check(row["paper"] == int(variant[0]) and origin["question_number"] == int(number),
              "Inconsistent question reference: " + qid)
        for role in ("qp", "ms"):
            ref = origin[role]
            name = f"9618_{session}_{role}_{variant}.pdf"
            check(ref["file"] == name and re.fullmatch("[0-9a-f]{64}", ref["sha256"])
                  and sources.setdefault(name, ref["sha256"]) == ref["sha256"], "Source mismatch: " + qid)
        check(1 <= row["max_marks"] <= 100 and
              all(row[k].strip() for k in ("prompt", "rubric", "task_type", "topic")),
              "Missing question data: " + qid)
        check(png.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR") and
              png.endswith(b"\x00\x00\x00\x00IEND\xaeB\x60\x82"), "Invalid PNG: " + qid)
        width, height = struct.unpack(">II", png[16:24])
        check(0 < width * height <= 80_000_000, "Unsafe PNG dimensions: " + qid)
        entry = {"question_fingerprint": publication_fingerprint(row),
                 "png_sha256": hashlib.sha256(png).hexdigest()}
        if qid in MARK_FIXES:
            old, corrected, fingerprint = MARK_FIXES[qid]
            check(row["max_marks"] == corrected and
                  publication_fingerprint(dict(row, max_marks=old)) == fingerprint,
                  "Unrecognized mark correction source: " + qid)
        if row["practice_ready"]:
            check(strict.get(qid) == entry, "Strict release mismatch: " + qid)
            strict_ids.add(qid)
        else:
            check(origin.get("full_bank") is True and origin["image_sha256"] == entry["png_sha256"],
                  "Missing full release binding: " + qid)
        papers[str(row["paper"])] += 1
        items.append(row)
        manifest[qid] = {**entry, "mode": "strict" if row["practice_ready"] else "manual",
                         "width": width, "height": height}
    check(len(manifest) == expected == summary["questions"] == summary["question_previews"]
          and papers == PAPERS == summary["by_paper"], "Incomplete question release")
    check(len(strict) == 52 == summary["practice_items"] and strict_ids == strict.keys(),
          "Incomplete strict subset")
    check(len(sources) == 260 == 2 * summary["paired_papers"], "Incomplete QP/MS pair list")
    check(all(manifest[qid]["png_sha256"] == pair[1] for qid, pair in PAGE_SUPPLEMENTS.items()),
          "Incomplete page supplements")
    check_snapshot(bank)
    report = {"snapshot_sha256": RELEASE_SHA256, "questions": len(items), "by_paper": dict(papers),
              "qp_ms_pairs": len(sources) // 2, "strict": len(strict), "manual": len(items) - len(strict),
              "question_images": len(manifest), "rubrics": len(items),
              "page_supplements": len(PAGE_SUPPLEMENTS), "corrected_mark_totals": len(MARK_FIXES),
              "manifest_sha256": hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()}
    return items, manifest, report


def decoded_question(row):
    actual = dict(row)
    actual["provenance"] = json.loads(row["provenance"])
    actual["accepted_exact"] = json.loads(row["accepted"])
    return actual


async def correct_unused_totals(conn, manifest):
    """Only the four known pre-correction releases may change, under row locks."""
    check(conn.is_in_transaction(), "Mark corrections require a transaction")
    await conn.execute("SELECT pg_advisory_xact_lock(9618023)")
    rows = await conn.fetch("""SELECT * FROM school_questions
        WHERE id=ANY($1::text[]) ORDER BY id FOR UPDATE""", sorted(MARK_FIXES))
    check(len(rows) == len(MARK_FIXES), "Missing correction target")
    changes = []
    for row in rows:
        qid = row["id"]
        old, new, previous = MARK_FIXES[qid]
        current = manifest[qid]["question_fingerprint"]
        actual = decoded_question(row)
        check(publication_fingerprint(actual) == row["fingerprint"], "Stored release changed: " + qid)
        if row["max_marks"] == new and row["fingerprint"] == current:
            continue
        check(row["max_marks"] == old and row["fingerprint"] == previous and
              publication_fingerprint(dict(actual, max_marks=new)) == current,
              "Unexpected previous release: " + qid)
        changes.append((qid, old, previous, new, current))
    if changes:
        # The attempts FK acquires a key-share lock against our FOR UPDATE lock.
        # Every review references an attempt. No answers, grades or identities are read.
        used = await conn.fetchval("""SELECT EXISTS(
            SELECT 1 FROM school_attempts WHERE question_id=ANY($1::text[]))""", sorted(MARK_FIXES))
        check(not used, "Correction refused: a target already has submissions")
        for params in changes:
            changed = await conn.execute("""UPDATE school_questions SET max_marks=$4, fingerprint=$5
                WHERE id=$1 AND max_marks=$2 AND fingerprint=$3""", *params)
            check(changed == "UPDATE 1", "Correction target changed concurrently")
    return {"updated": len(changes)}


async def reconcile(conn, items, manifest, *, publish, correct_marks=False):
    """Compare actual PG columns as well as the stored fingerprint and the student image path."""
    from production_bank import practice_image
    from production_store import import_questions

    check(not (publish and correct_marks), "Use separate release operations")
    async with conn.transaction(readonly=not (publish or correct_marks)):
        if correct_marks:
            result = await correct_unused_totals(conn, manifest)
        else:
            result = await import_questions(conn, items) if publish else {}
        rows = await conn.fetch("""SELECT id,topic,prompt,rubric,max_marks,task_type,paper,
            accepted,provenance,fingerprint FROM school_questions WHERE left(id,5)='9618_'""")
        check(len(rows) == len(manifest), "PostgreSQL 9618 count mismatch")
        for row in rows:
            qid = row["id"]
            entry = manifest.get(qid)
            actual = decoded_question(row)
            p = actual["provenance"]
            check(entry and row["fingerprint"] == entry["question_fingerprint"]
                  == publication_fingerprint(actual), "PostgreSQL release mismatch: " + qid)
            blob = await practice_image(qid, row["fingerprint"], p.get("question_image", False),
                                        p.get("full_bank", False))
            check(blob and hashlib.sha256(blob).hexdigest() == entry["png_sha256"],
                  "Student image mismatch: " + qid)
        check_snapshot(Catalog(os.environ["SCHOOL_CATALOG"]))
        return {**result, "verified_postgres": len(rows), "verified_student_images": len(rows)}


async def run(args):
    bank = Catalog(args.catalog)
    items, manifest, report = inspect_bank(bank, args.expect_count)
    if args.publish or args.verify or args.correct_marks:
        from production_store import connect
        configured = os.environ.setdefault("SCHOOL_CATALOG", str(bank.path))
        check(Path(configured).resolve(strict=True) == bank.path, "SCHOOL_CATALOG differs from --catalog")
        conn = await connect()
        try:
            report.update(await reconcile(conn, items, manifest, publish=args.publish,
                                          correct_marks=args.correct_marks))
        finally:
            await conn.close()
    report["operation"] = ("correct-marks" if args.correct_marks else "publish" if args.publish else
                           "verify" if args.verify else "preflight")
    if args.manifest:
        report["entries"] = manifest
    print(json.dumps(report, sort_keys=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--expect-count", type=int, default=EXPECTED)
    parser.add_argument("--manifest", action="store_true", help="Include IDs, modes, dimensions and hashes in JSON")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--publish", action="store_true", help="Atomically append and verify all reviewed-source QPs")
    mode.add_argument("--verify", action="store_true", help="Read-only PostgreSQL and image consistency check")
    mode.add_argument("--correct-marks", action="store_true",
                      help="Correct only the four pinned unused October/November 2022 releases")
    try:
        asyncio.run(run(parser.parse_args()))
    except ValueError as exc:
        raise SystemExit(str(exc)) from None
