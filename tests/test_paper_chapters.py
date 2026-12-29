"""Reviewed labels are a projection, never a new release or topic grant."""
import hashlib
import importlib.util
import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import paper_chapters
from question_bank import Catalog, publication_fingerprint


QID = "9618_s26_33_q2"
BEFORE = "Chapter 19 · Computational thinking and Problem-solving"
AFTER = "Chapter 14 · Communication and internet technologies"
PIN = paper_chapters._reviews()[QID]["fingerprint"]
ROW = dict(id=QID, topic=BEFORE, max_marks=4, paper=3, task_type="completion", fingerprint=PIN)


class ChapterDisplay(unittest.TestCase):
    def test_version_and_old_chapter_must_match(self):
        shown = paper_chapters.public_row(ROW)
        self.assertEqual(shown["topic"], AFTER)
        self.assertNotIn("fingerprint", shown)
        self.assertEqual(ROW["topic"], BEFORE)
        for fields in ({"id": "9618_s26_33_q1"}, {"fingerprint": "0" * 64},
                       {"max_marks": 5}, {"topic": "Chapter 1 · Other"}):
            row = ROW | fields
            self.assertEqual(paper_chapters.public_row(row)["topic"], row["topic"])
        path = dict(id=QID, max_marks=4, chapter="19", fingerprint=PIN)
        self.assertEqual(paper_chapters.path_row(path), dict(path, chapter="14"))
        stale = dict(path, fingerprint="0" * 64)
        self.assertEqual(paper_chapters.path_row(stale), stale)

    def test_teacher_edition_and_image_are_both_checked(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bank.sqlite3"
            db = sqlite3.connect(path)
            try:
                db.executescript("""
                    CREATE TABLE questions(id TEXT PRIMARY KEY,paper,topic,task_type,task_types,
                        max_marks,prompt,rubric,practice_ready,provenance,topic_review_state,source_tasks);
                    CREATE TABLE question_images(question_id TEXT PRIMARY KEY,png,published);
                """)
                db.execute("""INSERT INTO questions VALUES (?,3,?,'completion','[]',
                           4,'Prompt','Private',0,'{}','pending','[]')""", (QID, BEFORE))
                db.execute("INSERT INTO question_images VALUES (?,x'4142',0)", (QID,))
                db.commit()
                bank = Catalog(path)
                question, _ = next(bank.iter_bank_releases())
                pin = publication_fingerprint(question)
                edit = dict(paper_chapters._reviews()[QID], fingerprint=pin)
                with patch.object(paper_chapters, "_reviews", return_value={QID: edit}):
                    for row in [bank.list_questions()[0], bank.get_question(QID, include_rubric=True)]:
                        self.assertEqual(paper_chapters.teacher_row(bank, row), dict(row, topic=AFTER))
                        self.assertEqual(row["topic"], BEFORE)
                    self.assertEqual(publication_fingerprint(next(bank.iter_bank_releases())[0]), pin)
                    db.execute("UPDATE question_images SET png=x'4344'")
                    db.commit()
                    self.assertEqual(paper_chapters.teacher_row(bank, row), row)
            finally:
                db.close()

    @unittest.skipUnless(os.getenv("SCHOOL_TEST_CATALOG"), "Set SCHOOL_TEST_CATALOG for edition checks")
    def test_approved_bank(self):
        source = Catalog(os.environ["SCHOOL_TEST_CATALOG"])
        before = hashlib.sha256(source.path.read_bytes()).digest()
        reviewed = json.loads((Path(paper_chapters.__file__).parent / "bank_data" /
                               "paper_chapters_v1.json").read_text(encoding="utf8"))
        checked = set()
        for item, _ in source.iter_bank_releases():
            qid = item["id"]
            if qid not in reviewed:
                continue
            edit = reviewed[qid]
            pin = publication_fingerprint(item)
            self.assertEqual(pin, edit["fingerprint"], qid)
            self.assertEqual(item["max_marks"], edit["marks"], qid)
            self.assertTrue(item["topic"].startswith(f"Chapter {edit['fromChapters'][0]} · "), qid)
            shown = paper_chapters.public_row(dict(item, fingerprint=pin))
            self.assertEqual(shown["topic"], edit["topic"], qid)
            self.assertEqual(paper_chapters.teacher_row(source, item)["topic"], shown["topic"], qid)
            checked.add(qid)
        self.assertEqual(checked, set(reviewed))
        self.assertEqual(hashlib.sha256(source.path.read_bytes()).digest(), before)


@unittest.skipUnless(all(importlib.util.find_spec(k) for k in ("asyncpg", "fastapi", "redis", "httpx")),
                     "School API dependencies unavailable")
class ChapterEndpoints(unittest.IsolatedAsyncioTestCase):
    async def test_list_detail_and_approved_followup_share_topic(self):
        import httpx
        from fastapi import FastAPI
        import learning_impact
        import production_api

        pool = SimpleNamespace(fetch=AsyncMock(return_value=[ROW]),
                               fetchrow=AsyncMock(return_value=dict(ROW, prompt="Text",
                                                                    has_image=True, full_bank=True)))
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(pool=pool)))
        result = await production_api.questions(request, "", 25, 3, None, {})
        expected = dict(id=QID, topic=AFTER, paper=3, task_type="completion", max_marks=4)
        self.assertEqual(result, {"items": [expected], "next": None})
        with patch.object(production_api, "release_text", return_value={}), \
                patch.object(production_api, "published_image_available", AsyncMock(return_value=True)) as image:
            detail = await production_api.question(QID, request, {})
        image.assert_awaited_once_with(QID, PIN, True, True)
        self.assertEqual(detail, dict(expected, prompt="Text", has_image=True, full_bank=True))
        app = FastAPI()
        app.state.pool = pool
        app.include_router(learning_impact.routes(lambda: {"tenant_id": "test"}, AsyncMock()))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/v1/teacher/followup-bank")
            self.assertEqual(response.json(), {"items": [expected]})
