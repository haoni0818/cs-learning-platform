"""Build an optional private reading view for unambiguous prose in the verified 9618 QPs.

Run with --catalog PATH --papers ROOT to audit. Add --build once to create the
catalog.reading.json sidecar beside the private catalogue. No network or school
service required. Unsupported layouts stay on their published original image.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
import os
from pathlib import Path
import re
import sys

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from bank_grading import MANIFEST_SHA256
from question_bank import Catalog
from scripts.build_grading_bank import (
    SYMBOLS, clean_token, digest, layout, page_words, qp_bands, qp_markers, serial, shapes,
)
from scripts.build_question_bank import local_file, paper_index
from scripts.publish_full_bank import EXPECTED, check, inspect_bank

# Reject content for which position, font or symbols could change the meaning.
# The original released image always remains the fallback.
STRUCTURED = re.compile(
    r"\b(?:diagrams?|figures?|tables?|grids?|draw|sketch|graphs?|flowcharts?|"
    r"circuits?|logic gates?|pseudocode|program code|source code|assembly language|"
    r"SQL|worksheet|spreadsheet|fill in|insert the missing|complete the following)\b"
    r"|[←→=<>×÷±−^∇{}*]|[A-Za-z]\w*\(\)|\b[01](?:\s+[01]){3,}\b",
    re.IGNORECASE,
)
CODE = re.compile(
    r"\b(?:INPUT|OUTPUT|IF|THEN|ENDIF|WHILE|ENDWHILE|REPEAT|UNTIL|FOR|NEXT|"
    r"FUNCTION|ENDFUNCTION|PROCEDURE|ENDPROCEDURE|DECLARE|RETURN|OPENFILE|"
    r"READFILE|WRITEFILE|CLOSEFILE|CALL|INTEGER|REAL|STRING|BOOLEAN|ARRAY)\b"
)
PART = re.compile(r"\([a-z]{1,5}\)")
SCORE = re.compile(r"(?:___\s*)?\[(\d{1,2})\]$")
BULLETS = {"•", "○", "◦"}


class OriginalOnly(Exception):
    """A valid QP which cannot be represented safely by simple text blocks."""


def require(condition, reason):
    if not condition:
        raise OriginalOnly(reason)


def prose_page(page, band):
    require(not page.rotation, "rotated")
    for _, rect in shapes(page):
        # Include zero-height horizontal and zero-width vertical strokes.
        require(not pymupdf.Rect(rect.x0 - .5, rect.y0 - .5, rect.x1 + .5, rect.y1 + .5)
                .intersects(band), "graphics")


# Some editions wrap both weights in the same synthetic "AllAndNone" font.
# Compare the embedded advances against the two Helvetica metric sets only
# for those fonts. The actual position and width always come from the PDF.
REGULAR = pymupdf.Font("helv")
BOLD = pymupdf.Font("hebo")


def run_bold(span, chars, text, first):
    if not span["font"].startswith("AllAndNone"):
        return bool(span["flags"] & 16)
    if first or PART.fullmatch(text):
        return True
    size = span["size"]
    widths = [(ord(ch["c"]), (ch["bbox"][2] - ch["bbox"][0]) / size)
              for ch in chars if ch["c"].isascii() and ch["c"].isalpha()]
    if not widths:
        return False
    def error(font):
        return sum(abs(font.glyph_advance(code) - width) for code, width in widths)
    return error(BOLD) + .025 < error(REGULAR)


def positioned(page, band, first):
    """Read each word and each writing line at its real QP baseline, in PDF points."""
    flags = pymupdf.TEXTFLAGS_RAWDICT & ~pymupdf.TEXT_PRESERVE_IMAGES
    runs = []
    for block in page.get_text("rawdict", clip=band, flags=flags)["blocks"]:
        for line in block.get("lines", []):
            require(line["dir"] == (1, 0), "rotated")
            for span in line["spans"]:
                chars = span["chars"]
                raw = "".join(ch["c"] for ch in chars)
                for word in re.finditer(r"\S+", raw):
                    # Keep the score separate even if its dots touch the bracket.
                    for part in re.finditer(r"\.{5,}|…{3,}|(?:(?!\.{5}|…{3}).)+", word[0]):
                        start = word.start() + part.start()
                        group = chars[start:start + len(part[0])]
                        text = part[0].translate(SYMBOLS)
                        x, y = group[0]["origin"]
                        width = group[-1]["bbox"][2] - x
                        size = span["size"]
                        require(text.isprintable() and width > 0 and x >= band.x0 and
                                x + width <= band.x1 + .01 and band.y0 < y < band.y1 and
                                9 <= size <= 13 and not span["flags"] & 1, "special typography")
                        runs.append({"x": round(x - band.x0, 2), "y": round(y - band.y0, 2),
                                     "width": round(width, 2), "size": round(size, 2),
                                     "bold": run_bold(span, group, text, first and not runs),
                                     "italic": bool(span["flags"] & 2),
                                     "monospace": bool(span["flags"] & 8), "text": text})
    require(runs, "empty page")
    return {"width": round(band.width, 2), "height": round(band.height, 2), "runs": runs}


def word_rows(words, band):
    """Match the released QP line grouping and retain coordinates for wrap detection."""
    rows = []
    for x, y, u, v, raw in sorted(words, key=lambda w: ((w[1]+w[3])/2, w[0])):
        mid = (y + v) / 2
        if not (band.x0 - .5 <= x < band.x1 and band.y0 <= mid <= band.y1):
            continue
        token = clean_token(raw)
        require(token and token.isprintable() and not re.search(r"[\ufffd\ue000-\uf8ff|]", token),
                "unknown glyph")
        if not rows or mid - rows[-1][0] > 3.6:
            rows.append((mid, []))
        rows[-1][1].append((x, u, token))
    for mid, row in rows:
        yield mid, sorted(row)


def blocks_for(lines, number, parts, marks):
    blocks = []
    current = ""
    part = ""
    allocated = {}
    previous = None
    first = True
    for page, mid, row in lines:
        labels = []
        if first:
            require(row[0][2] == str(number), "question label")
            labels.append(row.pop(0)[2])
            first = False
        while row and PART.fullmatch(row[0][2]):
            label = row.pop(0)[2]
            if label in {"(i)", "(ii)", "(iii)", "(iv)", "(v)", "(vi)"}:
                current = part + label
            else:
                part = current = label
            require(any(k.startswith(current) for k in parts), "part label")
            labels.append(label)
        bullet = bool(row and row[0][2] in BULLETS)
        if bullet:
            require(not labels and row[0][2] == "•", "nested bullet")
            row.pop(0)
        indent = current.count("(")
        require(indent <= 2, "part depth")
        for before, after in zip(row, row[1:]):
            if not SCORE.fullmatch(after[2]) and after[2] != "___":
                require(-2 <= after[0] - before[1] < 15, "column or overlap")
        text = " ".join(word[2] for word in row)
        score = SCORE.search(text)
        if score:
            require(row[-1][1] >= 521, "ambiguous score")
            text = text[:score.start()].rstrip()
        blank = text.endswith("___")
        if blank:
            text = text[:-3].rstrip()
        require(not re.search(r"___|[\[\]•○◦]", text), "inline blank or symbol")
        require(not labels or text, "orphan label")
        require(not bullet or text, "orphan bullet")
        if text:
            x = row[0][0]
            require(63 <= x <= 180, "unaligned text")
            if (previous and not labels and not bullet and not blank and page == previous[0]
                    and 8 <= mid - previous[1] <= 16 and abs(x - previous[2]) <= 5):
                require(not blocks[-1]["text"].endswith(("-", "‑")), "hyphenation")
                blocks[-1]["text"] += " " + text
            else:
                block = {"kind": "bullet" if bullet else "text", "text": text, "indent": indent}
                if labels:
                    block["label"] = " ".join(labels)
                blocks.append(block)
            previous = (page, mid, x)
        if score:
            value = int(score[1])
            require(blocks and current not in allocated and "marks" not in blocks[-1],
                    "ambiguous allocation")
            if parts:
                require(parts.get(current) == value, "part allocation")
            allocated[current] = blocks[-1]["marks"] = value
        if blank or score or not text:
            previous = None
    require(blocks and list(allocated.values()) == marks and (not parts or allocated == parts)
            and "marks" in blocks[-1], "unmatched marks")
    return blocks


def read_blocks(doc, words, regions, row, prompt, parts, marks):
    """Source every displayed token from the QP. The approved prompt is a check only."""
    require(not STRUCTURED.search(prompt) and not CODE.search(prompt), "structured")
    rendered, pages = [], []
    lines = []
    for p, band in regions:
        prose_page(doc[p], band)
        pages.append(positioned(doc[p], band, not pages))
        rendered.append(layout(words[p], band, "qp", row["provenance"]["qp"]["file"], p))
        lines.extend((p, mid, line) for mid, line in word_rows(words[p], band))
    require("\n".join(filter(None, rendered)).strip() == prompt, "prompt mismatch")
    blocks = blocks_for(lines, row["provenance"]["question_number"], parts, marks)
    # Reassemble all visible text, structural labels, bullets and marks, in order.
    # Exclude only spacing, synthetic column dividers and the QP's writing lines.
    projection = []
    for b in blocks:
        projection.extend([b.get("label", ""), "•" if b["kind"] == "bullet" else "", b["text"]])
        if "marks" in b:
            projection.append(f"[{b['marks']}]")
    require(re.sub(r"\s", "", "".join(projection)) == re.sub(r"\s|\||___", "", prompt),
            "incomplete text")
    ink = "".join(run["text"] for page in pages for run in page["runs"]
                  if not re.fullmatch(r"\.{5,}|…{3,}", run["text"]))
    require(ink == re.sub(r"\s|\||___", "", prompt),
            "positioned text mismatch")
    return blocks, pages


def extract(bank, papers):
    rows, releases, report = inspect_bank(bank, EXPECTED)
    grading = bank.path.with_suffix(".grading")
    blob = local_file(grading / "manifest.json").read_bytes()
    check(digest(blob) == MANIFEST_SHA256, "Unapproved grading manifest")
    manifest = json.loads(blob)
    check(manifest["release"] == report["manifest_sha256"] and
          manifest["entries"].keys() == releases.keys(), "Wrong grading release")
    grouped = defaultdict(dict)
    for row in rows:
        ref = row["provenance"]
        grouped[ref["qp"]["file"]][ref["question_number"]] = row
    index = paper_index(papers)
    check({name for name in index if "_qp_" in name} == grouped.keys(), "Unexpected QP list")
    skipped, items = Counter(), {}
    for name, questions in sorted(grouped.items()):
        data = local_file(index[name]).read_bytes()
        sha = digest(data)
        check(all(r["provenance"]["qp"]["sha256"] == sha for r in questions.values()),
              "QP edition mismatch: " + name)
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            words = {page.number: list(page_words(page)) for page in doc}
            starts, points = qp_markers(words, name)
            check(starts.keys() == questions.keys(), "QP sequence mismatch: " + name)
            for number, row in questions.items():
                qid = row["id"]
                proof = manifest["entries"][qid]
                fingerprint = releases[qid]["question_fingerprint"]
                check(proof["fingerprint"] == fingerprint, "Publication mismatch: " + qid)
                raw = local_file(grading / (qid + ".json")).read_bytes()
                check(digest(raw) == proof["sha256"], "Grading digest mismatch: " + qid)
                verified = json.loads(raw)
                end = starts.get(number + 1, (999, 0))
                selected = sorted(pt for pt in points if starts[number] <= (pt[0], pt[1] + 4) < end)
                marks = [pt[2] for pt in selected]
                check(verified["question_id"] == qid and verified["sources"]["qp"]["sha256"] == sha
                      and marks == verified["printed_marks"] and sum(marks) == row["max_marks"]
                      == verified["max_marks"], "Question or mark mismatch: " + qid)
                if any(image["role"] == "qp" for image in verified["images"]):
                    skipped["QP image"] += 1
                    continue
                regions = list(qp_bands(doc, starts[number], selected, end))
                try:
                    blocks, pages = read_blocks(doc, words, regions, row, verified["prompt"],
                                         verified["parts"], marks)
                except OriginalOnly as exc:
                    skipped[str(exc)] += 1
                    continue
                items[qid] = {"fingerprint": fingerprint, "blocks": blocks, "pages": pages}
    check(items and len(items) + sum(skipped.values()) == len(rows), "Incomplete extraction")
    return {"version": 1, "items": items}, skipped


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", required=True, type=Path)
    parser.add_argument("--papers", required=True, type=Path)
    parser.add_argument("--build", action="store_true", help="Create a new private sidecar, never overwrite")
    args = parser.parse_args()
    bank = Catalog(local_file(args.catalog))
    path = bank.path.with_suffix(".reading.json")
    check(not path.is_relative_to(ROOT), "Keep reading layouts outside the source tree")
    if args.build:
        check(not path.exists(), "Refusing to replace an existing layout file")
    result, skipped = extract(bank, args.papers)
    encoded = serial(result)
    if args.build:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as output:
            output.write(encoded)
    if path.exists():
        check(local_file(path).read_bytes() == encoded, "Reading layout differs from verified QPs")
    print(json.dumps({"items": len(result["items"]), "original_only": skipped,
                      "bytes": len(encoded), "sha256": digest(encoded)}, sort_keys=True))


if __name__ == "__main__":
    main()
