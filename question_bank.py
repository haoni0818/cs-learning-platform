"""Read the offline-built, immutable Cambridge 9618 bank. No network or student data."""
from __future__ import annotations

import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path


# The original SQLite preview for each of these two IDs omits part (b).
# Only a source crop and a local replacement with the exact reviewed digests are paired.
PAGE_SUPPLEMENTS = {
    "9618_s23_33_q12": ("8267f7ade5205aae106f5963f8a4d442eaaee2005e909a0e6ccc1b009ddc6348",
                        "73978e899803b0fb732efde7a5e429f9cc54d6739f3e3bf86d3d2bc1b8d0c04b"),
    "9618_s25_12_q7": ("e17e79faab4b887afe785d9176b9e9e5f0f20312474db8343afb24aa4e485279",
                       "0faaeca79254bb4cd3619d44ac81bd4237e1d078680aba2fbf5911ca6bf598aa"),
}

# November 2022, Paper 4. The indexed Q2/Q3 totals sum to the right paper
# total but move three marks between questions. Match the exact QP/MS editions.
CORRECTED_EDITIONS = {
    "41": ("9d89d836ed79f2a1714c3c035a8d3a8059b881c79bf2e4eb0dd7437623850746",
           "e6744b0f8fddc70675759a88541928d22ea90464c813c7b035164da3889da147"),
    "43": ("d203f2335ff47abf35b564c64ac166189e9d51aceb646fe54bbb39199cf2348e",
           "842907be72a3721bcbb3cb2ee0c1f07b1ac11129bb80ff98e41f3da54e885ff6"),
}
MARK_FIXES = {
    "9618_w22_41_q2": (28, 31, "5ded3b39b14211ae744c8e57f58b92c0f8026e8ebf3baaeb3cc8b685a25acf5b"),
    "9618_w22_41_q3": (24, 21, "42c99e2d9a835931e169d921286719db40f64ea810d963dfebce740dedc0ce28"),
    "9618_w22_43_q2": (28, 31, "39300634cf27fcd942696e2c1fb3c0c1276b386a8a56ec8b226e8b4b11ba4100"),
    "9618_w22_43_q3": (24, 21, "9662bb2959a71874f7edcd24c0242969759f967b440bfa667d3c837c30d5da17"),
}


def question_total(row):
    qid, total = row["id"], row["max_marks"]
    if qid in MARK_FIXES and total == MARK_FIXES[qid][0] and not row["practice_ready"]:
        # Corrupt provenance simply means no correction can be proven.
        try:
            p = json.loads(row["provenance"])
            if (p["qp"]["sha256"], p["ms"]["sha256"]) == CORRECTED_EDITIONS[qid.split("_")[2]]:
                return MARK_FIXES[qid][1]
        except (ValueError, TypeError, KeyError, IndexError, RecursionError):
            pass
    return total


def publication_fingerprint(item):
    """Match production_store.import_questions without requiring PostgreSQL on build hosts."""
    body = {k: item[k] for k in (
        "id", "topic", "prompt", "rubric", "max_marks", "task_type", "paper", "provenance")}
    body["accepted"] = item.get("accepted_exact", [])
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class Catalog:
    """A new read-only connection per operation allows atomic snapshot replacement."""

    def __init__(self, path):
        self.path = Path(path).resolve(strict=True)

    def _connect(self):
        connection = sqlite3.connect(self.path.as_uri() + "?mode=ro", uri=True)
        connection.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 8 * 1024 * 1024)
        connection.row_factory = sqlite3.Row
        return connection

    @staticmethod
    def _summary_row(row):
        # One corrupt task_types cell must not kill the whole list page.
        try:
            task_types = json.loads(row["task_types"])
        except (ValueError, TypeError, RecursionError):
            task_types = []
        if not isinstance(task_types, list):
            task_types = []
        return {
            "id": row["id"], "topic": row["topic"], "paper": row["paper"],
            "max_marks": question_total(row), "task_type": row["task_type"],
            "task_types": task_types, "practice_ready": bool(row["practice_ready"]),
        }

    @staticmethod
    def _stored_json(value, default):
        # A corrupt cell degrades to the default shape instead of crashing
        # the whole detail/publication feed with a bare loads error.
        try:
            parsed = json.loads(value)
        except (ValueError, TypeError, RecursionError):
            return default
        return parsed if isinstance(parsed, type(default)) else default

    def summary(self):
        with closing(self._connect()) as db:
            row = db.execute("SELECT value FROM metadata WHERE key='summary'").fetchone()
            if row is None:
                raise ValueError("catalog summary is unavailable")
            try:
                summary = json.loads(row[0])
            except (ValueError, TypeError, RecursionError):
                raise ValueError("catalog summary is unavailable") from None
            if not isinstance(summary, dict):
                raise ValueError("catalog summary is unavailable")
            return summary

    def list_questions(self, *, paper=None, task_type=None, limit=50, offset=0):
        if type(limit) is not int or not 1 <= limit <= 200 or type(offset) is not int or not 0 <= offset <= 2**31 - 1:
            raise ValueError("limit must be 1..200 and offset must be 0..2**31-1")
        filters = []
        params = []
        if paper is not None:
            if type(paper) is not int or paper not in (1, 2, 3, 4):
                raise ValueError("paper must be 1..4")
            filters.append("paper=?")
            params.append(paper)
        if task_type is not None:
            if not isinstance(task_type, str):
                raise ValueError("task_type must be a string")
            filters.append("CASE WHEN json_valid(task_types) THEN EXISTS (SELECT 1 FROM json_each(task_types) WHERE value=?) ELSE 0 END")
            params.append(task_type)
        where = (" WHERE " + " AND ".join(filters)) if filters else ""
        sql = "SELECT id,topic,paper,max_marks,task_type,task_types,practice_ready,provenance FROM questions" + where
        with closing(self._connect()) as db:
            rows = db.execute(sql + " ORDER BY id LIMIT ? OFFSET ?", [*params, limit, offset])
            return [self._summary_row(r) for r in rows]

    @staticmethod
    def _detail(row, include_rubric):
        data = Catalog._summary_row(row)
        data.update(prompt=row["prompt"], provenance=Catalog._stored_json(row["provenance"], {}),
                    topic_review_state=row["topic_review_state"],
                    source_tasks=Catalog._stored_json(row["source_tasks"], []))
        if include_rubric:
            data["rubric"] = row["rubric"]
        return data

    def get_question(self, question_id, *, include_rubric=False):
        with closing(self._connect()) as db:
            row = db.execute("SELECT * FROM questions WHERE id=?", (question_id,)).fetchone()
            return self._detail(row, include_rubric) if row else None

    def _question_png(self, question_id, original):
        replacement = PAGE_SUPPLEMENTS.get(question_id)
        if not replacement or hashlib.sha256(original).hexdigest() != replacement[0]:
            return original
        path = self.path.with_suffix(".pages") / (question_id + ".png")
        # Fail closed: a missing/changed supplement must raise, not
        # silently serve the original (regression fix, 04:55 patrol).
        with path.open("rb") as handle:
            png = handle.read(8 * 1024 * 1024 + 1)
        if len(png) > 8 * 1024 * 1024:
            raise ValueError("Oversize local page supplement")
        if hashlib.sha256(png).hexdigest() != replacement[1]:
            raise ValueError("Invalid local page supplement: " + question_id)
        return png

    def get_image(self, question_id, *, published_only=True, reviewed_sha256=None):
        # A release digest can authorize an inspected crop in an older read-only
        # snapshot. Teacher previews never imply a student publication.
        sql = "SELECT png FROM question_images WHERE question_id=?"
        if published_only:
            sql += " AND EXISTS (SELECT 1 FROM questions WHERE id=question_id AND practice_ready=1)"
            if reviewed_sha256 is None:
                sql += " AND published=1"
        with closing(self._connect()) as db:
            row = db.execute(sql, (question_id,)).fetchone()
        if row is None or not isinstance(row[0], (bytes, bytearray)):
            return None
        blob = self._question_png(question_id, bytes(row[0]))
        if reviewed_sha256 is not None and hashlib.sha256(blob).hexdigest() != reviewed_sha256:
            return None
        return blob

    def iter_practice_items(self):
        """Server-side publication feed. Rubrics are restricted to staff/assessment paths."""
        with closing(self._connect()) as db:
            for row in db.execute("SELECT * FROM questions WHERE practice_ready=1 ORDER BY id"):
                yield self._detail(row, True)

    @staticmethod
    def _publication(row, png):
        # Publication stays fail-closed: corrupt provenance must raise a
        # clean ValueError, never degrade to {} and publish anyway.
        try:
            provenance = json.loads(row["provenance"])
        except (ValueError, TypeError, RecursionError):
            raise ValueError("Invalid source release flags") from None
        if not isinstance(provenance, dict):
            raise ValueError("Invalid source release flags")
        item = Catalog._detail(row, True)
        if row["practice_ready"] not in (0, 1) or "full_bank" in item["provenance"]:
            raise ValueError("Invalid source release flags")
        if not item["practice_ready"]:
            # Never change the original 52 releases. Extra rows bind the exact PNG,
            # source editions, question and rubric to a single immutable PG fingerprint.
            item["provenance"].update(full_bank=True, question_image=True,
                                      image_sha256=hashlib.sha256(png).hexdigest())
        return item

    def iter_bank_releases(self):
        """Operator-only input for an explicit full release, including the canonical QP image."""
        with closing(self._connect()) as db:
            rows = db.execute("""SELECT q.*,i.png FROM questions q LEFT JOIN question_images i
                ON i.question_id=q.id ORDER BY q.id""")
            for row in rows:
                if not isinstance(row["png"], (bytes, bytearray)) or not row["png"]:
                    raise ValueError("Missing question image: " + row["id"])
                png = self._question_png(row["id"], row["png"])
                yield self._publication(row, png), png

    def full_bank_image(self, question_id, fingerprint):
        """Only release non-practice QP bytes matching the exact operator-published record."""
        with closing(self._connect()) as db:
            row = db.execute("""SELECT q.*,i.png FROM questions q JOIN question_images i
                ON i.question_id=q.id WHERE q.id=? AND q.practice_ready=0""", (question_id,)).fetchone()
        if row and isinstance(row["png"], (bytes, bytearray)) and row["png"]:
            png = self._question_png(question_id, bytes(row["png"]))
            if publication_fingerprint(self._publication(row, png)) == fingerprint:
                return png
        return None
