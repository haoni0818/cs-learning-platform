"""Teacher-only Chapter 2 counts, isolated from the Chapter 1 check queue."""

from datetime import timedelta
import unittest
from uuid import uuid4

import network_items
import test_chapter_class as fixture
from test_chapter_class import A, B, C, D, CLASS, OTHER, PATH


class TeacherNetworks(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.TeacherRoute.asyncSetUp

    async def record(self, learner, unit=1, step=0, *, attempt=1, passed=False, skill=None,
                     group=CLASS, day=None):
        await self.db.execute("""
            INSERT INTO school_network_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,skill,variant,correct,answer_digest,checked_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10::date::timestamp AT TIME ZONE 'Asia/Shanghai')
        """, group, learner, uuid4(), unit, step, attempt, step if skill is None else skill,
                              passed, bytes(32), day or self.today)

    async def report(self, *, group=CLASS, networks=True):
        reply = await self.client.get(PATH, params=dict(networks=networks, checks=True, tenant_id=OTHER),
                                      headers={"role":"teacher", "group":group})
        self.assertEqual(reply.status_code, 200)
        for key in ("learner_id", "private-", "answer_digest", "request_id", "prompt", "worked",
                    "options", "variant", "receipt", "extra"):
            self.assertNotIn(key, reply.text)
        return reply.json()

    async def test_network_coverage_and_checkins(self):
        self.assertEqual((await self.client.get(PATH+"?networks=true", headers={"role":"student"})).status_code, 403)
        await self.record(A, passed=True)
        await self.record(B, day=self.today-timedelta(days=1))
        await self.record(B, attempt=2, passed=True, day=self.today-timedelta(days=1))
        await self.record(C)
        await self.record(C, attempt=2)
        await self.record(C, unit=2)
        await self.record(D, unit=2)
        await self.record(A, unit=4, group=OTHER)
        await self.record("extra", unit=4)
        legacy = await self.report(networks=False)
        self.assertNotIn("networks", legacy)
        self.assertEqual([m["checked_in"] for m in legacy["members"]], [True]+[False]*6)
        enhanced = await self.report()
        n = enhanced.pop("networks")
        self.assertEqual((n["started"], n["finished"], n["waiting"]), (4, 0, 2))
        self.assertEqual(len(n["units"]), 10)
        self.assertEqual(n["units"][0], dict(unit=1, title="LANs and WANs", first=1, retry=1, pending=1, unseen=18))
        self.assertEqual(n["units"][3]["unseen"], 21)
        self.assertEqual(n["units"][-1]["unseen"], 63)
        self.assertEqual(n["focus"][0]["label"], network_items.SKILLS[1][0])
        self.assertEqual(n["focus"][0]["pending"], 2)
        counts = [m.pop("networks") for m in enhanced["members"]]
        self.assertEqual(counts[2]["needs"], [network_items.SKILLS[k][0] for k in (0,1)])
        self.assertEqual(counts[1]["retry"], 1)
        self.assertEqual(enhanced, legacy)
        other = (await self.report(group=OTHER))["networks"]
        self.assertEqual((other["started"], other["units"][3]["pending"]), (1, 1))

    async def test_challenge_separate_from_first_topic_attempts(self):
        for unit in range(1, 10):
            for step in range(3):
                await self.record(A, unit, step, passed=True)
        for step in range(8):
            await self.record(A, 10, step, passed=True, skill=0)
        await self.record(A, 10, 8, skill=2)
        n = (await self.report())["networks"]
        self.assertEqual(n["units"][8]["first"], 3)
        self.assertEqual(n["units"][9]["first"], 8)
        self.assertTrue(n["focus"][0]["mixed"])
        self.assertEqual(n["focus"][0]["label"], network_items.SKILLS[8][2])
        self.assertEqual(n["finished"], 0)
        await self.record(A, 10, 8, attempt=2, passed=True, skill=2)
        complete = await self.report()
        self.assertEqual(complete["networks"]["finished"], 1)
        self.assertEqual(complete["networks"]["focus"], [])
        self.assertEqual(complete["members"][0]["networks"], dict(
            first=35, retry=1, pending=0, unseen=0, challenge=9, needs=[]))
        self.assertFalse(complete["priorities"])
