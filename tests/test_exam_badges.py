"""Live exam evidence, pending states and correction in an isolated school."""
import json
import unittest
from unittest.mock import patch
import learning_links
import test_student_path as fixtures

Q=fixtures.Q


class Badges(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=fixtures.StudentPath.asyncSetUp
    attempt=fixtures.StudentPath.attempt
    review=fixtures.StudentPath.review
    points=fixtures.StudentPath.points
    mixed=fixtures.StudentPath.mixed
    whole=fixtures.StudentPath.whole

    async def report(self,user=fixtures.ME,tenant=fixtures.TENANT,status=200):
        r=await self.client.get("/v1/exam-badges",
             params={"learner_id":fixtures.PEER,"tenant_id":fixtures.OTHER,"level":3},
             headers={"fixture-user":user,"fixture-group":tenant})
        self.assertEqual(r.status_code,status)
        for private in ("private-","learner_id","attempt_id","user_id","tenant_id","feedback",
                        "prompt","rubric","request_id","answer","author","comment"):
            self.assertNotIn(private,r.text)
        if status!=200:
            return
        s=r.json()
        self.assertEqual(s["percent"],80)
        self.assertEqual(s["gaps"],[1,7])
        for i,name in enumerate(["foundation","transfer","retained"],1):
            self.assertEqual(s["summary"][name],sum(t["level"]>=i for t in s["topics"]))
        for t in s["topics"]:
            self.assertEqual(t["level"],len(t["proof"]))
            self.assertLessEqual(t["level"],t["capacity"])
        return s,{t["topic"]:t for t in s["topics"]}

    async def arrays(self,**kw):
        return (await self.report(**kw))[1]["Arrays"]

    async def test_read_only_scope_pending_and_regrade(self):
        self.whole()
        await self.report("teacher",status=403)
        self.assertEqual((await self.arrays())["action"],"begin")
        await self.attempt(1,8,days=8)
        self.assertEqual((await self.arrays())["action"],"transfer")
        await self.attempt(3,9,days=7)
        row=await self.arrays()
        self.assertEqual((row["level"],row["action"],row["target"]["question_id"]),(2,"retained",Q[11]))
        aid=await self.attempt(11)
        row=await self.arrays()
        self.assertEqual((row["level"],row["action"],row["target"],row["proof"],row["latest"]),
                         (0,"pending",None,[],None))
        await self.review(aid,8)
        row=await self.arrays()
        self.assertEqual((row["level"],row["action"],row["target"]),(3,"complete",None))
        self.assertEqual([p["score"] for p in row["proof"]],[8,9,8])
        self.assertEqual((await self.arrays(user=fixtures.PEER))["level"],0)
        self.assertEqual((await self.arrays(tenant=fixtures.OTHER))["level"],0)
        await self.review(aid,0)
        row=await self.arrays()
        self.assertEqual((row["level"],row["action"],row["latest"]["score"]),(0,"retry",0))
        await self.review(aid,10)
        self.assertEqual((await self.arrays())["level"],3)
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM school_attempts'),3)
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM school_card_checks'),0)

    async def test_separate_exact_scores_and_withdrawal_of_parts(self):
        self.mixed()
        aid=await self.attempt(3,9)
        d,rows=await self.report()
        self.assertEqual(d['summary']['foundation'],0)
        self.assertTrue(rows["Arrays"]["missing_parts"])
        await self.points(aid,0,9)
        d,rows=await self.report()
        self.assertEqual(d["recommended"],"数制与单位")
        self.assertEqual(rows["Arrays"]["level"],1)
        self.assertEqual(rows["数制与单位"]["level"],0)
        self.assertEqual(rows["数制与单位"]["latest"]["parts"],[{"part":"(a)","score":0,"max_marks":1}])
        await self.review(aid,10)
        d,rows=await self.report()
        self.assertEqual(d['summary']['foundation'],0)
        self.assertTrue(rows["Arrays"]["missing_parts"])
        self.assertFalse(rows["Arrays"]["proof"])

    async def test_not_enough_families_and_no_topic_paper(self):
        self.whole()
        with patch.object(learning_links,"LINKS",{"Arrays":(Q[1],Q[2],Q[3]),"Algorithm definition":()}):
            d,rows=await self.report()
            self.assertEqual((rows["Arrays"]["capacity"],rows["Algorithm definition"]["capacity"]),(2,0))
            await self.attempt(2,10,days=8)
            await self.attempt(3,10,days=7)
            d,rows=await self.report()
            self.assertIsNone(d["recommended"])
            self.assertTrue(all(t["action"]=="empty" and not t["target"] for t in rows.values()))
            self.assertEqual(rows["Arrays"]["level"],2)

    async def test_archive_does_not_earn_a_badge_or_burn_scarce_fresh_questions(self):
        self.whole()
        await self.db.execute("UPDATE school_revision_profiles SET evidence=$1 WHERE tenant_id=$2 AND learner_id=$3",
            json.dumps({"records":[{"items":[{"question_id":Q[13]}]}]}),fixtures.TENANT,fixtures.ME)
        row=await self.arrays()
        self.assertEqual((row["target"]["question_id"],row["level"]),(Q[13],0))
        await self.attempt(13,10)
        self.assertEqual((await self.arrays())["action"],"wait")
        await self.attempt(1,10)
        row=await self.arrays()
        self.assertEqual((row["action"],row["level"],row["target"]),("wait",1,None))
