"""Regression for the AS deck, read-only path and in-place v17 migration."""
import unittest
from datetime import date, timedelta
from uuid import uuid4

import asyncpg
from as_cards import BY_ID, TOPICS
import card_path
import card_prompts
import production_store
from schema_fixture import rollback_to_29
import starter_cards
import test_study_growth as growth_fixture


class Curriculum(unittest.TestCase):
    def test_stable_ids_follow_the_written_curriculum(self):
        rows=card_prompts.catalog()
        self.assertEqual(set(TOPICS),{r["topic"] for r in rows})
        self.assertEqual([BY_ID[c["id"]] for c in starter_cards.CARDS],starter_cards.CARDS)
        self.assertEqual(len({c["front"] for c in BY_ID.values()}),388)
        for n in range(2,13):
            for i,row in enumerate([r for r in rows if r["chapter"]==n],1):
                self.assertEqual(TOPICS[row["topic"]],tuple(f"as-{n:02}-{i:02}-{k}" for k in range(1,5)))

    def test_chapter_track_never_inherits_another_chapter(self):
        day=date(2026,12,18)
        state={q:dict(seq=i,due_on=day,stage=0) for i,q in enumerate(TOPICS["Arrays"])}
        for chapter in range(1,13):
            remaining={t for t in TOPICS if card_path.learning_links.CHAPTERS[t]==chapter}
            while remaining:
                kind,topic,_,keys=card_path.Deck(day,state,[]).chapter_batch(chapter)
                self.assertIn(topic,remaining)
                self.assertIn(kind,("learn","review"))
                self.assertEqual(set(keys),set(TOPICS[topic]))
                for k in keys:
                    state[k]=dict(seq=len(state),due_on=day+timedelta(days=1),stage=1)
                remaining.remove(topic)
            self.assertEqual(card_path.Deck(day,state,[]).chapter_batch(chapter)[0],"done")

    def test_priority_and_end_of_lane(self):
        a,b,c,d=list(TOPICS)[:4]
        reasons=card_path.priorities([dict(topic=b,stage="history",history=dict(weak=True)),
                                      dict(topic=d,stage="retry")],[dict(source="daily",topic=c)])
        day=date(2026,1,1)
        state={}
        for t in [d,c,b,a]:
            self.assertEqual(card_path.Deck(day,state,[]).recommendation(reasons)[1],t)
            for key in TOPICS[t]:
                state[key]=dict(stage=1,due_on=day+timedelta(days=1),seq=len(state))
        for key in BY_ID:
            state[key]=dict(stage=2,due_on=day+timedelta(days=3),seq=len(state))
        end=card_path.Deck(day,state,[]).report(reasons)
        self.assertEqual((end["next"]["kind"],end["new"],end["due"],end["summary"]["retained"]),("done",0,0,388))


class PathInPostgres(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=growth_fixture.GrowthInPostgres.asyncSetUp
    check=growth_fixture.GrowthInPostgres.check

    async def read(self,path="/v1/card-path",code=200,who="self",**params):
        r=await self.client.get(path,params=params,headers={"fixture":who})
        self.assertEqual(r.status_code,code,r.text[:90])
        return r.json()

    async def test_personal_concept_face_preserves_original_card_keys_and_worked_prompts(self):
        route = "/v1/card-session"
        data = await self.read(route, mode="next", chapter=1)
        self.assertEqual([c["id"] for c in data["cards"]], [c["id"] for c in starter_cards.CARDS[:4]])
        concepts = {c["id"]: c for c in starter_cards.CONCEPT_CARDS}
        for topic in dict.fromkeys(c["topic"] for c in starter_cards.CARDS):
            data = await self.read(route, mode="topic", topic=topic)
            self.assertEqual(len(data["cards"]), len(TOPICS[topic]))
            for card in data["cards"]:
                key = card["id"]
                self.assertEqual((card["title"],card["body"]), (BY_ID[key]["front"],BY_ID[key]["back"]))
                self.assertEqual(card["concept"]["front"], concepts[key]["front"])
                self.assertEqual(card["concept"]["back"], concepts[key]["back"])
                self.assertIsInstance(card["concept"]["example"], bool)
        other = await self.read(route, mode="next", chapter=2)
        self.assertTrue(other["cards"])
        self.assertTrue(all("concept" not in c for c in other["cards"]))
        self.assertEqual((await self.read())["summary"]["seen"],0)

    async def test_progress_and_cross_day_evidence(self):
        session="/v1/card-session"
        report=await self.read()
        self.assertEqual(report["new"],388)
        self.assertEqual(report["summary"]["seen"],0)
        self.assertEqual(report["next"]["kind"],"learn")
        self.assertNotIn("cards",report["growth"])
        self.assertNotIn("cards",await self.read(self.uri,view="summary"))
        self.assertEqual((await self.read(self.uri,view="saved"))["cards"],[])
        self.assertNotIn("ch1-",str(report))
        self.assertNotIn("as-02-",str(report))
        self.assertNotIn("Private",str(report))
        self.assertNotIn("body",str(report))
        self.assertNotIn("title",str(report))
        await self.read(code=403,who="teacher")
        await self.read(session,403,who="teacher")
        await self.read(session,422,mode="topic")
        await self.read(session,422,topic="absent")
        await self.read(session,404,mode="topic",topic="absent")
        await self.read(session,422,mode="raw")
        await self.check(1)
        r=await self.read(session)
        self.assertEqual((r["kind"],len(r["cards"])),("resume",3))
        key="as-12-01-1"
        await self.check(key)
        self.assertEqual((await self.read(session))["topic"],BY_ID[key]["topic"])
        await self.check(key,False)
        r=await self.read(session)
        self.assertEqual((r["kind"],len(r["cards"]),r["cards"][0]["id"]),("review",1,key))
        self.assertEqual((await self.read())["due"],1)
        self.assertEqual((await self.read(who="peer"))["summary"]["seen"],0)
        self.assertEqual((await self.read(who="outside"))["summary"]["seen"],0)
        await self.check(key)
        self.assertEqual((await self.read())["summary"]["retained"],0)
        await self.db.execute("UPDATE school_card_checks SET checked_on=checked_on-1,due_on=due_on-1 WHERE card_id=$1",key)
        self.assertEqual((await self.read())["next"]["kind"],"review")
        await self.check(key)
        self.assertEqual((await self.read())["summary"]["retained"],1)
        self.assertEqual((await self.read())["due"],0)

    async def test_bookmarks_survive_upgrade_abort_and_retry(self):
        db=self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_peer_checkpoints, school_relay_lessons, school_card_drafts,
                school_chapter_checks;
           ALTER TABLE school_daily_checks DROP COLUMN guide_code;
           ALTER TABLE school_community_posts DROP COLUMN parent_id, DROP CONSTRAINT school_community_owner;
           DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
           DROP TABLE school_paper_checks, school_recall_checks;
           DROP INDEX school_daily_missed;
           DELETE FROM school_schema WHERE version >= 18;
           ALTER TABLE school_community_interactions DROP CONSTRAINT school_community_interactions_check,
           ADD CONSTRAINT school_community_interactions_check CHECK(
             CASE WHEN post_id IS NULL THEN item_id ~ '^ch1-[0-9]{2}$' AND NOT helpful AND reported IS NULL
             ELSE item_id=post_id::text END)""")
        key=uuid4()
        await db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic)
            VALUES('tenant',$1,'peer',$2,$3,'flashcard','Synthetic card','Synthetic answer','Example')""",key,uuid4(),b"fixture")
        await db.execute("""INSERT INTO school_community_interactions(tenant_id,learner_id,item_id,post_id,saved)
           VALUES ('tenant','learner','ch1-01',NULL,true),('tenant','learner',$1::uuid::text,$1,true)""",key)
        query="SELECT * FROM school_community_interactions ORDER BY item_id"
        rows=await db.fetch(query)
        sql="""INSERT INTO school_community_interactions(tenant_id,learner_id,item_id,saved,helpful)
               VALUES('tenant','learner',$1,true,$2)"""
        tx=db.transaction()
        await tx.start()
        try:
            await production_store.migrate(db)
            await db.execute(sql,"as-02-01-1",False)
        finally:
            await tx.rollback()
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),17)
        self.assertEqual(await db.fetch(query),rows)
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.execute(sql,"as-02-01-1",False)
        await production_store.migrate(db)
        await production_store.migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),production_store.SCHEMA_VERSION)
        self.assertEqual(await db.fetch(query),rows)
        await db.execute(sql,"as-02-01-1",False)
        saved=await self.read(self.uri,view="saved")
        self.assertEqual({c["id"] for c in saved["cards"]},{"ch1-01","as-02-01-1"})
        for k,helpful in [("as-13-01-1",False),("as-02-01-5",False),("as-03-02-1",True)]:
            with self.assertRaises(asyncpg.CheckViolationError):
                await db.execute(sql,k,helpful)
