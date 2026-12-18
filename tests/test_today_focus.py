"""Home view is always computed from one learner's live grades and class."""
import unittest
from uuid import uuid4

import test_student_path as fixtures

ME,PEER,TENANT,OTHER,Q=fixtures.ME,fixtures.PEER,fixtures.TENANT,fixtures.OTHER,fixtures.Q


class FocusInPostgres(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=fixtures.StudentPath.asyncSetUp
    attempt=fixtures.StudentPath.attempt
    review=fixtures.StudentPath.review
    assign=fixtures.StudentPath.assign
    mixed=fixtures.StudentPath.mixed
    points=fixtures.StudentPath.points
    whole=fixtures.StudentPath.whole

    async def read(self,path="/v1/student-path",user=ME,tenant=TENANT,status=200,**params):
        r=await self.client.get(path,params=params,headers={"fixture-user":user,"fixture-group":tenant})
        self.assertEqual(r.status_code,status)
        if path!="/v1/card-session":
            for secret in ("private-","learner_id","tenant_id","author_id","request_id","feedback",
                           "Synthetic card","Synthetic answer",'"body"','"prompt"','"rubric"'):
                self.assertNotIn(secret,r.text)
        return r.json()

    async def home(self,topic=None,**kw):
        if topic:
            kw["topic"]=topic
        data=await self.read(view="today",**kw)
        focus=data["focus"]
        self.assertEqual(focus["day"],data["week"]["days"][-1]["day"])
        self.assertEqual(focus["topic"],topic or focus["recommended"])
        self.assertEqual(focus["recommended"],focus["suggestions"][0])
        return focus

    async def test_same_snapshot_legacy_parity_and_scope(self):
        await self.assign(8)
        before=await self.read()
        self.assertEqual(set(before),{"items","waiting","evidence","review"})
        data=await self.read(view="today",learner_id=PEER,tenant_id=OTHER)
        self.assertEqual({k:data[k] for k in before},before)
        self.assertEqual(data["week"],await self.read("/v1/study-week"))
        self.assertEqual(data["focus"]["task"]["question_id"],Q[8])
        self.assertEqual(data["focus"]["reason"],"assigned")
        self.assertIsNone((await self.home(user=PEER))["task"])
        self.assertIsNone((await self.home(tenant=OTHER))["task"])
        await self.read(view="today",user="teacher",status=403)
        await self.read(topic="Arrays",status=422)
        await self.read(view="today",topic="invalid",status=422)
        await self.read(view="all",status=422)

    async def test_regrade_precise_weakness_and_cancellation(self):
        self.mixed()
        old=await self.attempt(3,9)
        await self.points(old,0,9)
        bad=await self.home()
        self.assertEqual((bad["topic"],bad["stage"],bad["level"]),("数制与单位","retry",0))
        self.assertEqual(bad["latest"]["parts"],[dict(part="(a)",score=0,max_marks=1)])
        good=await self.home("Arrays")
        self.assertEqual((good["stage"],good["level"]),("building",1))
        self.assertNotEqual(good["topic"],good["recommended"])
        await self.assign(8)
        self.assertEqual((await self.home())["reason"],"assigned")
        await self.db.execute("UPDATE school_followups SET cancelled_at=now()")
        self.assertEqual((await self.home())["reason"],"retry")
        await self.review(old,10)
        missing=await self.home("Arrays")
        self.assertEqual(missing["level"],0)
        self.assertTrue(missing["missing_parts"])
        await self.points(old,1,9)
        self.assertEqual((await self.home("Arrays"))["level"],1)

    async def test_pending_pauses_and_resume_uses_current_effective_score(self):
        self.whole()
        await self.attempt(1,8,days=8)
        await self.attempt(3,8,days=7)
        f=await self.home()
        self.assertEqual((f["reason"],f["action"],f["level"]),("due","retained",2))
        self.assertEqual(f["target"]["question_id"],Q[11])
        submission=await self.attempt(11)
        p=await self.home("Arrays")
        self.assertEqual((p["action"],p["target"],p["level"],p["latest"]),("pending",None,0,None))
        await self.review(submission,10)
        self.assertEqual((await self.home("Arrays"))["action"],"complete")
        await self.review(submission,4)
        self.assertEqual((await self.home("Arrays"))["action"],"retry")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),3)

    async def test_only_published_cards_by_another_learner_and_explicit_helpful(self):
        keys=[]
        for learner,tenant,state in [(ME,TENANT,"published"),(PEER,TENANT,"pending"),
                                     (PEER,OTHER,"published"),(PEER,TENANT,"published")]:
            k=uuid4()
            await self.db.execute("""INSERT INTO school_community_posts
                (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic,state)
                VALUES ($1,$2,$3,$4,$5,'flashcard','Synthetic card','Synthetic answer','Arrays',$6)""",
                tenant,k,learner,uuid4(),k.bytes,state)
            keys.append(k)
        r=await self.home("Arrays")
        self.assertEqual(r["peers"]["total"],1)
        self.assertFalse(any(str(k) in str(r) for k in keys))
        async def cards(status=200):
            return await self.read("/v1/card-session",mode="peers",topic="Arrays",status=status)
        k=keys[-1]
        self.assertEqual([c["id"] for c in (await cards())["cards"]],[str(k)])
        self.assertFalse((await cards())["cards"][0]["helpful"])
        await self.db.execute("""INSERT INTO school_community_interactions
            (tenant_id,learner_id,item_id,post_id,saved,helpful,helpful_since)
            VALUES ($1,$2,$3,$4,true,true,now())""",TENANT,ME,str(k),k)
        self.assertTrue((await cards())["cards"][0]["helpful"])
        receipt=await self.client.post("/v1/study-growth/cards/"+str(k),
                json=dict(request_id=str(uuid4()),known=False),headers={"fixture-user":ME,"fixture-group":TENANT})
        self.assertEqual(receipt.status_code,200)
        f=await self.home("Arrays")
        self.assertEqual((f["peers"]["checked_today"],f["peers"]["due"],f["level"]),(1,1,0))
        self.assertEqual(f["cards"]["checked_today"],0)
        self.assertEqual((await self.home("Arrays",user=PEER))["peers"]["checked_today"],0)
        await self.db.execute("UPDATE school_community_posts SET state='withdrawn' WHERE id=$1",k)
        await cards(404)
        self.assertEqual((await self.home("Arrays"))["peers"]["total"],0)
        self.assertEqual((await self.read("/v1/study-week"))["xp"],2)
