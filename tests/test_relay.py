"""Weekly class relay. All accounts, dates, card text and checks are synthetic."""
from datetime import date, timedelta
import unittest
from uuid import uuid4

from fastapi import HTTPException

from as_cards import TOPICS
import class_relay as relay
from community import CARD_LIMIT
from learning_links import CHAPTERS
from production_store import issue_token
from revision import save_snapshot
import test_community as fixture


MONDAY = date(2026, 12, 14)
DAY = timedelta(days=1)
TODAY = MONDAY + 3 * DAY
TENANT, OTHER, A, B, P, Q, R = (str(uuid4()) for _ in range(7))
MEMBERS = (A, B, P, Q, R)
FIRST = [t for t in TOPICS if CHAPTERS[t] == 1]
SECOND = [t for t in TOPICS if CHAPTERS[t] == 2]


class RelayCalendar(unittest.TestCase):
    def test_calendar_not_iso_week_number(self):
        for day in (date(2026, 12, 31), date(2027, 1, 1), date(2027, 1, 3)):
            self.assertEqual(relay.week(day), (date(2026, 12, 28), date(2027, 1, 3), 3))
        self.assertEqual(relay.week(date(2027, 1, 4))[2], 4)
        for n in range(-1, 25):
            start = MONDAY + 7 * n * DAY
            expected = (start, start + 6 * DAY, n % 12 + 1)
            for i in range(7):
                self.assertEqual(relay.week(start + i * DAY), expected)
            self.assertGreaterEqual(sum(CHAPTERS[t] == expected[2] for t in TOPICS), 3)


@unittest.skipUnless(fixture.local_test_db(), "Requires isolated local test PostgreSQL")
class RelayInPostgres(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixture.Community.asyncSetUp(self)
        for user in MEMBERS:
            await save_snapshot(self.db, TENANT, user, dict(records=[], topics=[]))

    async def post(self, author, topic, *, state="published", tenant=TENANT, key=None):
        key = key or uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic,state,created_at)
            VALUES($1,$2,$3,$4,$5,'flashcard','Private front','Private back',$6,$7,'2026-11-01')""",
            tenant, key, author, uuid4(), key.bytes, topic, state)
        return key

    async def check(self, user, *keys, day=TODAY, tenant=TENANT, stage=1):
        await self.db.executemany("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES($1,$2,$3,$4,$5,$6,$5,0)""",
            [(tenant, user, uuid4(), str(key), day, stage) for key in keys])

    async def state(self, key, status):
        await self.db.execute("""UPDATE school_community_posts SET state=$3
            WHERE tenant_id=$1 AND id=$2""", TENANT, key, status)

    async def board(self, who=A, *, tenant=TENANT, allowed=None, day=TODAY):
        async with self.db.transaction(isolation="repeatable_read", readonly=True):
            data = await relay.read(self.db, tenant, who, allowed=allowed, today=day)
        for secret in (*MEMBERS, TENANT, OTHER, "Private", "author_id", "learner_id", "card_id",
                       "request_id", "score", "stage", "helpful", "feedback"):
            self.assertNotIn(secret, str(data))
        self.assertEqual(data["day"], day)
        self.assertEqual((data["start"], data["end"], data["chapter"]), relay.week(day))
        self.assertEqual(set(data["previous"]), {"start", "end", "chapter", "complete"})
        self.assertEqual(set(data["team"]), {"published", "writers", "readers", "practiced", "complete"})
        self.assertEqual("mine" in data, who is not None)
        if who is not None:
            self.assertEqual(set(data["mine"]), {"published", "practiced", "guide"})
        keys = {"topic", "shared"}
        if who is not None:
            keys.update(("own", "peers", "pending", "checked"))
        for row in data["topics"]:
            self.assertEqual(set(row), keys)
        self.assertCountEqual([r["topic"] for r in data["topics"]],
                              [t for t in TOPICS if CHAPTERS[t] == data["chapter"]])
        return data

    async def test_suppress_small_groups_and_reverse_credits(self):
        x, y, z = [await self.post(A, t) for t in FIRST[:3]]
        pending = await self.post(B, FIRST[3], state="pending")
        await self.check(A, x, y, z)
        await self.check(P, x, x, y, z)
        await self.check(Q, x, y, z, stage=0)
        private = await self.board()
        self.assertEqual(private["team"], dict(published=3, writers=False, readers=False,
                                                practiced=None, complete=False))
        self.assertEqual(private["mine"], dict(published=3, practiced=0, guide=False))
        self.assertEqual((await self.board(P))["mine"]["practiced"], 3)
        self.assertTrue(next(t for t in (await self.board(B))["topics"]
                             if t["topic"] == FIRST[3])["pending"])
        staff = await self.board(None)
        self.assertEqual(staff["team"], private["team"])
        # A miss is valid participation. Votes and the author's own checks are not.
        await self.db.execute("""INSERT INTO school_community_interactions
            (tenant_id,learner_id,item_id,post_id,saved,helpful,helpful_since)
            VALUES ($1,$2,$3::uuid::text,$3,true,true,now())""", TENANT, R, x)
        self.assertEqual(await self.board(None), staff)
        await self.check(R, x, stage=0)
        one_author = await self.board()
        self.assertTrue(one_author["mine"]["guide"])
        self.assertTrue(one_author["team"]["readers"])
        self.assertFalse(one_author["team"]["complete"])
        await self.state(pending, "published")
        await self.check(Q, pending)
        both = await self.board(B)
        self.assertEqual(both["team"], dict(published=3, writers=True, readers=True,
                                             practiced=3, complete=True))
        self.assertFalse(both["mine"]["guide"])
        self.assertEqual((await self.board(Q))["mine"]["practiced"], 4)
        self.assertEqual((await self.board(None))["team"], both["team"])
        for state in ("reported", "removed", "withdrawn"):
            await self.state(x, state)
            lost = await self.board()
            self.assertFalse(lost["mine"]["guide"])
            self.assertFalse(lost["team"]["complete"])
            self.assertIsNone(lost["team"]["practiced"])
            await self.state(x, "published")
            self.assertEqual(await self.board(B), both)

    async def test_shanghai_week_bounds_and_previous_week_are_live(self):
        x, y, z = [await self.post(author, topic) for author, topic in zip((A, A, B), FIRST)]
        other = await self.post(B, SECOND[0])
        await self.check(P, x, day=MONDAY)
        await self.check(Q, y, day=TODAY - DAY)
        await self.check(R, z, day=MONDAY - DAY)
        await self.check(R, z, day=MONDAY + 6 * DAY)
        await self.check(R, other)
        self.assertFalse((await self.board(R))["team"]["readers"])
        self.assertEqual((await self.board(R))["mine"]["practiced"], 0)
        self.assertTrue((await self.board(None, day=MONDAY + 6 * DAY))["team"]["complete"])
        following = MONDAY + 7 * DAY
        fresh = await self.board(R, day=following)
        self.assertEqual(fresh["previous"], dict(start=MONDAY, end=MONDAY + 6 * DAY,
                                                chapter=1, complete=True))
        self.assertEqual(fresh["mine"]["practiced"], 0)
        self.assertEqual(fresh["team"]["published"], 1)
        await self.state(z, "withdrawn")
        self.assertFalse((await self.board(None, day=following))["previous"]["complete"])

    async def test_active_roster_scopes_readers_authors_and_tokens(self):
        ghost, teacher, guest = (str(uuid4()) for _ in range(3))
        await issue_token(self.db, OTHER, ghost, "student", 1)
        await issue_token(self.db, TENANT, teacher, "teacher", 1)
        x, y, z = [await self.post(author, topic) for author, topic in zip((A, A, B), FIRST)]
        for user in (P, Q, R, ghost, teacher, guest):
            await self.check(user, x, y, z)
        self.assertTrue((await self.board())["mine"]["guide"])
        self.assertIsNone((await self.board(allowed=[A, B, P, Q]))["team"]["practiced"])
        self.assertEqual((await self.board(None, allowed=[]))["team"]["published"], 0)
        # A valid token cannot resurrect an inactive profile.
        await issue_token(self.db, TENANT, R, "student", 1)
        await self.db.execute("""INSERT INTO school_accounts
            (tenant_id,learner_id,login_name,pass_key,salt,active)
            VALUES($1,$2,'demo','','',false)""", TENANT, R)
        self.assertFalse((await self.board())["mine"]["guide"])
        await issue_token(self.db, TENANT, guest, "student", 1)
        self.assertTrue((await self.board())["team"]["complete"])
        await self.db.execute("UPDATE school_tokens SET expires_at=now() WHERE subject_id=$1", guest)
        self.assertFalse((await self.board())["team"]["readers"])
        await self.db.execute("UPDATE school_accounts SET active=true WHERE learner_id=$1", R)
        self.assertTrue((await self.board())["team"]["complete"])
        await self.db.execute("""INSERT INTO school_accounts
            (tenant_id,learner_id,login_name,pass_key,salt,active)
            VALUES($1,$2,'demo2','','',false)""", TENANT, B)
        left = await self.board()
        self.assertEqual(left["team"], dict(published=2, writers=False, readers=True,
                                             practiced=2, complete=False))
        await self.absent(P, FIRST[2])

    async def test_ineligible_student_cannot_read_class_summary(self):
        async def denied(user, allowed=None):
            with self.assertRaises(HTTPException) as caught:
                await relay.read(self.db, TENANT, user, allowed=allowed, today=TODAY)
            self.assertEqual(caught.exception.status_code, 403)

        await self.post(A, FIRST[0])
        await denied(P, allowed=[A, B])
        guest = str(uuid4())
        await denied(guest)
        await issue_token(self.db, TENANT, guest, "student", 1)
        self.assertEqual((await self.board(guest))["team"]["published"], 1)
        await self.db.execute("UPDATE school_tokens SET expires_at=now() WHERE subject_id=$1", guest)
        await denied(guest)
        await issue_token(self.db, TENANT, P, "student", 1)
        await self.db.execute("""INSERT INTO school_accounts
            (tenant_id,learner_id,login_name,pass_key,salt,active)
            VALUES($1,$2,'disabled','','',false)""", TENANT, P)
        await denied(P)
        self.assertEqual((await self.board(None))["team"]["published"], 1)

    async def test_matching_card_and_user_ids_do_not_join_across_tenants(self):
        for user in MEMBERS:
            await save_snapshot(self.db, OTHER, user, dict(records=[], topics=[]))
        key = await self.post(A, FIRST[0])
        await self.post(B, FIRST[1], tenant=OTHER, key=key)
        for user in (P, Q, R):
            await self.check(user, key, tenant=OTHER)
        local, other = await self.board(), await self.board(B, tenant=OTHER)
        self.assertFalse(local["team"]["readers"])
        self.assertFalse(local["mine"]["guide"])
        self.assertTrue(other["mine"]["guide"])
        self.assertEqual(other["team"]["practiced"], 1)
        await self.absent(P, FIRST[1])
        await self.state(key, "withdrawn")
        self.assertEqual(await self.board(B, tenant=OTHER), other)

    async def absent(self, user, topic, **kwargs):
        with self.assertRaises(HTTPException) as caught:
            await relay.cards(self.db, TENANT, user, topic, today=TODAY, **kwargs)
        self.assertEqual(caught.exception.status_code, 404)

    async def test_relay_deck_bypasses_general_feed_limit_but_not_moderation(self):
        old = await self.post(A, FIRST[0])
        await self.post(P, FIRST[0])
        await self.post(B, SECOND[0])
        await self.post(str(uuid4()), FIRST[0])
        await self.post(B, FIRST[0], state="pending")
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic,state,created_at)
            SELECT $1,gen_random_uuid(),$2,gen_random_uuid(),int4send(i),'flashcard',
                   'Synthetic ' || i,'Example',$3,'published','2026-12-01'
            FROM generate_series(1,$4::int) AS i""", TENANT, B, FIRST[1], CARD_LIMIT + 1)
        await self.db.execute("""INSERT INTO school_community_interactions
            (tenant_id,learner_id,item_id,post_id,saved,helpful,helpful_since)
            VALUES ($1,$2,$3::uuid::text,$3,false,true,now())""", TENANT, P, old)
        row = next(r for r in (await self.board(P))["topics"] if r["topic"] == FIRST[0])
        self.assertEqual(row, dict(topic=FIRST[0], shared=2, own=True, peers=1, checked=False, pending=False))
        async with self.db.transaction(isolation="repeatable_read", readonly=True):
            deck = await relay.cards(self.db, TENANT, P, FIRST[0], today=TODAY)
            full = await relay.cards(self.db, TENANT, P, FIRST[1], today=TODAY)
        self.assertEqual(deck["kind"], "relay")
        self.assertEqual(deck["cards"], [dict(id=str(old), title="Private front", body="Private back",
                                              topic=FIRST[0], starter=False, saved=False, helpful=True)])
        self.assertEqual(len(full["cards"]), 8)
        self.assertEqual(len({c["id"] for c in full["cards"]}), 8)
        self.assertTrue(all(c["topic"] == FIRST[1] for c in full["cards"]))
        await self.absent(P, SECOND[0])
        await self.absent(P, "not-a-topic")
        await self.absent(P, FIRST[0], allowed=[A])
        await self.absent(P, FIRST[0], allowed=[P])
        await self.state(old, "reported")
        await self.absent(P, FIRST[0])

    async def test_shanghai_day_excludes_posts_created_after_cutoff(self):
        old = await self.post(A, FIRST[0])
        await self.check(P, old)
        later = await self.post(A, FIRST[0])
        boundary = await self.post(B, FIRST[1])
        await self.db.execute("""UPDATE school_community_posts SET created_at =
            CASE WHEN id=$1 THEN '2026-12-17 16:00:00+00'::timestamptz
                 ELSE '2026-12-17 15:59:59+00'::timestamptz END WHERE id IN ($1,$2)""", later, boundary)
        await self.check(P, boundary, day=TODAY - DAY)
        data = await self.board(P)
        counts = {r["topic"]: r["peers"] for r in data["topics"]}
        self.assertEqual((counts[FIRST[0]], counts[FIRST[1]]), (1, 1))
        self.assertEqual(data["mine"]["practiced"], 1)
        deck = await relay.cards(self.db, TENANT, P, FIRST[0], today=TODAY)
        self.assertEqual([c["id"] for c in deck["cards"]], [str(old)])
        tomorrow = await relay.cards(self.db, TENANT, P, FIRST[0], today=TODAY + DAY)
        self.assertCountEqual([c["id"] for c in tomorrow["cards"]], [str(old), str(later)])
