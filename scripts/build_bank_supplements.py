"""Extract the two omitted 9618 continuations from hash-checked question papers only."""
import argparse
import hashlib
from pathlib import Path
import re
import sys

import pymupdf

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from question_bank import PAGE_SUPPLEMENTS

SPECS = {
    "9618_s23_33_q12": ("9618_s23_qp_33.pdf", "cb20a0ec44f657662d6452826ebfa1719731a5e1893911aa9e80940946af79da",
                        ((11, 595, 739), (12, 50, 678)), (2, 5)),
    "9618_s25_12_q7": ("9618_s25_qp_12.pdf", "607722293452744ee7107b7365cac73664d51e0eb0f7487587d038e22467826e",
                       ((14, 60, 794), (15, 60, 726), (16, 60, 692)), (3, 1, 2, 1, 1)),
}


def render(source, digest, sections, marks):
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Unexpected question-paper edition")
    with pymupdf.open(stream=data, filetype="pdf") as paper, pymupdf.open() as joined:
        gap = 18
        height = sum(bottom - top for _, top, bottom in sections) + gap * (len(sections) - 1)
        output = joined.new_page(width=521, height=height)
        y, scores = 0, []
        for number, top, bottom in sections:
            crop = pymupdf.Rect(38, top, 559, bottom)
            words = paper[number - 1].get_text("words", clip=crop)
            scores.extend(int(w[4][1:-1]) for w in words
                          if w[0] > 510 and re.fullmatch(r"\[\d+\]", w[4]))
            target = pymupdf.Rect(0, y, crop.width, y + crop.height)
            output.show_pdf_page(target, paper, number - 1, clip=crop)
            y += crop.height + gap
        if tuple(scores) != marks:
            raise ValueError("Subpart marks do not match the approved QP clips")
        return output.get_pixmap(dpi=180, alpha=False).tobytes("png")

def build(catalog, papers):
    target = catalog.resolve(strict=True).with_suffix(".pages")
    prepared = {}
    for qid, (name, digest, clips, scores) in SPECS.items():
        files = list(papers.glob("20" + name[6:8] + "/*/" + name))
        if len(files) != 1:
            raise ValueError("Expected exactly one canonical QP: " + name)
        png = render(files[0], digest, clips, scores)
        if hashlib.sha256(png).hexdigest() != PAGE_SUPPLEMENTS[qid][1]:
            raise ValueError("Unexpected rendering. Check the pinned PyMuPDF version.")
        path = target / (qid + ".png")
        if path.exists():
            if path.read_bytes() != png:
                raise ValueError("Refusing to overwrite a different page supplement: " + qid)
        else:
            prepared[path] = png
    target.mkdir(exist_ok=True)
    for path, png in prepared.items():
        with path.open("xb") as file:
            file.write(png)
    print(f"Verified {len(SPECS)} question page supplements, created {len(prepared)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--papers", type=Path, required=True)
    args = parser.parse_args()
    build(args.catalog, args.papers)
