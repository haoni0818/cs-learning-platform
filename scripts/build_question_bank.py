"""Build a source-traceable snapshot of a local 9618 workbench. Reads static JSON and PDFs."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sqlite3
import tempfile
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

BANK_ID = 9618001
BASE = Path(__file__).resolve().parents[1]
QUESTION_ID = re.compile(r"9618_([sw])(\d{2})_([1-4][1-3])_q([1-9]\d?)")
RESOURCE_KINDS = {
    "syllabus": "9618最新大纲", "textbooks": "教材教辅", "revision_notes": "笔记（知识点总结）",
    "presentations": "课程PPT", "glossaries": "重点词汇", "topic_questions": "章节分类题目",
}
RESOURCE_EXTENSIONS = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xlsx", ".xls"}


def checked(condition, message):
    if not condition:
        raise ValueError(message)


def local_file(path):
    # Skip cloud-only placeholders before opening the file. A hydrated OneDrive file may
    # itself be a reparse point, so the offline/recall bits are the relevant flags.
    stat = path.stat()
    if getattr(stat, "st_file_attributes", 0) & (0x1000 | 0x40000 | 0x400000):
        raise ValueError(f"Local hydration required for {path.name}")
    return path


def strict_json(data):
    def unique(pairs):
        obj = {}
        for key, value in pairs:
            if key in obj:
                raise ValueError("Duplicate key in source data")
            obj[key] = value
        return obj
    return json.loads(data, object_pairs_hook=unique)


def read_data(path, variable=None):
    text = local_file(path).read_text(encoding="utf-8-sig")
    if variable:
        match = re.fullmatch(r"\s*(?:(?:/\*.*?\*/|//[^\n]*)\s*)*window\." +
                             re.escape(variable) + r"\s*=\s*(.+?)\s*;?\s*", text, re.DOTALL)
        checked(match, "Expected static JSON assignment in " + path.name)
        text = match[1]
    return strict_json(text)


def compact(text):
    text = unicodedata.normalize("NFKC", text).casefold()
    text = text.replace("•", "").replace("\uf0b7", "").replace("\xad", "")
    return "".join(text.split())


def clean_text(text, prompt=False):
    if prompt:
        text = re.sub(r"\.{4,}|…{2,}", " ", text)
    text = text.replace("\uf0b7", "•")
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())


def trim_ms(text):
    return re.sub(r"\s*Question\s+Answer\s+Marks(?:\s+Guidance)?\s*$", "", text.strip())


def fingerprint(prompt, rubric, marks):
    canonical = json.dumps([prompt.strip(), rubric.strip(), marks], ensure_ascii=False,
                           separators=(",", ":")).encode("utf8")
    return hashlib.sha256(canonical).hexdigest()


def classify(record, text):
    tasks = []
    if record["paper_number"] == 4:
        tasks.append("practical_programming")
    body = text.lower()
    for phrase, code in (("trace table", "trace_table"), ("truth table", "truth_table"),
                         ("flowchart", "flowchart"), ("pseudocode", "pseudocode"),
                         ("state-transition diagram", "state_transition")):
        if phrase in body:
            tasks.append(code)
    # Some source years have empty command_words. Recover only imperative verbs
    # at line/subpart starts to avoid treating an incidental topic as a task.
    line_commands = re.findall(
        r"(?im)^\s*(?:\d{1,2}\s+)?(?:\([a-z]+\)\s*)*"
        r"(draw|tick|calculate|convert|compare|explain|describe|complete|write|define|"
        r"identify|state|name|give|justify|outline|evaluate|show)\b", text
    )
    commands = {verb.casefold() for verb in [*record.get("command_words", []), *line_commands]}
    for verb, code in (("Draw", "diagram"), ("Tick", "selection"), ("Calculate", "calculation"),
                       ("Convert", "conversion"), ("Compare", "comparison"), ("Explain", "explanation"),
                       ("Describe", "description"), ("Complete", "completion"), ("Write", "written_response"),
                       ("Justify", "justification"), ("Outline", "outline"), ("Evaluate", "evaluation"),
                       ("Show", "worked_response"),
                       ("Define", "definition"), ("Identify", "identification"), ("State", "short_answer"),
                       ("Name", "short_answer"), ("Give", "short_answer")):
        if verb.casefold() in commands and code not in tasks:
            tasks.append(code)
    return tasks or ["structured_response"]


def inspect_pdf(path, session, year, variant, kind):
    import pymupdf  # build-time only
    data = local_file(path).read_bytes()
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        pages = [page.get_text() for page in doc]
    header = " ".join(pages[0].split())
    date = ("May/June" if session == "s" else "October/November") + f" 20{year}"
    checked(re.search(r"9618\s*/\s*" + variant + r"\b", header) and date.lower() in header.lower()
            and ("mark scheme" in header.lower()) == (kind == "ms"), "PDF cover mismatch: " + path.name)
    marks = re.search(r"Maximum Mark\s*:\s*(\d+)", header, re.I) if kind == "ms" else None
    if kind == "ms":
        checked(marks, "Missing maximum marks on cover: " + path.name)
    reference = {"file": path.name, "sha256": hashlib.sha256(data).hexdigest(), "pages": len(pages)}
    return reference, [compact(p) for p in pages], int(marks[1]) if marks else None


def scores_match(prompt, rubric, marks, number):
    if not re.match(rf"^{number}\b", prompt.strip()):
        return False
    scores = [int(x) for x in re.findall(r"\[(\d+)\]", prompt)]
    if sum(scores) != marks:
        return False
    lines = rubric.strip().splitlines()
    if not lines or not re.fullmatch(rf"{number}(?:\([a-z]+\))*", lines[0].strip()):
        return False
    # A bare integer after the first row may be a mark, even when it equals the
    # question number. Only labelled subparts can begin a new row there.
    parts = re.split(rf"(?m)^\s*{number}(?:\([a-z]+\))+\s*$", "\n".join(lines[1:]))
    printed = [re.findall(r"(?m)^\s*(\d+)\s*$", section) for section in parts]
    return all(printed) and [int(x[-1]) for x in printed] == scores


def practice_pages(prompt, rubric, marks, number, review_hashes, qp_pages, ms_pages):
    if fingerprint(prompt, rubric, marks) not in review_hashes or not scores_match(prompt, rubric, marks, number):
        return None
    result = []
    for excerpt, pages in ((prompt, qp_pages), (rubric, ms_pages)):
        needle = compact(excerpt)
        hits = [i for i, page in enumerate(pages, 1) if needle in page]
        if len(hits) != 1:
            return None
        result.append(hits[0])
    return result


def question_image(data, record):
    from PIL import Image
    qid = record["id"]
    expected = f"data/9618/questions/{qid}_qp_01.png"
    # Only the source workbench's canonical question crop can enter this table.
    # Never follow arbitrary manifest paths or load an answer image from here.
    if record.get("diagram_figures") != [expected]:
        return None
    path = data / "9618" / "questions" / f"{qid}_qp_01.png"
    if not path.is_file():
        return None
    local_file(path)
    checked(path.stat().st_size <= 8 * 1024 * 1024, "Oversize question PNG: " + qid)
    blob = path.read_bytes()
    with Image.open(io.BytesIO(blob)) as image:
        checked(image.format == "PNG" and image.width * image.height <= 80000000,
                "Invalid question PNG: " + qid)
        image.verify()
    return blob


def reviewed_image_prompt(spec, image, sources, pdf_path, rubric, marks, number, ms_pages):
    """Bind the visually inspected image and MS to their exact approved editions."""
    import pymupdf
    if (not image or hashlib.sha256(image).hexdigest() != spec["png_sha256"]
            or sources["qp"]["sha256"] != spec["qp_sha256"]
            or sources["ms"]["sha256"] != spec["ms_sha256"]
            or hashlib.sha256(rubric.encode("utf8")).hexdigest() != spec["rubric_sha256"]):
        return None
    ms_page = spec["ms_page"]
    if [i for i, page in enumerate(ms_pages, 1) if compact(rubric) in page] != [ms_page]:
        return None
    contents = local_file(pdf_path).read_bytes()
    if hashlib.sha256(contents).hexdigest() != spec["qp_sha256"]:
        return None
    with pymupdf.open(stream=contents, filetype="pdf") as doc:
        text = doc[spec["qp_page"] - 1].get_text(clip=pymupdf.Rect(*spec["qp_clip"])).strip()
    if not scores_match(text, rubric, marks, number):
        return None
    return text


def material_counts(root):
    if root is None:
        return {}
    counts = {}
    for category, folder in RESOURCE_KINDS.items():
        directory = root / folder
        if directory.is_dir():
            counts[category] = sum(1 for f in directory.rglob("*")
                                   if f.suffix.lower() in RESOURCE_EXTENSIONS and f.is_file())
    return counts


def paper_index(root):
    papers = {}
    for path in root.glob("20[0-9][0-9]/*/*.pdf"):
        key = path.name.lower()
        if not re.fullmatch(r"9618_[sw]\d{2}_(?:ms|qp)_[1-4][1-3]\.pdf", key):
            continue
        checked(key not in papers, "Ambiguous paper in canonical year folders: " + key)
        papers[key] = path
    return papers


def build(db, data, papers, materials=None, manifest=None):
    records = read_data(data / "questions_9618.js", "__CS9618_QUESTIONS__")
    texts = read_data(data / "9618/text_index.json")
    score_index = read_data(data / "9618/marks_index.json")
    known_tags = read_data(data / "9618_task_tags.js", "__CS9618_TASK_TAGS__")
    reviews = read_data(manifest or BASE / "bank_data/text_review_v1.json")
    image_reviews = read_data(BASE / "bank_data/image_review_v1.json")
    review_hashes = set(reviews["text_fingerprints"])
    checked(reviews["schema"] == 1 and all(re.fullmatch(r"[a-f0-9]{64}", k) for k in review_hashes),
            "Invalid text review manifest")
    index = paper_index(papers)
    ids = {row["id"] for row in records}
    checked(records and len(ids) == len(records) and ids == set(texts) == set(score_index["marks"])
            and set(known_tags) <= ids, "Duplicate or orphaned question references")
    groups = defaultdict(list)
    for row in records:
        m = QUESTION_ID.fullmatch(row["id"])
        checked(m, "Invalid Cambridge 9618 question identifier")
        season, year, variant, number = m.groups()
        label = "M/J" if season == "s" else "O/N"
        checked(row["year"] == "20" + year and row["variant"] == variant
                and row["paper_number"] == int(variant[0]) and row["question_number"] == int(number)
                and row["season"] == label and row["paper"] == f"9618/{variant}/{label}/20{year}",
                "Paper metadata mismatch for " + row["id"])
        groups[season, year, variant].append(row)

    db.executescript("""
        CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE question_images(question_id TEXT PRIMARY KEY, png BLOB NOT NULL,
                                     published INTEGER NOT NULL);
        CREATE TABLE questions(
          id TEXT PRIMARY KEY, paper INTEGER NOT NULL, topic TEXT NOT NULL, task_type TEXT NOT NULL,
          task_types TEXT NOT NULL, max_marks INTEGER NOT NULL, prompt TEXT NOT NULL, rubric TEXT NOT NULL,
          practice_ready INTEGER NOT NULL, provenance TEXT NOT NULL, topic_review_state TEXT NOT NULL,
          source_tasks TEXT NOT NULL);
        CREATE INDEX questions_paper ON questions(paper,id);
        CREATE INDEX questions_practice ON questions(practice_ready,id);
    """)
    summary = {"schema": 1, "questions": len(records), "paired_papers": len(groups),
               "verified_source_files": 2 * len(groups), "practice_items": 0,
               "question_previews": 0, "image_practice_items": 0}
    years, classes, paper_counts = set(), Counter(), Counter()
    ready_hashes = set()
    for (session, year, variant), group in sorted(groups.items()):
        sources, contents = {}, {}
        for kind in ("qp", "ms"):
            name = f"9618_{session}{year}_{kind}_{variant}.pdf"
            checked(name in index, "Missing canonical paper: " + name)
            sources[kind], contents[kind], total = inspect_pdf(index[name], session, year, variant, kind)
        checked(sum(q["marks"] for q in group) == total, "Paper marks do not match scheme cover: " + name)
        years.add(int("20" + year))
        for row in sorted(group, key=lambda q: q["id"]):
            qid, marks = row["id"], row["marks"]
            checked(type(marks) is int and 0 < marks <= total and row["total_points"] == marks
                    and score_index["marks"][qid] == marks, "Invalid question marks: " + qid)
            checked(row["task_types"] == known_tags.get(qid, []), "Task classification conflict: " + qid)
            question = texts[qid]["question"].strip()
            rubric = trim_ms(texts[qid]["markscheme"])
            checked(question and rubric and row["primary_topic"].strip(), "Missing paired text/topic: " + qid)
            tasks = classify(row, question)
            classes.update([tasks[0]])
            paper_counts.update([str(row["paper_number"])])
            pages = practice_pages(question, rubric, marks, row["question_number"], review_hashes,
                                   contents["qp"], contents["ms"])
            provenance = {"paper": row["paper"], "question_number": row["question_number"], **sources}
            image = question_image(data, row)
            image_ready = False
            if image:
                if qid in image_reviews:
                    spec = image_reviews[qid]
                    clipped = reviewed_image_prompt(spec, image, sources, index[sources["qp"]["file"]],
                                                    rubric, marks, row["question_number"], contents["ms"])
                    if clipped:
                        question = clipped
                        pages = [spec["qp_page"], spec["ms_page"]]
                        image_ready = True
                        provenance["question_image"] = True
                        summary["image_practice_items"] += 1
                db.execute("INSERT INTO question_images VALUES(?,?,?)", (qid, image, int(image_ready)))
                summary["question_previews"] += 1
            if pages:
                provenance.update(qp_page=pages[0], ms_page=pages[1])
                summary["practice_items"] += 1
                ready_hashes.add(fingerprint(question, rubric, marks))
            db.execute("INSERT INTO questions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                       (qid, row["paper_number"], row["primary_topic"], tasks[0], json.dumps(tasks), marks,
                        clean_text(question, prompt=True) if pages else question,
                        clean_text(rubric) if pages else rubric, int(bool(pages)), json.dumps(provenance),
                        row["tag_status"], json.dumps(row["task_types"])))
    summary.update(unique_practice_texts=len(ready_hashes), years=sorted(years),
                   by_paper=dict(paper_counts), by_primary_task=dict(classes),
                   teaching_material_files=material_counts(materials))
    db.execute("INSERT INTO metadata VALUES('summary',?)", (json.dumps(summary, sort_keys=True),))
    db.execute(f"PRAGMA application_id={BANK_ID}")
    return summary


def create_snapshot(output, data, papers, materials=None, manifest=None):
    output = output.resolve()
    checked(output.suffix == ".sqlite3" and not any(output.is_relative_to(p.resolve())
            for p in (data, papers, materials) if p is not None), "Choose a separate .sqlite3 output")
    if output.exists():
        prior = sqlite3.connect(output.as_uri() + "?mode=ro", uri=True)
        try:
            checked(prior.execute("PRAGMA application_id").fetchone()[0] == BANK_ID,
                    "Refusing to replace an unrelated SQLite database")
        finally:
            prior.close()
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".bank-", suffix=".sqlite3", dir=output.parent)
    os.close(fd)
    try:
        db = sqlite3.connect(tmp)
        try:
            summary = build(db, data, papers, materials, manifest)
            db.commit()
            checked(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "SQLite integrity error")
        finally:
            db.close()
        os.replace(tmp, output)
        return summary
    finally:
        Path(tmp).unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbench-data", type=Path, required=True)
    parser.add_argument("--papers", type=Path, required=True)
    parser.add_argument("--materials", type=Path)
    parser.add_argument("--text-review-manifest", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(create_snapshot(args.output, args.workbench_data, args.papers, args.materials,
                                     args.text_review_manifest), indent=2, sort_keys=True))
