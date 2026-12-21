"""Synthetic read-only checks for the student's three independent practice signals."""
from datetime import timedelta
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
from uuid import uuid4

import as_cards
import card_path
import chapter_run
import evidence_activity
import recall
import study_growth
import test_student_path as school
from test_student_path import ME, OTHER, PEER, TENANT


class EvidenceActivity(IsolatedAsyncioTestCase):
    asyncSetUp = school.StudentPath.asyncSetUp

    async def read(self, tenant=TENANT, learner=ME, day=None, signals=None):
        async with self.db.transaction(isolation="repeatable_read", readonly=True):
            result = await evidence_activity.read(self.db, tenant, learner, day or self.today, signals=signals)
        for key in ("private-", "tenant_id", "learner_id", "request_id", "card_id", "ch1-",
                    "source_id", "guide_code", "answer", "prompt", "variant", "worked", "score", "xp"):
            self.assertNotIn(key, str(result))
        return result

    async def check(self, correct, unit=1):
        current = (await chapter_run._read(self.db, TENANT, ME, unit, quick=True))["current"]
        item = chapter_run.item_for(TENANT, ME, unit, current["step"], current["variant"], current["skill"])
        body = chapter_run.Check(unit=unit, step=current["step"], tries=current["tries"], quick=True,
                                 answer=item.answer if correct else "0", request_id=uuid4())
        async with self.db.transaction():
            checked = await chapter_run._check(self.db, TENANT, ME, body)
            self.assertEqual(checked["correct"], correct)
            self.assertEqual(await chapter_run._check(self.db, TENANT, ME, body), checked)

    async def rate(self, card, known):
        body = study_growth.SelfCheck(request_id=uuid4(), known=known)
        async with self.db.transaction():
            await study_growth._check(self.db, TENANT, ME, card, body)

    async def test_retries_recall_and_self_ratings_are_independent(self):
        initial = await self.read()
        self.assertEqual(initial["checked"], dict(total=24, first=0, retry=0, pending=0, unseen=24))
        self.assertFalse(initial["mixed"]["unlocked"])
        weak = SimpleNamespace(weak={chapter_run.TOPICS[2]: (1,)}, due={})
        self.assertEqual((await self.read(signals=weak))["next"]["unit"], 3)
        await self.rate("ch1-01", True)
        await self.rate("ch1-01", False)
        await self.rate(as_cards.TOPICS["Arrays"][0], True)
        await self.check(False)
        await self.check(False)
        stuck = await self.read()
        self.assertEqual(stuck["checked"], dict(total=24, first=0, retry=0, pending=1, unseen=23))
        total = sum(len(as_cards.TOPICS[t]) for t in chapter_run.TOPICS)
        self.assertEqual(stuck["cards"], dict(total=total, known=0, missed=1, seen=1, due=1, next_on=None))
        self.assertEqual(stuck["next"]["skill"], 0)
        self.assertEqual(stuck["next"]["kind"], "chapter")
        self.assertEqual(await self.read(OTHER), initial)
        self.assertEqual(await self.read(learner=PEER), initial)
        headers = {"fixture-user": ME, "fixture-group": TENANT}
        baseline = (await self.client.get("/v1/transfer", headers=headers)).json()
        self.assertNotIn("activity", baseline)
        page = await self.client.get("/v1/transfer", headers=headers,
                                     params={"activity": True, "learner_id": PEER, "tenant_id": OTHER})
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.json()["activity"]["checked"], stuck["checked"])
        self.assertEqual(page.json()["summary"], baseline["summary"])
        await self.check(True)
        await self.check(True)
        fixed = await self.read()
        updated = await self.client.get("/v1/transfer?activity=true", headers=headers)
        self.assertEqual(updated.json()["activity"]["checked"], fixed["checked"])
        self.assertEqual(updated.json()["summary"], baseline["summary"])
        self.assertEqual(fixed["checked"], dict(total=24, first=1, retry=1, pending=0, unseen=22))
        self.assertEqual(fixed["topics"][0]["skills"][0]["state"], "retry")
        self.assertEqual(fixed["next"]["skill"], 2)
        self.assertEqual(fixed["reviews"]["waiting"], 1)
        tomorrow = self.today + timedelta(days=1)
        due = await self.read(day=tomorrow)
        action = due["next"]
        self.assertEqual(action["kind"], "recall")
        with patch.object(recall, "TODAY_SQL", "SELECT DATE '" + str(tomorrow) + "'"):
            view, q, _, _ = await recall._challenge(self.db, TENANT, ME, action["topic"], action["skill"])
            body = recall.Check(topic=action["topic"], skill=action["skill"], token=view["token"],
                                request_id=uuid4(), answer=q.answer)
            async with self.db.transaction():
                await recall._check(self.db, TENANT, ME, body)
        revised = await self.read(day=tomorrow)
        self.assertEqual(revised["reviews"], dict(due=0, waiting=1, kept=0, next_on=tomorrow+timedelta(days=3)))
        self.assertTrue(revised["topics"][0]["skills"][0]["review"]["last_correct"])
        self.assertEqual(revised["checked"], fixed["checked"])
        self.assertEqual(revised["cards"], fixed["cards"])

    async def test_mixed_targets_match_playable_items_and_do_not_inflate_skill_counts(self):
        rows = [(TENANT, ME, uuid4(), unit, step, bytes(32))
                for unit, labels in enumerate(chapter_run.SKILLS, 1) for step in range(len(labels))]
        await self.db.executemany("""INSERT INTO school_chapter_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
            VALUES($1,$2,$3,$4,$5,1,0,true,$6)""", rows)
        for n in range(6):
            report = await self.read()
            action = report["next"]
            self.assertEqual(report["mixed"], dict(passed=n, total=6, unlocked=True, finished=False))
            self.assertEqual(action["unit"], 7)
            playable = (await chapter_run._read(self.db, TENANT, ME, 7, quick=True))["current"]
            for key in ("unit", "topic", "skill", "label"):
                self.assertEqual(action[key], playable[key])
            await self.check(True, 7)
        complete = await self.read()
        self.assertTrue(complete["mixed"]["finished"])
        self.assertEqual(complete["checked"]["first"], len(rows))
        self.assertIsNone(complete["next"])
        await self.rate("ch1-22", False)
        await self.rate("ch1-14", False)
        report = await self.read()
        session = await card_path._payload(self.db, dict(tenant_id=TENANT, subject_id=ME), "next", None, 1)
        self.assertEqual(report["next"]["kind"], "cards")
        self.assertEqual(report["next"]["topic"], session["topic"])
        self.assertEqual(report["cards"]["due"], 2)

    async def test_daily_errors_do_not_create_chapter_passes_or_off_topic_reviews(self):
        topics = [chapter_run.TOPICS[0], "Arrays", "Stack"]
        await self.db.execute("INSERT INTO school_daily_paths VALUES($1,$2,$3,$4,$5)",
                              TENANT, ME, self.today, topics, ["fixture"]*3)
        for i in range(3):
            await self.db.execute("""INSERT INTO school_daily_checks
                (tenant_id, learner_id, day, request_id, step_index, attempt, correct, variant, answer_digest)
                VALUES ($1,$2,$3,$4,$5,1,false,0,$6)""", TENANT, ME, self.today, uuid4(), i, bytes(32))
        report = await self.read(day=self.today+timedelta(days=1))
        self.assertEqual(report["reviews"]["due"], 1)
        self.assertEqual(report["checked"]["unseen"], report["checked"]["total"])
        action = report["next"]
        self.assertEqual(action["kind"], "recall")
        skill = report["topics"][0]["skills"][action["skill"]]
        self.assertEqual(skill["review"]["source"], "daily")
        self.assertEqual(skill["state"], "unseen")
