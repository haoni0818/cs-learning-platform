"""Chapter 2 paper checks, their follow-ups and isolation from Chapter 1."""
from collections import Counter
from dataclasses import replace
from datetime import timedelta
import unittest
from unittest.mock import patch
from uuid import uuid4

import network_papers as papers
import recall
import test_paper_practice as fixture
from test_student_path import ME, TENANT


class NetworkPaperContent(unittest.TestCase):
    def english(self, *values):
        for text in values:
            self.assertTrue(text.strip())
            self.assertNotRegex(text, r"[\u3400-\u9fff]")

    def test_targets_and_answer_order(self):
        bank = papers.catalog()
        self.assertEqual(Counter(d.unit for d in bank), {unit: 2 for unit in range(1, 10)})
        self.assertEqual(len({d.key for d in bank}), 18)
        self.assertEqual(len({(d.question_id, d.part) for d in bank}), 18)
        positions = set()
        for d in bank:
            with self.subTest(key=d.key):
                self.assertTrue(0 <= d.start < d.end <= 1)
                self.assertRegex(d.image_sha256, r"^[a-f0-9]{64}$")
                self.english(d.task, d.hint, d.explanation, *d.values)
                if d.format == "term":
                    for term in d.values:
                        self.assertTrue(papers.check(d, TENANT, ME, " " + term.upper() + " "))
                    self.assertFalse(papers.check(d, TENANT, ME, "unknown"))
                    continue
                options = papers.selection(d, TENANT, ME)
                self.assertEqual(options, papers.selection(d, TENANT, ME))
                self.assertCountEqual(options, d.values)
                self.assertEqual(len(set(options)), 3)
                for index, text in enumerate(options, 1):
                    self.assertEqual(papers.check(d, TENANT, ME, str(index)), text == d.values[0])
                positions.add(options.index(d.values[0]))
        self.assertGreater(len(positions), 1)

    def test_review_slots_and_spare(self):
        stems = set()
        for d in papers.catalog():
            label, cases = papers._followup(d)
            self.english(label)
            self.assertEqual(len(cases), 4)
            for slot, case in enumerate(cases):
                with self.subTest(key=d.key, slot=slot):
                    self.english(*case)
                    q = papers.make(d, "review", slot)
                    self.assertEqual((q.stem, q.hint, q.explanation), (case[0], *case[4:]))
                    self.assertCountEqual(q.options, case[1:4])
                    self.assertEqual(len(set(q.options)), 3)
                    self.assertEqual(q.options[int(q.answer)-1], case[1])
                    stems.add(q.stem.casefold().strip())
        self.assertEqual(len(stems), 72)


class NetworkPaperFlow(unittest.IsolatedAsyncioTestCase):
    send = fixture.PaperPractice.send
    home = fixture.PaperPractice.home

    async def asyncSetUp(self):
        await fixture.PaperPractice.asyncSetUp(self)
        source = next(d for d in papers.catalog() if d.unit == 1 and d.format == "choice")
        self.followup = papers._followup(source)
        # Both chapters use the same synthetic image and unit number, with different targets.
        self.d = replace(source, question_id=self.rows[0].question_id, image_sha256=self.rows[0].image_sha256)
        self.enterContext(patch.object(papers, "catalog", return_value=(self.d,)))
        self.enterContext(patch.object(papers, "_followup", return_value=self.followup))

    async def read(self, chapter):
        response = await self.client.get(fixture.PATH, params={"chapter": chapter, "unit": 1})
        self.assertEqual(response.status_code, 200, response.text[:200])
        return response.json()

    async def test_week_links_to_the_last_passed_drill(self):
        item = (await self.read(2))["item"]
        correct = item["options"].index(self.d.values[0]) + 1
        await self.send(dict(chapter=2, unit=1, key=item["key"], tries=0,
                             answer=str(correct), request_id=str(uuid4())))
        days = (await self.home())["week"]["days"]
        self.assertTrue(all("paper_chapter" not in day for day in days[:-1]))
        self.assertEqual((days[-1]["paper"], days[-1]["paper_chapter"]), (1, 2))
        await self.send(fixture.PaperPractice.form(self, "77"))
        self.assertEqual((await self.home())["week"]["days"][-1]["paper_chapter"], 2)
        await self.send(fixture.PaperPractice.form(self, tries=1))
        day = (await self.home())["week"]["days"][-1]
        self.assertEqual((day["paper"], day["paper_chapter"]), (2, 1))

    async def test_correct_then_review_next_day(self):
        initial = await self.read(1)
        item = (await self.read(2))["item"]
        options = item["options"]
        correct = options.index(self.d.values[0]) + 1
        body = dict(chapter=2, unit=1, key=item["key"], tries=0,
                    answer=str(correct % 3 + 1), request_id=str(uuid4()))
        await self.send(body | dict(chapter=1), 409)
        self.assertFalse((await self.send(body))["correct"])
        retry = await self.read(2)
        self.assertEqual((retry["pending"], retry["item"]["options"]), (1, options))
        self.assertFalse((await recall._read(self.db, TENANT, ME))["items"])
        fixed = body | dict(tries=1, answer=str(correct), request_id=str(uuid4()))
        self.assertTrue((await self.send(fixed))["correct"])
        self.assertEqual((await self.read(2))["completed"], 1)
        self.assertEqual(await self.read(1), initial)

        entry, = (await recall._read(self.db, TENANT, ME))["items"]
        tomorrow = recall._due(self.today, 0)  # Monday of next natural week
        self.assertEqual((entry["chapter"], entry["status"], entry["due_on"]), (2, "waiting", tomorrow))
        with patch.object(recall, "TODAY_SQL", f"SELECT DATE '{tomorrow}'"):
            view = await recall._item(self.db, TENANT, ME, entry["topic"], entry["skill"])
            stem, answer, *_ = self.followup[1][0]
            self.assertEqual(view["stem"], stem)
            self.assertNotIn("answer", view)
            check = recall.Check(topic=entry["topic"], skill=entry["skill"], token=view["token"],
                                 request_id=uuid4(), answer=str(view["options"].index(answer)+1))
            async with self.db.transaction():
                result = await recall._check(self.db, TENANT, ME, check)
            self.assertEqual((result["stage"], result["due_on"]), (1, recall._due(tomorrow, 1)))
        self.assertFalse(await self.db.fetchval("SELECT 1 FROM school_attempts"))
