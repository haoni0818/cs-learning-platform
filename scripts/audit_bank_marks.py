"""Offline verification of every numbered 9618 question against the pinned QP PDFs."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
import sys

import pymupdf

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from question_bank import Catalog, MARK_FIXES, PAGE_SUPPLEMENTS
from scripts.build_question_bank import paper_index
from scripts.publish_full_bank import check, inspect_bank


def printed_marks(pdf):
    """Locate numbered questions and right-aligned marks in this release's layouts."""
    starts, points = {}, []
    for page in pdf:
        if not page.number:
            continue
        for x, y, _, _, word, *_ in page.get_text("words"):
            if not 45 < y < 806:
                continue
            # A few 2021 papers have the left question column further in.
            if (48 < x < 53 or (pdf.name and Path(pdf.name).name.startswith("9618_s21_")
                                and 71 < x < 74)) and word == str(len(starts) + 1):
                starts[len(starts) + 1] = (page.number, y)
            # A dotted answer line can be joined to the closing mark by PDF extraction.
            match = re.fullmatch(r"\.*\[(\d{1,2})\]", word)
            if match and (x > 523 or word.startswith("....")):
                points.append((page.number, y, int(match[1])))
    result = {}
    for n, start in starts.items():
        end = starts.get(n + 1, (len(pdf), 0))
        parts = [point for point in points if start <= (point[0], point[1] + 4) < end]
        check(parts, "No printed mark found")
        result[n] = ([mark for _, _, mark in parts], start[0] != max(p for p, _, _ in parts))
    return result


def verify(papers, catalog):
    items, _, report = inspect_bank(Catalog(catalog), 970)
    index = paper_index(papers)
    sources, groups = {}, defaultdict(dict)
    for row in items:
        origin = row["provenance"]
        for key in ("qp", "ms"):
            sources[origin[key]["file"]] = origin[key]["sha256"]
        groups[origin["qp"]["file"]][origin["question_number"]] = row
    check(set(index) == set(sources), "Local QP/MS edition list differs from release")
    for name, digest in sources.items():
        check(hashlib.sha256(index[name].read_bytes()).hexdigest() == digest, "PDF mismatch: " + name)
    verified, several_pages, corrections = 0, 0, {}
    for name, questions in groups.items():
        with pymupdf.open(index[name]) as pdf:
            printed = printed_marks(pdf)
        check(printed.keys() == questions.keys(), "Question sequence mismatch: " + name)
        for n, row in questions.items():
            parts, spans_pages = printed[n]
            qid = row["id"]
            check(sum(parts) == row["max_marks"], "Question marks mismatch: " + qid)
            if qid in MARK_FIXES:
                # The Q2/Q3 boundary in both reviewed November 2022 schemes falls
                # between pages 15 and 16. Compare every MS component to the QP.
                scheme = row["provenance"]["ms"]["file"]
                with pymupdf.open(index[scheme]) as pdf:
                    scores = [int(t) for page in pdf if page.number >= 7 and (page.number < 15) == (n == 2)
                              for x, y, _, _, t, *_ in page.get_text("words")
                              if x > 530 and 80 < y < 780 and re.fullmatch(r"\d{1,2}", t)]
                check(scores == parts, "Component-level QP/MS mismatch: " + qid)
                corrections[qid] = sum(parts)
            if qid in PAGE_SUPPLEMENTS:
                check(spans_pages, "Expected a question split across pages")
            verified += 1
            several_pages += spans_pages
    check(verified == report["questions"] and corrections.keys() == MARK_FIXES.keys(), "Incomplete audit")
    return {"source_pdf_hashes": len(sources), "verified_question_marks": verified,
            "first_to_last_mark_spans_pages": several_pages,
            "verified_corrected_totals": corrections, "manifest_sha256": report["manifest_sha256"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--papers", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(verify(args.papers, args.catalog), sort_keys=True))
