"""Rebuild the private 9618 grading release from local, fixed-edition QP and MS PDFs."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import sys
import unicodedata

import pymupdf

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bank_grading import MAX_IMAGE_BYTES, MANIFEST_SHA256
from question_bank import Catalog
from scripts.build_question_bank import paper_index, local_file
from scripts.publish_full_bank import check, inspect_bank

# A page without the repeated table heading still starts a scored criterion.
HEADERLESS = {
    ("9618_s23_ms_42.pdf", 23): "3(a)(i)",
    ("9618_s24_ms_41.pdf", 18): "2(b)",
    ("9618_s24_ms_43.pdf", 18): "2(b)",
}
PART_LABEL = re.compile(r"(\d{1,2})(?:\([a-z]+\))*")
SYMBOLS = str.maketrans({
    "\uf0ac": "←", "\uf0df": "←", "\uf020": " ", "\uf0f0": "→", "\uf0fc": "✓",
    "\uf0b4": "×", "\uf050": "✓", "\uf03e": ">", "\uf0a5": "∞", "\uf02d": "−",
    "\uf03c": "<", "\uf0b1": "±", "\uf09f": "•", "\uf0a1": "○", "\uf0b7": "•",
})
LABEL_REPAIRS = {("9618_s22_ms_13.pdf", 7, "5(b(iii)"): "5(b)(iii)",
                 ("9618_w23_ms_42.pdf", 29, "3(b(iii)"): "3(b)(iii)"}


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def serial(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf8")


def page_words(page):
    # PDF text positions use the unrotated coordinate system. Work entirely in the
    # displayed coordinates so portrait, landscape and rotated schemes align.
    matrix = page.rotation_matrix
    for word in page.get_text("words"):
        box = pymupdf.Rect(*word[:4]) * matrix
        yield (*box, word[4])


def qp_markers(pages, name):
    starts, points = {}, []
    for p, words in pages.items():
        if p == 0:
            continue
        for x, y, _, _, text in words:
            if not 45 < y < 806:
                continue
            if ((48 < x < 53 or (name.startswith("9618_s21_") and 71 < x < 74)) and
                    text == str(len(starts) + 1)):
                starts[len(starts) + 1] = (p, y)
            match = re.fullmatch(r"\.*\[(\d{1,2})\]", text)
            if match and (x > 523 or text.startswith("....")):
                points.append((p, y, int(match[1])))
    return starts, points


def ms_markers(doc, pages, name):
    labels, columns = [], {}
    for p, words in pages.items():
        headers = {}
        for word in words:
            if 42 < word[1] < 120 and word[4] in ("Question", "Answer", "Marks"):
                headers.setdefault(word[4], word)
        first = HEADERLESS.get((name, p + 1))
        if first:
            check(any(x < 100 and 47 < y < 65 and t == first for x, y, _, _, t in words),
                  "Unrecognized headerless page: " + name)
            center, x0, x1, _ = columns[p - 1]
            columns[p] = (center, x0, x1, 50)
        elif len(headers) == 3:
            q, marks = headers["Question"], headers["Marks"]
            center = (q[0] + q[2]) / 2
            columns[p] = (center, marks[0], marks[2], q[1] + 15)
        else:
            continue
        for x, y, u, _, text in words:
            if not columns[p][3] - 5 < y < doc[p].rect.height - 45 or abs((x + u) / 2 - center) >= 10:
                continue
            fixed = LABEL_REPAIRS.get((name, p + 1, text), text)
            tag = PART_LABEL.fullmatch(fixed)
            if tag:
                labels.append((p, y, int(tag[1]), fixed))
    labels.sort()
    starts = {}
    for p, y, n, label in labels:
        if n == len(starts) + 1:
            starts[n] = (p, y)
        check(n == len(starts), "Non-contiguous MS section: " + name)
    return starts, labels, columns


def part_map(n, labels, ms_pages, columns, points, qid):
    # MS labels repeat across pages for the same criterion. Bind each unique
    # label to one QP mark slot, checking any aligned numeric MS cells.
    values = {}
    for p, y, num, tag in labels:
        if num != n:
            continue
        if tag in values:
            check(tag == next(reversed(values)), "Duplicate criterion: " + qid)
            continue
        _, x0, x1, _ = columns[p]
        hit = next((int(t) for x, yy, _, _, t in ms_pages[p]
                    if x0 - 1 < x < x1 + 8 and 0 <= yy - y + 5 < 20 and t.isdigit() and len(t) <= 2), None)
        values[tag] = hit
    check(len(values) == len(points), "QP/MS criterion count mismatch: " + qid)
    parts, secondary = {}, []
    for (tag, value), (_, _, marks) in zip(values.items(), points):
        check(value in (None, marks), "QP/MS criterion score mismatch: " + qid + " " + tag)
        if value is None:
            check((qid, tag, marks) == ("9618_s25_12_q7", "7(b)(ii)", 1),
                  "Blank marks column requires review: " + qid)
            secondary.append(tag)
        key = tag[len(str(n)):]
        if key:
            parts[key] = marks
    check(not parts or len(parts) == len(values), "Partial criterion labels: " + qid)
    check(all(not b.startswith(a) for a in parts for b in parts if a != b), "Overlapping labels: " + qid)
    return parts, secondary


def qp_bands(doc, start, points, end):
    first, top = start
    last, bottom, _ = max(points)
    for p in range(first, last + 1):
        height = doc[p].rect.height
        y0 = max(45, top - 5) if p == first else 53
        y1 = min(bottom + 20, height - 25) if p == last else min(795, height - 42)
        if p == end[0]:
            y1 = min(y1, end[1] - 7)
        if y1 > y0:
            yield p, pymupdf.Rect(34, y0, 560, y1)


def ms_bands(doc, start, end, columns):
    # Finish above the next question's first row. Include continuation and
    # example pages even when their question cell is blank.
    for p in range(start[0], min(len(doc), end[0] + 1)):
        height, width = doc[p].rect.height, doc[p].rect.width
        left, _, _, body_top = columns.get(p, (42, 0, 0, 50))
        top = start[1] - 5 if p == start[0] else body_top
        bottom = min(end[1] - 7 if p == end[0] else height, height - 49)
        if bottom - top > 7:
            yield p, pymupdf.Rect(max(10, left - 34), top, width - 14, bottom)


def clean_token(text):
    if any(ord(c) < 32 or 127 <= ord(c) < 160 for c in text):
        return ""
    # Printer barcodes in some papers decode into a string of extended Latin glyphs.
    if len(text) >= 8 and sum(128 <= ord(c) < 512 for c in text) >= len(text) * .75:
        return ""
    text = text.translate(SYMBOLS).replace("\u00ad", "")
    text = re.sub(r"(?:\.{5,}|…{3,})", "___", text)
    return unicodedata.normalize("NFC", text).strip()


def layout(words, band, role, name, p):
    rows = []
    for x, y, u, v, token in sorted(words, key=lambda w: ((w[1]+w[3])/2, w[0])):
        mid = (y + v) / 2
        if not (band.x0 - 0.5 <= x < band.x1 and band.y0 <= mid <= band.y1):
            continue
        token = clean_token(LABEL_REPAIRS.get((name, p + 1, token), token))
        if not token:
            continue
        if rows and mid - rows[-1][0] <= 3.6:
            row = rows[-1][1]
        else:
            row = []
            rows.append((mid, row))
        row.append((x, u, token))
    lines = []
    for _, row in rows:
        row.sort()
        text = ""
        last = None
        for x, u, token in row:
            if last is not None:
                text += " | " if x - last >= 15 else " "
            text += token
            last = u
        if (("Question" in text and "Answer" in text and "Marks" in text)
                or "UCLES" in text or "Turn over" in text or "© Cambridge" in text or
                "BLANK PAGE" in text or "DO NOT WRITE" in text or
                re.fullmatch(r"[_ |.]*", text)):
            continue
        lines.append(text)
    return "\n".join(lines)


def shapes(page):
    # The printed answer grids and circuit symbols are often vector paths.
    # Keep the position of every possible diagram, excluding white backgrounds.
    matrix = page.rotation_matrix
    result = []
    for meta in page.get_image_info():
        rect = pymupdf.Rect(meta["bbox"]) * matrix
        if rect.width >= 8 and rect.height >= 5:
            result.append(("image", rect))
    for shape in page.get_cdrawings():
        box = pymupdf.Rect(shape["rect"]) * matrix
        fill = shape.get("fill")
        if shape["type"] == "f" and (shape.get("fill_opacity", 1) < 0.15 or
                                     (fill and min(fill) > 0.8)):
            continue
        w, h = box.width, box.height
        if w < 2 and h >= 6:
            result.append(("vertical", box))
        elif h < 2 and w >= 12:
            result.append(("horizontal", box))
        elif min(w, h) >= 3:
            result.append(("symbol", box))
    return result


def diagram_region(shapes, band, role, columns):
    left, right = (69, 543) if role == "qp" else (columns[0] + 42, columns[1] - 9)
    boxes = []
    for kind, rect in shapes:
        if rect.y1 <= band.y0 or rect.y0 >= band.y1:
            continue
        if role == "qp" and (rect.y1 < 64 or rect.y0 > 790):
            continue
        # An embedded bitmap can start to the left of the text-column gutter.
        # Keep its entire visible extent, including wide cells and continuation rows.
        if kind == "image" and rect.x1 > band.x0 and rect.x0 < band.x1:
            boxes.append((kind, rect))
            continue
        if rect.y0 < band.y0 - 1 or rect.y1 > band.y1 + 1:
            continue
        if rect.x0 < left - 3 or rect.x1 > right + 3:
            continue
        boxes.append((kind, rect))
    counts = Counter(kind for kind, _ in boxes)
    if not (counts["image"] or counts["symbol"] or
            (counts["vertical"] >= 1 and counts["horizontal"] >= 2)):
        return None
    # Outer cell edges must not stretch a small figure across unrelated rows.
    detail = [r for kind, r in boxes if kind != "vertical"]
    top = min(rect.y0 for rect in detail)
    bottom = max(rect.y1 for rect in detail)
    if bottom - top < 6:
        return None
    # Horizontal context includes labels on both sides. Never cross a question boundary.
    return pymupdf.Rect(band.x0, max(top - 24, band.y0), band.x1, min(bottom + 24, band.y1))


def render_diagram(page, clip):
    for dpi in (108, 96, 80):
        png = page.get_pixmap(clip=clip, dpi=dpi, alpha=False).tobytes("png")
        if len(png) <= MAX_IMAGE_BYTES:
            return png
    raise ValueError("Diagram larger than release threshold")


def merge_question(row, q, m, qs, ms, qp, scheme, graphics):
    n = row["provenance"]["question_number"]
    qid = row["id"]
    qt, all_points = qp
    mt, labels, columns = scheme
    qe = qt.get(n + 1, (999, 0))
    me = mt.get(n + 1, (999, 0))
    points = sorted(w for w in all_points if qt[n] <= (w[0], w[1] + 4) < qe)
    check(sum(s for _, _, s in points) == row["max_marks"], "QP total mismatch: " + qid)
    parts, fallback = part_map(n, labels, ms, columns, points, qid)
    ordered = [t for t in dict.fromkeys(t for _, _, num, t in labels if n == num)]
    expected = [f"{tag}={v}" for tag, (_, _, v) in zip(ordered, points)]
    record = {"question_id": qid, "max_marks": row["max_marks"], "parts": parts,
              "printed_marks": [v for _, _, v in points], "blank_ms_cells": fallback,
              "images": [], "sources": {}}
    images, unique = [], set()
    for role, doc, words, bands in (
        ("qp", q, qs, qp_bands(q, qt[n], points, qe)),
        ("ms", m, ms, ms_bands(m, mt[n], me, columns)),
    ):
        source = row["provenance"][role]
        record["sources"][role] = {"sha256": source["sha256"], "pages": []}
        texts = []
        previous = None
        for p, band in bands:
            page = doc[p]
            text = layout(words[p], band, role, source["file"], p)
            if role == "ms":
                check(p in columns or not text, "Unmapped MS page: " + qid)
                check(not any(num != n and p == pp and band.y0 <= y <= band.y1
                              for pp, y, num, _ in labels), "Mixed MS sections: " + qid)
            cache = graphics[role]
            if p not in cache:
                cache[p] = shapes(page)
            clip = diagram_region(cache[p], band, role, columns.get(p, (40, 500, 0, 0)))
            if clip:
                png = render_diagram(page, clip)
                sha = digest(png)
                if sha not in unique:
                    images.append(png)
                    unique.add(sha)
                    record["images"].append({"role": role, "page": p+1, "sha256": sha,
                                             "clip": [round(x, 2) for x in clip]})
                    text += f"\n[Image {len(images)}: {'question' if role == 'qp' else 'mark scheme'}, p.{p+1}]"
            if not text:
                continue
            record["sources"][role]["pages"].append(p+1)
            if previous is not None:
                check(p > previous, "Page order failure: " + qid)
            previous = p
            texts.append(text)
        body = "\n".join(texts).strip()
        check(re.match(r"^" + str(n) + r"(?!\d)", body), "Missing question anchor: " + qid)
        if role == "ms":
            check(all(tag in body for tag in ordered), "MS criterion omitted: " + qid)
            if fallback:
                check(re.search(r"7\(b\)\(ii\)\s*[|]?\s*1 mark for:", body), "Missing MS confirmation: " + qid)
            record["rubric"] = body + "\nVerified marks: " + ", ".join(expected)
        else:
            record["prompt"] = body
    check(len(images) <= 16 and sum(map(len, images)) <= 12 * 1024**2, "Too many diagrams: " + qid)
    return record, images


def compile_bank(bank, papers, output, *, build=False):
    items, releases, report = inspect_bank(bank, 970)
    groups, sources = defaultdict(dict), {}
    for row in items:
        p = row["provenance"]
        groups[p["qp"]["file"]][p["question_number"]] = row
        for role in ("qp", "ms"):
            ref = p[role]
            sources[ref["file"]] = ref["sha256"]
    index = paper_index(papers)
    check(set(index) == set(sources), "Unexpected source PDF list")
    for name, path in index.items():
        check(digest(local_file(path).read_bytes()) == sources[name], "PDF edition mismatch: " + name)
    manifest = {"schema": 1, "release": report["manifest_sha256"], "entries": {}}
    counts = Counter()
    maxima = Counter()
    expected_names = set()

    def put(name, blob):
        check(name not in expected_names, "Duplicate evidence path")
        expected_names.add(name)
        path = output / name
        if build:
            with path.open("xb") as file:
                file.write(blob)
        check(path.read_bytes() == blob, "Grading evidence differs: " + name)

    for qname, rows in sorted(groups.items()):
        mname = qname.replace("_qp_", "_ms_")
        with pymupdf.open(index[qname]) as q, pymupdf.open(index[mname]) as m:
            qs = {p.number: list(page_words(p)) for p in q}
            ms = {p.number: list(page_words(p)) for p in m}
            qp = qp_markers(qs, qname)
            scheme = ms_markers(m, ms, mname)
            check(qp[0].keys() == rows.keys() == scheme[0].keys(), "Question sequence mismatch: " + qname)
            graphics = {"qp": {}, "ms": {}}
            counts["rotated_ms_pages"] += sum(p.rotation != 0 for p in m)
            for n, row in rows.items():
                qid = row["id"]
                data, images = merge_question(row, q, m, qs, ms, qp, scheme, graphics)
                encoded = serial(data)
                check(len(encoded) <= 100_000, "Excessive grading context: " + qid)
                put(qid + ".json", encoded)
                for i, png in enumerate(images, 1):
                    put(f"{qid}-{i}.png", png)
                manifest["entries"][qid] = {
                    "fingerprint": releases[qid]["question_fingerprint"], "sha256": digest(encoded)}
                counts["questions"] += 1
                counts["with_images" if images else "text_only"] += 1
                counts["named_parts"] += len(data["parts"])
                counts["split_questions"] += int(bool(data["parts"]))
                counts["printed_allocations"] += len(data["printed_marks"])
                counts["blank_ms_cells"] += len(data["blank_ms_cells"])
                counts["images"] += len(images)
                counts["cross_page_ms"] += int(len(data["sources"]["ms"]["pages"]) > 1)
                for key, value in (
                        ("images", len(images)), ("image_bytes", max(map(len, images), default=0)),
                        ("combined_images_bytes", sum(map(len, images))),
                        ("text_bytes", len((data["prompt"] + data["rubric"]).encode()))):
                    maxima[key] = max(maxima[key], value)
    check(manifest["entries"].keys() == releases.keys(), "Missing grading record")
    data = serial(manifest)
    sha = digest(data)
    put("manifest.json", data)
    check({p.name for p in output.iterdir()} == expected_names, "Unexpected files in grading release")
    return {"sha256": sha, "source_hashes": len(sources), "counts": dict(counts), "max_per_question": dict(maxima)}


def main():
    import tempfile
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--papers", type=Path, required=True)
    parser.add_argument("--build", action="store_true", help="Create a new private release. Default verifies only.")
    args = parser.parse_args()
    bank = Catalog(args.catalog)
    root = bank.path.with_suffix(".grading")
    if args.build:
        check(not root.exists(), "Refusing to replace an existing grading directory")
        with tempfile.TemporaryDirectory(dir=root.parent, prefix=".grading-") as tmp:
            staging = Path(tmp) / root.name
            staging.mkdir(mode=0o700)
            report = compile_bank(bank, args.papers, staging, build=True)
            check(report["sha256"] == MANIFEST_SHA256, "Different grading manifest")
            staging.rename(root)
    else:
        report = compile_bank(bank, args.papers, root)
        check(report["sha256"] == MANIFEST_SHA256, "Different grading manifest")
    print(json.dumps(report, sort_keys=True))


if __name__ == "__main__":
    main()
