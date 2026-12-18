"""Studio suggestions and visibility, with the same local PostgreSQL guard as the class feed."""
from datetime import date, timedelta
import json
import unittest

import card_studio
from card_prompts import catalog
if __package__:
    from . import test_community as fixtures
else:
    import test_community as fixtures


class Advice(unittest.TestCase):
    def setUp(self):
        self.rows=[dict(t,state="new") for t in catalog()]
        self.day=date(2026,12,1)

    def test_priority_and_no_evidence_projection(self):
        progress=[
            dict(topic="Arrays",stage="pending"),
            dict(topic="Circular queue",stage="retry",latest=dict(day=self.day,score=0,question_id="private")),
            dict(topic="Stack",stage="history",history=dict(weak=True,answer="private")),
            dict(topic="Files",stage="history",history=dict(weak=False)),
        ]
        misses=[dict(topic=t,card_id="private",day=self.day,source="daily")
                for t in ("Arrays","Circular queue","Records")]
        items=card_studio.suggest(self.rows,progress,misses)
        self.assertEqual([i["topic"] for i in items],["Circular queue","Records","Stack"])
        self.assertTrue(all(set(i)=={"topic","reason"} for i in items))
        self.assertNotIn("private",json.dumps(items))

    def test_published_and_pending_excluded_even_on_miss(self):
        self.rows[0]["state"]="pending"
        self.rows[1]["state"]="published"
        misses=[dict(topic=t,day=self.day,source="card",card_id=c) for t,c in
                ((None,"ch1-01"),(self.rows[1]["topic"],"private"),(None,"removed"))]
        result=card_studio.suggest(self.rows,[],misses)
        self.assertEqual([r["topic"] for r in result],[r["topic"] for r in self.rows[2:5]])
        for t in self.rows:
            t["state"]="published"
        self.assertEqual(card_studio.suggest(self.rows,[],misses),[])

    def test_recent_scored_topics_precede_default_suggestions(self):
        progress=[dict(topic=t,stage="retained",latest=dict(day=self.day-timedelta(days=i)))
                  for i,t in enumerate(("Files","Arrays","Stack"))]
        self.assertEqual([i["topic"] for i in card_studio.suggest(self.rows,progress,[])],
                         ["Files","Arrays","Stack"])


@unittest.skipUnless(fixtures.local_test_db(),"Requires an isolated class")
class Creator(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=fixtures.Community.asyncSetUp
    call=fixtures.Community.call
    review=fixtures.Community.review
    action=fixtures.Community.action

    async def studio(self,who="writer-private",group="test-group"):
        result=await self.call(who,group=group,path="/creator",learner_id="writer-private")
        self.assertEqual(len(result["topics"]),97)
        self.assertEqual({t["chapter"] for t in result["topics"]},set(range(1,13)))
        self.assertNotIn("A binary digit",json.dumps(result))
        self.assertNotIn("What is a bit",json.dumps(result))
        return result

    async def test_personal_progress_uses_current_visibility(self):
        key=(await self.call(data=fixtures.card(topic="Algorithm definition")))["id"]
        def state(data):
            t=next(t for t in data["topics"] if t["topic"]=="Algorithm definition")
            return t["state"],t["shared"],data["chapters"],data["pending"]
        self.assertEqual(state(await self.studio()),("pending",0,0,1))
        self.assertEqual(state(await self.studio("peer-private")),("new",0,0,0))
        await self.review(key,"approve")
        self.assertEqual(state(await self.studio()),("published",1,1,0))
        self.assertEqual(state(await self.studio("peer-private")),("new",1,0,0))
        self.assertEqual(state(await self.studio(group="elsewhere")),("new",0,0,0))
        await self.action(key,"report")
        self.assertEqual(state(await self.studio()),("pending",0,0,1))
        self.assertEqual(state(await self.studio("peer-private")),("new",0,0,0))
        await self.review(key,"remove",reason="Please recheck.")
        self.assertEqual(state(await self.studio()),("new",0,0,0))

    async def test_classic_unknown_tag_and_legacy_counter(self):
        for i,topic in enumerate(("other","Circular queue","Stack","数制与单位")):
            data=fixtures.card(topic=topic,title="Question "+str(i))
            key=(await self.call(data=data))["id"]
            await self.review(key,"approve")
        report=await self.studio()
        self.assertEqual((report["published"],report["chapters"]),(3,2))
        self.assertEqual((await self.call(path="/contributions"))["topics"],["数制与单位"])
        self.assertEqual((await self.call(path="/by-topic",topic="Stack"))["total"],1)

    async def test_visibility_probe_no_content_and_same_class_only(self):
        who="peer-private"
        key=(await self.call(data=fixtures.card(topic="Stack")))["id"]
        async def visible(*ids,group="test-group",status=200):
            result=await self.call(who,group=group,path="/active-cards",ids=list(ids),status=status)
            if status==200:
                self.assertEqual(set(result),{"available"})
                return result["available"]
        self.assertFalse(await visible(key))
        await self.review(key,"approve")
        self.assertTrue(await visible(key,key))
        self.assertFalse(await visible(key,group="other"))
        self.assertFalse(await visible(key,"00000000-0000-0000-0000-000000000000"))
        await visible(*([key]*49),status=422)
        await self.action(key,"report")
        self.assertFalse(await visible(key))

    async def test_every_topic_passes_identity_screen_without_a_personal_name(self):
        from community import _screen
        from types import SimpleNamespace
        req=SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        for item in catalog():
            _screen(req,"A short question","A short explanation",item["topic"])
