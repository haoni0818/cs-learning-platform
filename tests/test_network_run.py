"""Private Chapter 2 work in disposable local PostgreSQL schemas."""

import asyncio
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

import asyncpg
from fastapi import HTTPException, Request

import network_run as run
import recall
from schema_fixture import rollback_to_29
from production_store import SCHEMA_VERSION, migrate
import test_student_path as fixtures
from test_student_path import TENANT, OTHER, ME, PEER


URL = "/v1/chapters/2"
HOME = "/v1/student-path?view=today&journey=true&networks=true"
CHECKIN = "/v1/study-growth?view=checkin"
HEADERS = {"fixture-group": TENANT, "fixture-user": ME}


def payload(unit, step, tries, answer):
    return dict(unit=unit, step=step, tries=tries, answer=answer, request_id=str(uuid4()))


class NetworkRun(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)

        async def student(request: Request):
            user = request.headers["fixture-user"]
            if user == "teacher":
                raise HTTPException(403)
            return dict(subject_id=user, tenant_id=request.headers["fixture-group"])

        self.app.include_router(run.routes(student, AsyncMock()))
        self.app.include_router(recall.routes(student, AsyncMock()))

    async def get(self, path=URL, status=200, **headers):
        r = await self.client.get(path, headers=HEADERS | headers)
        self.assertEqual(r.status_code, status, r.text[:120])
        if status == 200:
            for word in ("tenant_id", "learner_id", "answer_digest", "private-", "request_id"):
                self.assertNotIn(word, r.text)
        return r.json()

    async def send(self, body, status=200, **headers):
        r = await self.client.post(URL + "/check", json=body, headers=HEADERS | headers)
        self.assertEqual(r.status_code, status, r.text[:120])
        return r.json()

    async def test_upgrade_and_receipt_constraints(self):
        # Only the fixture's schema owner emulates an existing v28 install.
        await rollback_to_29(self.db)
        await self.db.execute("""
            DROP TABLE school_network_checks;
            DELETE FROM school_schema WHERE version = 29;
            ALTER TABLE school_schema ADD CONSTRAINT hold_at_28 CHECK (version <= 28);
        """)
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(self.db)
        self.assertIsNone(await self.db.fetchval("SELECT to_regclass('school_network_checks')"))
        await self.db.execute("ALTER TABLE school_schema DROP CONSTRAINT hold_at_28")
        async with self.app.state.pool.acquire() as other:
            await asyncio.gather(migrate(self.db), migrate(other))
        self.assertEqual(await self.db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        insert = """INSERT INTO school_network_checks
          (tenant_id, learner_id, request_id, unit, step, attempt, skill, variant, correct, answer_digest)
          VALUES ('abc','xyz',$1,$2,$3,$4,$5,$6,true,$7)"""
        for fields in [(0,0,1,0,0), (1,3,1,0,0), (1,0,1,1,0), (10,9,1,2,1),
                       (10,0,1,3,1), (2,0,0,0,0), (2,0,1,0,2)]:
            with self.subTest(fields=fields), self.assertRaises(asyncpg.CheckViolationError):
                await self.db.execute(insert, uuid4(), *fields, bytes(32))
        await self.db.execute(insert, uuid4(), 10,8,1,2,1, bytes(32))
        with self.assertRaises(asyncpg.UniqueViolationError):
            await self.db.execute(insert, uuid4(), 10,8,2,2,1, bytes(32))

    async def test_authorisation_bounds_and_order(self):
        hidden = await self.get(URL + "?unit=10")
        self.assertEqual(hidden["units"][-1]["status"], "locked")
        self.assertIsNone(hidden["current"])
        self.assertEqual(hidden["steps"], [])
        data = payload(1, 0, 0, 0)
        await self.get(status=403, **{"fixture-user": "teacher"})
        await self.send(data, 403, **{"fixture-user": "teacher"})
        for q in ["0", "11", "unknown"]:
            await self.get(URL + "?unit=" + q, 422)
        for change in (dict(step=3), dict(unit=10, step=9), dict(step=True), dict(unit="1"),
                       dict(answer=True), dict(answer=-1), dict(answer=3), dict(answer="1"),
                       dict(tries=0.0), dict(learner_id=PEER), dict(request_id="bad")):
            await self.send(data | change, 422)
        for change in (dict(unit=10), dict(step=1), dict(tries=1)):
            await self.send(data | change, 409)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_network_checks"), 0)

    async def test_repeat_hint_replacement_race_and_today(self):
        first = (await self.get())["current"]
        self.assertFalse({"worked","choice","answer_text","key","variant"}.intersection(first))
        self.assertEqual((await self.get(HOME))["lesson_chapter"], 1)
        item = run._question(TENANT, ME, {}, 1, 0)[0]
        miss = payload(1, 0, 0, (item.key + 1) % 3)
        results = await asyncio.gather(self.send(miss), self.send(miss))
        self.assertEqual(results[0], results[1])
        self.assertEqual(results[0]["hint"], item.hint)
        again = (await self.get())["current"]
        self.assertEqual(again, first | dict(hint=item.hint, tries=1))
        self.assertFalse((await self.get(CHECKIN))["done"])
        home = await self.get(HOME)
        self.assertEqual(home["lesson_chapter"], 2)
        self.assertTrue(home["networks"]["resumed"])
        stats = (await self.get("/v1/transfer?activity=true"))["activity"]["networks"]
        self.assertEqual((stats["active"], stats["checked"]["pending"], stats["cards"]["total"]), (True, 1, 36))
        self.assertEqual(stats["topics"][0]["skills"][0]["state"], "pending")
        self.assertNotIn("prompt", str(stats))
        self.assertNotIn("worked", str(stats))
        self.assertNotIn("prompt", home["networks"])
        self.assertNotIn("networks", await self.get(HOME.split("&networks")[0]))
        for headers in ({"fixture-user": PEER}, {"fixture-group": OTHER}):
            untouched = await self.get(**headers)
            self.assertEqual(untouched["current"]["tries"], 0)
            self.assertFalse((await self.get(HOME, **headers))["networks"]["started"])
        await self.send(miss | dict(answer=item.key), 409)
        await self.send(miss | dict(request_id=str(uuid4())), 409)
        swap = await self.send(payload(1, 0, 1, miss["answer"]))
        self.assertTrue(swap["changed"])
        for result in (*results, swap):
            self.assertNotIn("answer_text", result)
            self.assertNotIn("worked", result)
        changed = (await self.get())["current"]
        self.assertNotEqual(changed["prompt"], first["prompt"])
        self.assertNotIn("worked", changed)
        book = "/v1/recall?warmup=true&networks=true"
        pending = (await self.get(book))["networks"]
        self.assertEqual((pending["pending"], len(pending["items"])), (1, 1))
        self.assertFalse({"prompt","answer","worked"}.intersection(pending["items"][0]))
        other = (await self.get(book, **{"fixture-user": PEER}))["networks"]
        self.assertEqual(other["items"], [])
        rows = await run._latest(self.db, TENANT, ME)
        new = run._question(TENANT, ME, rows, 1, 0)[0]
        # Distinct attempts from two browsers can commit just one pass.
        checks = [payload(1, 0, 2, new.key) for _ in range(2)]
        replies = await asyncio.gather(*(self.client.post(URL + "/check", json=b, headers=HEADERS)
                                         for b in checks))
        self.assertCountEqual([r.status_code for r in replies], [200, 409])
        winner = next(i for i, r in enumerate(replies) if r.status_code == 200)
        result = replies[winner].json()
        self.assertEqual(result["answer_text"], changed["options"][new.key])
        self.assertEqual(result["worked"], new.worked)
        stats = (await self.get("/v1/recall/summary?networks=true"))["networks"]
        self.assertEqual(stats, dict(pending=0, corrected=1))
        passed = (await self.get(book))["networks"]["items"][0]
        self.assertEqual((passed["prompt"],passed["worked"]),(new.prompt,new.worked))
        self.assertNotIn("networks", await self.get("/v1/recall"))
        self.assertEqual(await self.send(checks[winner]), result)
        self.assertEqual(await self.send(miss), results[0])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_network_checks"), 3)
        home = await self.get(HOME)
        self.assertEqual(home["week"]["days"][-1]["chapter"], 1)
        stats = (await self.get("/v1/transfer?activity=true"))["activity"]["networks"]
        self.assertEqual((stats["checked"]["retry"], stats["next"]["step"]), (1, 1))
        self.assertEqual(home["week"]["week_xp"], 0)
        self.assertTrue((await self.get(CHECKIN))["done"])
        self.assertFalse((await self.get(CHECKIN, **{"fixture-user": PEER}))["done"])

    async def test_full_path_targets_each_weak_skill_and_preserves_results(self):
        passed = {}
        for unit in range(1, 11):
            total = 9 if unit == 10 else 3
            for step in range(total):
                page = await self.get()
                self.assertEqual((page["recommended"], page["selected"]), (unit, unit))
                self.assertEqual(page["current"]["step"], step)
                rows = await run._latest(self.db, TENANT, ME)
                item, skill, _ = run._question(TENANT, ME, rows, unit, step)
                self.assertEqual(list(item.options), page["current"]["options"])
                if unit == 10:
                    self.assertEqual(skill, (step+1) % 3)
                    self.assertNotEqual(item.prompt, passed[step+1])
                tries = 0
                if unit < 10 and step == unit % 3:
                    passed[unit] = item.prompt
                    await self.send(payload(unit, step, 0, (item.key + 1) % 3))
                    tries = 1
                data = payload(unit, step, tries, item.key)
                self.assertTrue((await self.send(data))["correct"])
            review = await self.get(URL + "?unit=" + str(unit))
            self.assertIsNone(review["current"])
            self.assertEqual(len(review["steps"]), total)
            self.assertTrue(all(s["completed"] and s["worked"] for s in review["steps"]))
            self.assertEqual(review["steps"][-1]["choice"], item.key)
        summary = await run.summary(self.db, TENANT, ME, self.today)
        self.assertEqual(summary["progress"], [3]*9 + [9])
        self.assertEqual(summary["completed_today"], 10)
        self.assertTrue(summary["finished"])
        badges = (await self.get("/v1/study-growth?view=summary&lessons=true"))["lessons"]
        self.assertEqual([r["earned"] for r in badges], [False, True])
        self.assertEqual((await self.get(HOME))["lesson_chapter"], 1)
        self.assertEqual((await self.get())["completed"], 36)
        await self.send(data | dict(request_id=str(uuid4())), 409)
        for table in ("school_attempts", "school_chapter_checks", "school_daily_checks"):
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM " + table), 0)
