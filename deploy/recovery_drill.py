"""Run a PostgreSQL logical recovery drill on synthetic data in two new databases.

Run from the project root with python -m deploy.recovery_drill. Set
RESTORE_TEST_ADMIN_URL to a *test* cluster account with CREATEDB/CREATEROLE.
Requires pg_dump and pg_restore matching the PostgreSQL server major on PATH.
"""
import asyncio
from datetime import timedelta
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from time import monotonic
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from urllib.parse import unquote, urlsplit
from uuid import UUID, uuid4

import asyncpg

import card_drafts
import chapter_run
import community
import daily_path
import daily_items
import daily_quick
import diagnostics
import feedback_reads
import homework_edits
import followups
import learning_impact
import network_run
import quick_checks
import recall
import study_growth
from revision import save_snapshot
from student_accounts import account_slot
from production_store import SCHEMA_VERSION, import_questions, migrate
from production_api import submit, Submission
from production_bank import trusted_topic_refs
from student_memory_exchange import apply_batch, memory_context, project_examiner, project_tracker
from deploy.failure_drill import disconnect_claimed_worker, voice_without_redis


def tool(name, options, environment):
    result = subprocess.run([name, *options], env=environment, capture_output=True, timeout=90)
    if result.returncode:
        raise RuntimeError(f"{name} failed (exit {result.returncode})")


async def fingerprint(conn):
    tables = await conn.fetch("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
    digest = hashlib.sha256()
    counts = {}
    for row in tables:
        name = row["tablename"]
        if not name.startswith("school_") or not name.replace("_", "").isalpha():
            raise RuntimeError("Unexpected table in drill database")
        records = await conn.fetch(f"SELECT to_jsonb(t)::text AS body FROM {name} t ORDER BY 1")
        digest.update(name.encode())
        counts[name] = len(records)
        for record in records:
            digest.update(record["body"].encode())
    return counts, digest.digest()


SHARING_TABLES = ("school_community_posts", "school_community_interactions", "school_question_ratings",
                  "school_card_checks", "school_peer_checkpoints", "school_relay_lessons",
                  "school_card_drafts")
CHECKPOINT_QUESTION = "9618_w22_13_q9"
DAILY_TABLES = ("school_daily_paths", "school_daily_checks")
TIMED_UPDATES = {
    "school_timed_sessions": {"status", "revision", "position", "closed_at"},
    "school_timed_items": {"answer", "flagged"},
    "school_timed_marks": set(),
}
ASSESSMENT_UPDATES = {
    **TIMED_UPDATES,
    "school_network_checks": set(),
    "school_quick_checks": {"cancelled_at", "answered_at", "correct", "answer_digest", "answer_request_id"},
}


async def exercise_drafts(conn, api_role, worker_role, tenant, learner, previous=None):
    """A recovered private draft can be edited. Used IDs cannot revive erased text."""
    async with conn.transaction(isolation="read_committed"):
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
            SELECT has_table_privilege('school_card_drafts','UPDATE,DELETE,TRUNCATE,TRIGGER')
                OR has_any_column_privilege('school_card_drafts','REFERENCES')
                OR has_any_column_privilege($1::name,'school_card_drafts','SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege($1::name,'school_card_drafts','DELETE,TRUNCATE,TRIGGER')
            """, worker_role):
            raise RuntimeError("API or grading worker has excessive draft privileges")
        columns = await conn.fetch("""SELECT attname FROM pg_attribute
            WHERE attrelid='school_card_drafts'::regclass AND attnum>0 AND NOT attisdropped
               AND has_column_privilege(attrelid,attnum,'UPDATE')""")
        if {col["attname"] for col in columns} != {
                "revision","state","topic","title","body","submit_request_id","updated_at","parent_id"}:
            raise RuntimeError("Draft ownership or update privileges differ")
        if previous is None:
            active, discarded, sent = uuid4(), uuid4(), uuid4()
            send = card_drafts.Send(revision=1, topic="Arrays", title="What does an array index identify?",
                                    body="One position in the array.", consent=True, request_id=uuid4())
            partial = card_drafts.Draft(revision=0, topic=send.topic, title=send.title, body="")
            for key in (active, discarded, sent):
                await card_drafts.save(conn, tenant, learner, key, partial)
            await card_drafts.discard(conn, tenant, learner, discarded, 1)
            result = await card_drafts.submit(conn, tenant, learner, sent, send)
        else:
            active, discarded, sent, send, result = previous
            await card_drafts.discard(conn, tenant, learner, discarded, 1)
            replay = await card_drafts.submit(conn, tenant, learner, sent, send)
            if replay["id"] != result["id"]:
                raise RuntimeError("Duplicate post after draft submission replay")
        records = await conn.fetch("""SELECT draft_id,state,topic,title,body,submit_request_id
            FROM school_card_drafts WHERE tenant_id=$1 AND learner_id=$2""", tenant, learner)
        if {row["draft_id"]: tuple(row)[1:] for row in records} != {
                active: ("active", send.topic, send.title, "", None),
                discarded: ("discarded", "", "", "", None),
                sent: ("submitted", "", "", "", send.request_id)}:
            raise RuntimeError("Draft contents or terminal receipts differ")
        posts = await conn.fetch("""SELECT id::text,state,request_id FROM school_community_posts
            WHERE tenant_id=$1 AND author_id=$2""", tenant, learner)
        if [tuple(row) for row in posts] != [(result["id"], "pending", send.request_id)]:
            raise RuntimeError("Draft submission did not yield exactly one pending post")
        if previous:
            edit = card_drafts.Draft(revision=1, topic=send.topic, title=send.title, body="A position.")
            await card_drafts.save(conn, tenant, learner, active, edit)
            if not await conn.fetchval("""SELECT revision=2 AND body=$4 FROM school_card_drafts
                    WHERE tenant_id=$1 AND learner_id=$2 AND draft_id=$3 AND state='active'""",
                    tenant, learner, active, edit.body):
                raise RuntimeError("Recovered draft could not be edited")
        return active, discarded, sent, send, result


async def exercise_revisions(conn, api_role, tenant, previous=None):
    """Recover a returned post, its submitted correction and another unfinished revision."""
    async with conn.transaction(isolation="read_committed"):
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""SELECT has_column_privilege(
                'school_community_posts','parent_id','UPDATE,REFERENCES')"""):
            raise RuntimeError("API can relink submitted work")
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        reason = "Show the calculation."
        if previous is None:
            author, teacher = str(uuid4()), str(uuid4())
            sent, active = uuid4(), uuid4()
            source = community.Contribution(kind="flashcard", topic="数制与单位",
                title="How many bits are in three bytes?", body="24 bits.", request_id=uuid4())
            parent = UUID((await community._submit(conn, tenant, author, source))["id"])
            await community._moderate(request, conn, tenant, teacher, parent,
                                      community.Review(action="reject", revision=1, reason=reason))
            fields = dict(topic=source.topic, title=source.title, body="3 × 8 = 24 bits.", parent_id=parent)
            await card_drafts.save(conn, tenant, author, sent, card_drafts.Draft(revision=0, **fields))
            send = card_drafts.Send(revision=1, request_id=uuid4(), consent=True, **fields)
            child = UUID((await card_drafts.submit(conn, tenant, author, sent, send))["id"])
            await community._moderate(request, conn, tenant, teacher, child,
                community.Review(action="reject", revision=1, reason="Explain the factor of eight."))
            partial = card_drafts.Draft(revision=0, topic=source.topic, title=source.title,
                                        body="One byte stores eight bits.", parent_id=child)
            await card_drafts.save(conn, tenant, author, active, partial)
        else:
            author, sent, active, send, parent, child = previous
            replay = await card_drafts.submit(conn, tenant, author, sent, send)
            if UUID(replay["id"]) != child:
                raise RuntimeError("Recovered correction replay produced a different post")
        rows = await conn.fetch("""SELECT id,parent_id,review_note FROM school_community_posts
            WHERE tenant_id=$1 AND author_id=$2 AND state='rejected'""", tenant, author)
        if {r["id"]: (r["parent_id"], r["review_note"]) for r in rows} != {
                parent: (None, reason), child: (parent, "Explain the factor of eight.")}:
            raise RuntimeError("Missing submission links or review notes")
        drafts = await conn.fetch("""SELECT draft_id,parent_id,state FROM school_card_drafts
            WHERE tenant_id=$1 AND learner_id=$2""", tenant, author)
        if {r["draft_id"]: (r["parent_id"], r["state"]) for r in drafts} != {
                sent: (None, "submitted"), active: (child, "active")}:
            raise RuntimeError("Missing draft link or uncleared submission receipt")
        if previous:
            final = card_drafts.Send(revision=1, request_id=uuid4(), consent=True,
                parent_id=child, topic=send.topic, title=send.title,
                body="One byte stores eight bits. Three bytes store 3 × 8 = 24 bits.")
            result = await card_drafts.submit(conn, tenant, author, active, final)
            if not await conn.fetchval("""SELECT state='pending' AND parent_id=$4
                FROM school_community_posts WHERE tenant_id=$1 AND author_id=$2 AND id=$3""",
                tenant, author, UUID(result["id"]), child):
                raise RuntimeError("Unable to submit the next revision after recovery")
        return author, sent, active, send, parent, child


async def exercise_lessons(conn, api_role, worker_role, tenant, previous=None):
    """Verify ordered selections and withdrawals survive dump and restricted replay."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
            SELECT has_any_column_privilege('school_relay_lessons','UPDATE,REFERENCES')
                OR has_table_privilege('school_relay_lessons','DELETE,TRUNCATE,TRIGGER')
                OR has_any_column_privilege($1::name,'school_relay_lessons','SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege($1::name,'school_relay_lessons','DELETE,TRUNCATE,TRIGGER')
            """, worker_role):
            raise RuntimeError("The API must append only and grading must have no access to lessons")
        requests = previous or [uuid4(), uuid4()]
        cards = ["ch1-10", "ch1-02", "ch1-07"]
        insert = """INSERT INTO school_relay_lessons
            (tenant_id,week_start,revision,request_id,card_ids)
            VALUES ($1,date '2026-12-14',$2,$3,$4)
            ON CONFLICT DO NOTHING RETURNING revision"""
        for revision, selection in enumerate((cards, []), 1):
            result = await conn.fetchval(insert, tenant, revision, requests[revision-1], selection)
            if result != (revision if previous is None else None):
                raise RuntimeError("Restored lesson replay changed history")
        rows = await conn.fetch("""SELECT request_id, card_ids FROM school_relay_lessons
            WHERE tenant_id=$1 AND week_start=date '2026-12-14' ORDER BY revision""", tenant)
        if [tuple(row) for row in rows] != [(requests[0], cards), (requests[1], [])]:
            raise RuntimeError("Lesson card order or withdrawal missing")
        if previous and await conn.fetchval(insert, tenant, 3, uuid4(), cards[::-1]) != 3:
            raise RuntimeError("Restored lesson cannot be republished")
        return requests


async def exercise_sharing(conn, api_role, worker_role, tenant, learner, prior=None):
    """Run the application queries with deploy/grants.sql, before and after pg_restore."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if not await conn.fetchval("""
            SELECT current_user=$1 AND NOT rolsuper
               AND NOT has_column_privilege('school_community_posts','author_id','UPDATE')
               AND NOT has_any_column_privilege('school_card_checks','UPDATE')
               AND NOT has_table_privilege('school_card_checks','DELETE')
               AND NOT has_any_column_privilege('school_peer_checkpoints','UPDATE,REFERENCES')
               AND NOT has_table_privilege('school_peer_checkpoints','DELETE,TRUNCATE,TRIGGER')
            FROM pg_roles WHERE rolname=current_user""", api_role):
            raise RuntimeError("Unexpected API permissions for student contributions")
        for table in SHARING_TABLES + DAILY_TABLES + ("school_followups",):
            if await conn.fetchval("""
                SELECT has_any_column_privilege($1::name,$2::text,'SELECT,INSERT,UPDATE')
                    OR has_table_privilege($1::name,$2::text,'DELETE')""", worker_role, table):
                raise RuntimeError("Grading worker has access to private student activity")

        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        if prior is None:
            author, teacher = str(uuid4()), str(uuid4())
            post = community.Contribution(kind="flashcard", title="Bits per byte?", topic="数制与单位",
                                          body="Eight bits.", request_id=uuid4())
            saved = await community._submit(conn, tenant, author, post)
            item = saved["id"]
            await community._moderate(request, conn, tenant, teacher, UUID(item),
                                      community.Review(action="approve", revision=1))
            for action in ("save", "helpful"):
                await community._interact(conn, tenant, learner, item,
                                          community.Interaction(action=action, active=True))
            check = study_growth.SelfCheck(request_id=uuid4(), known=True)
            receipt = await study_growth._check(conn, tenant, learner, item, check)
            if not receipt["mastered"] or receipt["xp_awarded"] != 2:
                raise RuntimeError("Synthetic flashcard check was not credited")
        else:
            author, teacher, post, item, check, receipt = prior
            saved = await community._submit(conn, tenant, author, post)
            if saved["id"] != item or saved["status"] != "published":
                raise RuntimeError("Restored contribution request was not replayed")
            if await study_growth._check(conn, tenant, learner, item, check) != receipt:
                raise RuntimeError("Restored flashcard receipt changed on retry")

        # Exercise the exact composite receipt key under the restricted API
        # role. Restoring and replaying the start must keep its original time.
        inserted = await conn.fetchval("""INSERT INTO school_peer_checkpoints
            (tenant_id,learner_id,week_start,topic,question_id,card_request_id)
            SELECT tenant_id,learner_id,date_trunc('week',checked_on::timestamp)::date,$4,$5,request_id
              FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3
            ON CONFLICT DO NOTHING RETURNING started_at""",
            tenant, learner, check.request_id, post.topic, CHECKPOINT_QUESTION)
        anchored = await conn.fetchval("""SELECT started_at FROM school_peer_checkpoints
            WHERE tenant_id=$1 AND learner_id=$2 AND card_request_id=$3 AND topic=$4 AND question_id=$5""",
            tenant, learner, check.request_id, post.topic, CHECKPOINT_QUESTION)
        if (anchored is None or (prior is None and inserted != anchored)
                or (prior is not None and inserted is not None)
                or await conn.fetchval("SELECT count(*) FROM school_peer_checkpoints") != 1):
            raise RuntimeError("Peer checkpoint is missing or duplicated")

        activity = await study_growth._read(conn, tenant, learner)
        card = next((c for c in activity["cards"] if c["id"] == item), None)
        author_stats = await community._summary(conn, tenant, author)
        if (not card or not card["saved"] or not card["helpful"] or not card["mastered"]
                or card["due_at"] != receipt["due_at"] or activity["reviewed"] != 1
                or author_stats["reputation"] != 12
                or await conn.fetchval("SELECT count(*) FROM school_card_checks") != 1):
            raise RuntimeError("Published flashcard, vote or learner progress differs")
        if prior is None:
            return author, teacher, post, item, check, receipt

        # An identical initial fingerprint alone does not validate restored
        # sequence state, role grants or subsequent updates under row locks.
        await community._moderate(request, conn, tenant, teacher, UUID(item),
                                  community.Review(action="feature", revision=card["revision"]))
        await community._interact(conn, tenant, learner, item,
                                  community.Interaction(action="helpful", active=False))
        await study_growth._check(conn, tenant, learner, item,
                                  study_growth.SelfCheck(request_id=uuid4(), known=False))
        latest = await study_growth._read(conn, tenant, learner)
        updated = next(c for c in latest["cards"] if c["id"] == item)
        if (not updated["featured"] or updated["helpful"] or updated["mastered"]
                or not updated["due"] or not updated["saved"]
                or await conn.fetchval("SELECT helpful_since FROM school_community_interactions "
                                       "WHERE tenant_id=$1 AND learner_id=$2 AND item_id=$3",
                                       tenant, learner, item) is not None
                or (await community._summary(conn, tenant, author))["reputation"] != 30
                or not await conn.fetchval("SELECT count(*)=2 AND count(DISTINCT seq)=2 FROM school_card_checks")):
            raise RuntimeError("Restored sharing data cannot be updated correctly")


async def exercise_chapter(conn, api_role, worker_role, tenant, learner, prior=None):
    """Recover both a passed step and a replacement after a pair of mistakes."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
                SELECT has_any_column_privilege('school_chapter_checks','UPDATE,REFERENCES')
                    OR has_table_privilege('school_chapter_checks','DELETE,TRUNCATE,TRIGGER')
                    OR has_any_column_privilege($1::name,'school_chapter_checks','SELECT,INSERT,UPDATE,REFERENCES')
                    OR has_table_privilege($1::name,'school_chapter_checks','DELETE,TRUNCATE,TRIGGER')
                """, worker_role):
            raise RuntimeError("Unexpected permission to change or read chapter practice")

        async def current():
            view = await chapter_run._read(conn,tenant,learner,unit=1)
            return view["current"]

        async def submit_step(step,tries,answer):
            body = chapter_run.Check(unit=1,step=step,tries=tries,answer=answer,request_id=uuid4())
            receipt = await chapter_run._check(conn,tenant,learner,body)
            return body, receipt

        if prior is None:
            first = chapter_run.item_for(tenant,learner,1,0)
            second = chapter_run.item_for(tenant,learner,1,1)
            # Preserve the required width, changing only the leading digit.
            wrong = ("1" if second.answer[0]=="0" else "0") + second.answer[1:]
            checks = [await submit_step(0,0,first.answer),
                      await submit_step(1,0,wrong), await submit_step(1,1,wrong)]
            if ([r["correct"] for _,r in checks] != [True,False,False]
                    or not checks[1][1]["hint"] or not checks[2][1]["worked"]):
                raise RuntimeError("Unexpected chapter guidance after incorrect answers")
            state = await current()
            if (state["step"] != 1 or state["tries"] != 2 or state["variant"] == 0
                    or state["prompt"] == second.prompt):
                raise RuntimeError("Incorrect chapter step or missing replacement")
            return checks, state

        checks, state = prior
        if await current() != state:
            raise RuntimeError("Restored chapter replacement differs")
        for body,receipt in checks:
            if await chapter_run._check(conn,tenant,learner,body) != receipt:
                raise RuntimeError("Replaying a chapter check returned a different receipt")
        if await conn.fetchval("SELECT count(*) FROM school_chapter_checks WHERE tenant_id=$1",tenant) != 3:
            raise RuntimeError("Duplicate chapter checks on replay")
        fresh = chapter_run.item_for(tenant,learner,1,1,state["variant"])
        _, receipt = await submit_step(1,2,fresh.answer)
        if not receipt["correct"] or (await current())["step"] != 2:
            raise RuntimeError("Recovered chapter practice cannot progress")


async def exercise_network(conn, api_role, tenant, learner, prior=None):
    """Recover Chapter 2 variant selection, feedback, replay and continued work."""
    async with conn.transaction(isolation="read_committed"):
        await conn.execute("SET LOCAL ROLE " + api_role)

        async def submit(step, tries, correct):
            rows = await network_run._latest(conn, tenant, learner)
            item, _, _ = network_run._question(tenant, learner, rows, 1, step)
            answer = item.key if correct else (item.key + 1) % len(item.options)
            body = network_run.Check(unit=1, step=step, tries=tries, answer=answer, request_id=uuid4())
            return body, await network_run._check(conn, tenant, learner, body)

        async def view():
            return await network_run._read(conn, tenant, learner, unit=1)

        if prior is None:
            checks = [await submit(0, 0, True), await submit(1, 0, False)]
            retry = (await view())["current"]
            checks.append(await submit(1, 1, False))
            saved = await view()
            current = saved["current"]
            if (saved["completed"] != 1 or not retry["hint"] or not checks[2][1]["changed"]
                    or current["step"] != 1 or current["tries"] != 2
                    or current["prompt"] == retry["prompt"] or current.get("worked")):
                raise RuntimeError("Chapter 2 replacement or private feedback differs")
            return checks, saved

        checks, saved = prior
        if await view() != saved:
            raise RuntimeError("Chapter 2 progress or option order changed after recovery")
        for body, receipt in checks:
            if await network_run._check(conn, tenant, learner, body) != receipt:
                raise RuntimeError("Chapter 2 receipt changed on replay")
        count = await conn.fetchval("""SELECT count(*) FROM school_network_checks
            WHERE tenant_id=$1 AND learner_id=$2""", tenant, learner)
        if count != len(checks):
            raise RuntimeError("Duplicate Chapter 2 receipts on replay")
        _, receipt = await submit(1, 2, True)
        if not receipt["correct"] or (await view())["current"]["step"] != 2:
            raise RuntimeError("Recovered Chapter 2 practice cannot progress")


async def exercise_homework_review(conn, api_role, worker_role, learner, question, previous=None):
    """Replay a frozen daily prompt, an edited submission and a private flag after restore."""
    if previous is None:
        tenant,attempt,request = str(uuid4()),uuid4(),uuid4()
        await save_snapshot(conn,tenant,learner,dict(records=[],topics=[]))
    else:
        tenant,attempt,request,edited,flagged,body,receipt = previous
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        await check_update_scope(conn,worker_role,"school_homework_edits",set())
        await check_update_scope(conn,worker_role,"school_question_flags",set(),deletable=True)
        day = await conn.fetchval(daily_path.TODAY_SQL)
        start = daily_quick.BASE + 13
        if previous is None:
            await conn.execute("""INSERT INTO school_followups
                (tenant_id,teacher_id,learner_id,question_id,id,request_id,created_at)
                VALUES($1,'synthetic',$2,$3,$4,$5,now()-interval '1 minute')""",
                tenant,learner,question,uuid4(),uuid4())
            await conn.execute("""INSERT INTO school_attempts
                (id,tenant_id,learner_id,question_id,request_id,answer)
                VALUES($1,$2,$3,$4,$5,'synthetic original')""",attempt,tenant,learner,question,uuid4())
            await conn.execute("""INSERT INTO school_daily_paths
                (tenant_id,learner_id,day,topics,reasons,start_variants)
                VALUES($1,$2,$3,$4,'{"Homework review",Example,Example}',$5)""",
                tenant,learner,day,list(daily_items.TOPICS[:3]),[start,0,0])
        async def edit(revision,key,text):
            payload = homework_edits.Edit(attempt_id=attempt,revision=revision,request_id=key,answer=text)
            result = await homework_edits._save(conn, SimpleNamespace(), tenant, learner, payload)
            if result["answer_revision"] != revision+1:
                raise RuntimeError("Unexpected homework edit revision")
        await edit(0,request,"synthetic edit")
        changed = await conn.fetchval("""SELECT created_at FROM school_homework_edits
            WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",tenant,learner,request)
        marked = await conn.fetchval("""INSERT INTO school_question_flags
            (tenant_id,learner_id,question_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING created_at""",
            tenant,learner,question)
        path = await daily_path._read(conn,tenant,learner,quick=True)
        item = daily_path.item_for(tenant,learner,day,daily_items.TOPICS[0],start)
        if (path["steps"][0].get("start_variant") != start or path["steps"][0]["prompt"] != item.prompt):
            raise RuntimeError("Targeted daily variant or question differs")
        if previous is None:
            if not changed or not marked:
                raise RuntimeError("Synthetic homework edit or flag missing")
            body = daily_path.Check(day=day,index=0,topic=daily_items.TOPICS[0],tries=0,quick=True,
                                    start_variant=start,request_id=uuid4(),answer=item.answer)
            receipt = await daily_path._check(conn,tenant,learner,body)
            if not receipt["correct"] or receipt["path"]["completed"] != 1:
                raise RuntimeError("Daily homework item could not be completed")
            return tenant,attempt,request,changed,marked,body,receipt
        if (path != receipt["path"] or await daily_path._check(conn,tenant,learner,body) != receipt
                or await conn.fetchval("SELECT count(*) FROM school_daily_checks WHERE tenant_id=$1",tenant)!=1):
            raise RuntimeError("Restored targeted daily check differs on replay")
        rows = await conn.fetch("""SELECT a.answer,e.answer,e.request_id,e.created_at,f.created_at
            FROM school_attempts a
            JOIN school_homework_edits e ON a.tenant_id=e.tenant_id AND a.learner_id=e.learner_id AND a.id=e.attempt_id
            JOIN school_question_flags f USING (question_id)
            WHERE a.tenant_id=$1 AND a.learner_id=$2 AND a.id=$3
              AND f.tenant_id=a.tenant_id AND f.learner_id=a.learner_id AND e.revision=1""",tenant,learner,attempt)
        if changed!=edited or marked or len(rows)!=1 or tuple(rows[0])!=("synthetic original","synthetic edit",request,edited,flagged):
            raise RuntimeError("Restored homework edits or flags changed")
        await edit(1,uuid4(),"second synthetic edit")
        deleted = await conn.fetchval("""DELETE FROM school_question_flags
            WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3 RETURNING true""",tenant,learner,question)
        if not deleted:
            raise RuntimeError("Unable to clear a restored private flag")


async def exercise_daily(conn, api_role, worker_role, tenant, learner, prior=None):
    """Persist step 1, then verify replay and progression from the restored plan."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        for table in DAILY_TABLES:
            if await conn.fetchval("""
                SELECT has_any_column_privilege($1::text,'UPDATE,REFERENCES')
                    OR has_table_privilege($1::text,'DELETE,TRUNCATE,TRIGGER')
                    OR has_any_column_privilege($2::name,$1::text,'SELECT,INSERT,UPDATE,REFERENCES')
                    OR has_table_privilege($2::name,$1::text,'DELETE,TRUNCATE,TRIGGER')""", table, worker_role):
                raise RuntimeError("Unexpected permission to change or read daily practice")

        plan = await daily_path._read(conn, tenant, learner)
        if prior is not None:
            original, receipt = prior
            if plan != receipt["path"]:
                raise RuntimeError("Restored daily plan or next step differs")
            if await daily_path._check(conn, tenant, learner, original) != receipt:
                raise RuntimeError("Daily receipt replay changed after recovery")
            if await conn.fetchval("SELECT count(*) FROM school_daily_checks WHERE tenant_id=$1",tenant) != 1:
                raise RuntimeError("Duplicate daily answer on replay")

        index = 0 if prior is None else 1
        step = plan["steps"][index]
        if plan["completed"] != index or step["status"] != "next":
            raise RuntimeError("Unexpected daily step")
        item = daily_path.item_for(tenant, learner, plan["day"], step["topic"])
        body = daily_path.Check(day=plan["day"], index=index, topic=step["topic"], tries=0,
                                request_id=uuid4(), answer=item.answer)
        result = await daily_path._check(conn, tenant, learner, body)
        growth = await study_growth._read(conn, tenant, learner)
        # The only rewarded activity in this fixture is one card and the daily steps.
        if (not result["correct"] or result["path"]["completed"] != index+1
                or growth["xp"] != 2 + 3*(index+1)
                or await conn.fetchval("SELECT count(*) FROM school_daily_paths WHERE tenant_id=$1",tenant) != 1
                or await conn.fetchval("SELECT count(*) FROM school_daily_checks WHERE tenant_id=$1",tenant) != index+1):
            raise RuntimeError("Unexpected daily completion or XP after answer")
        return body, result


async def exercise_guides(conn, api_role, learner, prior=None):
    """Replay two narrowly matched mistakes, then correct each in the restored copy.

    Use a separate class with the same learner identifier. Its fresh daily path
    starts in the first topic. Pick a seed giving the same units exercise there.
    """
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if prior is None:
            day = await conn.fetchval(daily_path.TODAY_SQL)
            topic = chapter_run.TOPICS[0]
            for _ in range(128):
                tenant = str(uuid4())
                if daily_path.item_for(tenant,learner,day,topic).unit=="bytes":
                    break
            else:
                raise RuntimeError("Cannot prepare synthetic units exercise")
            chapter = chapter_run.Check(unit=1,step=0,tries=0,request_id=uuid4(),answer="0")
            daily = daily_path.Check(day=day,index=0,topic=topic,tries=0,request_id=uuid4(),answer="0")
        else:
            tenant,chapter,daily,previous = prior

        checks = await chapter_run._check(conn,tenant,learner,chapter), await daily_path._check(conn,tenant,learner,daily)
        if prior is not None and checks != previous:
            raise RuntimeError("Replayed guide changed after restoration")
        current = (await chapter_run._read(conn,tenant,learner,unit=1))["current"]
        today = (await daily_path._read(conn,tenant,learner))["steps"][0]
        guided = await daily_path._read(conn,tenant,learner,guided=True)
        if (guided["steps"][0]!=today or checks[1]["path"]["steps"][0]!=today
                or guided["guide"][0]["topic"]!=today["topic"]):
            raise RuntimeError("Daily mistake feedback displaced daily chapter links")
        for table, receipt, item in zip(("school_chapter_checks","school_daily_checks"),checks,(current,today)):
            guide = receipt.get("guide")
            if (receipt["correct"] or not guide or guide.get("code")!="same_prefix"
                    or not {"title","tip","prompt","options","key","why"} <= guide.keys()
                    or item.get("guide")!=guide or not item["hint"] or item["tries"]!=1):
                raise RuntimeError("Missing or inconsistent feedback for units mismatch")
            saved = await conn.fetch("SELECT guide_code FROM "+table+" WHERE tenant_id=$1",tenant)
            if len(saved)!=1 or saved[0]["guide_code"]!="same_prefix":
                raise RuntimeError("Unexpected number or type of guide receipts")
        if prior is None:
            return tenant,chapter,daily,checks

        chapter_answer = chapter_run.item_for(tenant,learner,1,0).answer
        daily_answer = daily_path.item_for(tenant,learner,daily.day,daily.topic).answer
        for api, body, answer, original in ((chapter_run,chapter,chapter_answer,checks[0]),
                                             (daily_path,daily,daily_answer,checks[1])):
            correction = body.model_copy(update=dict(request_id=uuid4(),tries=1,answer=answer))
            verdict = await api._check(conn,tenant,learner,correction)
            if not verdict["correct"] or "guide" in verdict:
                raise RuntimeError("A correction re-used a previous diagnosis")
            if await api._check(conn,tenant,learner,body) != original:
                raise RuntimeError("Correction changed an earlier receipt")
        corrected = await chapter_run._read(conn,tenant,learner,unit=1)
        reminder = {k:checks[0]["guide"][k] for k in ("code","title","why")}
        if corrected["steps"][0].get("reminder")!=reminder:
            raise RuntimeError("Missing chapter reminder after correction")
        for table in ("school_chapter_checks","school_daily_checks"):
            saved = await conn.fetch("SELECT guide_code FROM "+table+" WHERE tenant_id=$1 ORDER BY attempt",tenant)
            if [r["guide_code"] for r in saved]!=["same_prefix",None]:
                raise RuntimeError("Correction changed a previous guide or added a new one")


async def exercise_recall(conn, api_role, worker_role, learner, guides, prior=None):
    """Restore a missed review, then verify a new challenge and all three intervals.

    The guide fixture made the same units error in two activities. Only one
    due item should exist. Advance the SQL calendar in this isolated drill
    process without changing system time or rewriting an old receipt.
    """
    tenant, chapter, daily, _ = guides
    key = tenant, learner
    topic = daily.topic

    def calendar(day):
        return patch.object(recall, "TODAY_SQL", "SELECT DATE '" + day.isoformat() + "'")

    async def schedule(status, stage, due):
        state = await recall._read(conn, *key)
        if len(state["items"]) != 1 or state[status] != 1:
            raise RuntimeError("Repeated wrong answers did not merge into one review")
        row = state["items"][0]
        if ((row["topic"],row["skill"],row["status"],row["stage"]) != (topic,0,status,stage)
                or row["due_on"] != due):
            raise RuntimeError("Unexpected personal review schedule")
        return state

    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
            SELECT has_any_column_privilege('school_recall_checks','UPDATE,REFERENCES')
                OR has_table_privilege('school_recall_checks','DELETE,TRUNCATE,TRIGGER')
                OR has_any_column_privilege($1::name,'school_recall_checks','SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege($1::name,'school_recall_checks','DELETE,TRUNCATE,TRIGGER')
            """, worker_role):
            raise RuntimeError("Excessive access to review receipts")
        first = daily.day + timedelta(days=1)
        retry = first + timedelta(days=1)
        with calendar(first):
            if prior is None:
                await schedule("due", 0, first)
                question = await recall._item(conn, *key, topic, 0)
                body = recall.Check(topic=topic, skill=0, token=question["token"],
                                    request_id=uuid4(), answer="0")
            else:
                body, previous, expected_state = prior
            verdict = await recall._check(conn, *key, body)
            state = await schedule("waiting", 0, retry)
            rows = await conn.fetch("""SELECT source_id,source_day,review_day,stage,correct,guide_code
                 FROM school_recall_checks WHERE tenant_id=$1 AND learner_id=$2""", *key)
            if (verdict["correct"] or len(rows) != 1 or rows[0]["source_id"] not in
                    (daily.request_id, chapter.request_id) or tuple(rows[0])[1:] !=
                    (daily.day, first, 0, False, "same_prefix")):
                raise RuntimeError("Missing or duplicated personal review after a mistake")
            if prior is None:
                return body, verdict, state
            if verdict != previous or state != expected_state:
                raise RuntimeError("Recovered review or queue changed under replay")
        day = retry
        for stage, after in ((1,3), (2,7), (3,None)):
            due = day + timedelta(days=after) if after else None
            with calendar(day):
                await schedule("due", stage-1, day)
                quiz, item, _, variant = await recall._challenge(conn, *key, topic, 0)
                if recall.item_for(*key, topic, 0, day, variant).prompt != quiz["prompt"]:
                    raise RuntimeError("Cannot reconstruct recovered review question")
                corrected = recall.Check(topic=topic, skill=0, token=quiz["token"],
                                         request_id=uuid4(), answer=item.answer)
                result = await recall._check(conn, *key, corrected)
                if (not result["correct"] or result["stage"] != stage
                        or await recall._check(conn, *key, corrected) != result
                        or await recall._check(conn, *key, body) != previous):
                    raise RuntimeError("Failed replay of previous or corrected personal review")
                await schedule("waiting" if due else "kept", stage, due)
            day = due
        if await conn.fetchval("""SELECT count(*) FROM school_recall_checks
                WHERE tenant_id=$1 AND learner_id=$2""", *key) != 4:
            raise RuntimeError("Duplicate personal review after replay")


async def record_mark(conn, tenant, subject, question, score, after=None):
    """Place synthetic teacher marks on unambiguous sides of an endorsement timestamp."""
    aid = uuid4()
    await conn.execute("""INSERT INTO school_attempts
        (id,tenant_id,learner_id,question_id,request_id,answer,created_at)
        VALUES($1,$2,$3,$4,$5,'synthetic private answer',
               coalesce($6::timestamptz+interval '1 second',clock_timestamp()-interval '1 minute'))""",
        aid, tenant, subject, question, uuid4(), after)
    await conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
        VALUES($1,1,$2,'synthetic private feedback','teacher')""", aid, score)


async def seed_teaching(conn, api_role, tenant, learner, question):
    """Create actual history, three eligible pairs, and one open assignment."""
    author, teacher = str(uuid4()), str(uuid4())
    readers = [str(uuid4()) for _ in range(3)]
    profile = dict(records=[dict(provisional=False, items=[
        dict(question_id=question, part="Q1(a)", score="1/2", note="synthetic private note")])],
        topics=[dict(topic="Binary", chapter=1, status="Developing")])
    # Profiles belong to the import role. Student-facing writes use SQL grants only.
    await save_snapshot(conn, tenant, learner, profile)
    for subject in [author, *readers]:
        await save_snapshot(conn, tenant, subject, dict(records=[], topics=[]))
    state = SimpleNamespace()
    request = SimpleNamespace(app=SimpleNamespace(state=state))
    who = dict(tenant_id=tenant, subject_id=teacher)
    body = followups.Assignment(question_id=question, views=[account_slot(tenant, learner)],
                                request_id=uuid4())
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        await record_mark(conn, tenant, author, question, 2)
        post = community.Contribution(kind="pitfall", question_id=question, request_id=uuid4(),
                                      title="Check the base", body="Keep binary units distinct.")
        item = (await community._submit(conn, tenant, author, post))["id"]
        await community._moderate(request, conn, tenant, teacher, UUID(item),
                                  community.Review(action="approve", revision=1))
        for reader, first, later in zip(readers, (0,1,2), (1,1,0), strict=True):
            await record_mark(conn, tenant, reader, question, first)
            await community._interact(conn, tenant, reader, item,
                                      community.Interaction(action="helpful", active=True))
            anchor = await conn.fetchval("""SELECT helpful_since FROM school_community_interactions
                WHERE tenant_id=$1 AND learner_id=$2 AND item_id=$3""", tenant, reader, item)
            if anchor is None:
                raise RuntimeError("Missing helpful timestamp")
            await record_mark(conn, tenant, reader, question, later, after=anchor)
        assigned = await followups._assign(conn, state, who, body)
    return SimpleNamespace(state=state, who=who, body=body, assigned=assigned, readers=readers)


async def verify_teaching(conn, api_role, tenant, learner, fixture, previous=None):
    async with conn.transaction(isolation="repeatable_read", readonly=True):
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""SELECT has_column_privilege('school_followups','learner_id','UPDATE')
            OR has_column_privilege('school_followups','question_id','UPDATE')
            OR has_table_privilege('school_followups','DELETE,TRUNCATE')
            OR has_any_column_privilege('school_revision_profiles','INSERT,UPDATE')"""):
            raise RuntimeError("API can change private roster or reassign existing tasks")
        report = await diagnostics._report(conn, tenant, fixture.state)
        if (len(report["members"]) != 5 or len(report["questions"][0]["rows"]) != 4
                or not report["daily"][0]["rows"][0]["passed"]
                or report["history"][0]["rows"][0]["points"] != [dict(part="Q1(a)",score="1/2")]
                or report["tracking"][0]["rows"][0]["status"] != "Developing"
                or "synthetic private" in json.dumps(report)):
            raise RuntimeError("Teacher diagnostics are incomplete or contain private text")
        impact = await learning_impact.impact(conn, tenant, fixture.readers)
        if impact != dict(ready=True, learners=3, pairs=3, improved=1, unchanged=1, lower=1):
            raise RuntimeError("Incorrect aggregated peer outcomes")
        if await learning_impact.impact(conn, tenant, fixture.readers[:2]) != {"ready": False}:
            raise RuntimeError("Small-group privacy limit failed")
        student = dict(tenant_id=tenant, subject_id=learner)
        tasks = await followups._list(conn, fixture.state, student, teacher=False)
        if len(tasks["items"]) != 1 or not tasks["items"][0]["active"]:
            raise RuntimeError("Follow-up assignment missing")
    if previous is None:
        return report, tasks
    if previous != (report, tasks):
        raise RuntimeError("Restored diagnostics or assignment state differs")
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        replay = await followups._assign(conn, fixture.state, fixture.who, fixture.body)
        if replay != fixture.assigned or await conn.fetchval(
                "SELECT count(*) FROM school_followups WHERE tenant_id=$1", tenant) != 1:
            raise RuntimeError("Restored follow-up was duplicated")
        await followups._cancel(conn, fixture.state, fixture.who, replay["id"])
        tasks = await followups._list(conn, fixture.state, fixture.who, teacher=True)
        if not tasks["items"][0]["cancelled"] or tasks["items"][0]["active"]:
            raise RuntimeError("Restored assignment could not be cancelled")


async def check_update_scope(conn, worker_role, table, allowed, *, deletable=False):
    if await conn.fetchval("""
        SELECT NOT has_table_privilege($1::text,'SELECT')
            OR NOT has_table_privilege($1::text,'INSERT')
            OR has_any_column_privilege($1::text,'REFERENCES')
            OR has_table_privilege($1::text,'TRUNCATE,TRIGGER')
            OR has_table_privilege($1::text,'DELETE') <> $3::boolean
            OR has_any_column_privilege($2::name,$1::text,'SELECT,INSERT,UPDATE,REFERENCES')
            OR has_table_privilege($2::name,$1::text,'DELETE,TRUNCATE,TRIGGER')
    """, table, worker_role, deletable):
        raise RuntimeError("Unexpected access on " + table)
    writable = await conn.fetch("""
        SELECT attname FROM pg_attribute
         WHERE attrelid=$1::text::regclass AND attnum>0 AND NOT attisdropped
           AND has_column_privilege(attrelid,attnum,'UPDATE')
    """, table)
    if {row["attname"] for row in writable} != allowed:
        raise RuntimeError("Incorrect update permissions on " + table)


async def exercise_feedback_read(conn, api_role, worker_role, tenant, learner, attempt, question, previous=None):
    """Use the application read and acknowledgement paths against synthetic reviews."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
            SELECT has_table_privilege('school_feedback_reads','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
                OR has_any_column_privilege('school_feedback_reads','REFERENCES')
                OR has_any_column_privilege($1::name,'school_feedback_reads','SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege($1::name,'school_feedback_reads','DELETE,TRUNCATE,TRIGGER')
        """, worker_role):
            raise RuntimeError("Excessive feedback read access")
        for privilege,expected in (("SELECT",{"tenant_id","learner_id","attempt_id","revision","read_at"}),
                                   ("INSERT",{"tenant_id","learner_id","attempt_id","revision"}),
                                   ("UPDATE",{"revision","read_at"})):
            columns = await conn.fetch("""SELECT attname FROM pg_attribute
                WHERE attrelid='school_feedback_reads'::regclass AND attnum>0 AND NOT attisdropped
                AND has_column_privilege(attrelid,attnum,$1)""",privilege)
            if {r["attname"] for r in columns} != expected:
                raise RuntimeError("Unexpected feedback read column privileges")
        work = {"items":[dict(question_id=question, attempt_id=str(attempt), attempted=True, score=1,
                              cancelled=False, superseded=False)]}
        body = feedback_reads.Acknowledgement(attempt_id=attempt,revision=1)
        marker = """SELECT revision,read_at FROM school_feedback_reads
            WHERE tenant_id=$1 AND learner_id=$2 AND attempt_id=$3"""
        args = tenant,learner,attempt
        if previous is not None:
            row = await conn.fetchrow(marker,*args)
            if not row or tuple(row) != (1,previous):
                raise RuntimeError("Restored feedback marker mismatch")
        await feedback_reads._acknowledge(conn,tenant,learner,body)
        stamp = await conn.fetchrow(marker,*args)
        if await feedback_reads.unread(conn,tenant,learner,work):
            raise RuntimeError("Acknowledged teacher feedback is still unread")
        if previous is None:
            return stamp["read_at"]
        if stamp["read_at"] != previous:
            raise RuntimeError("Replaying the same revision changed the timestamp")
        await conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES ($1,2,1,'Synthetic replacement','teacher')""",attempt)
        unread = await feedback_reads.unread(conn,tenant,learner,work)
        if len(unread) != 1 or unread[0]["revision"] != 2:
            raise RuntimeError("Replacement teacher feedback did not become unread")
        updated = feedback_reads.Acknowledgement(attempt_id=attempt,revision=2)
        await feedback_reads._acknowledge(conn,tenant,learner,updated)
        if (await conn.fetchval(marker,*args) != 2 or
                await feedback_reads.unread(conn,tenant,learner,work)):
            raise RuntimeError("Restored feedback acknowledgement could not advance")


async def exercise_feedback_checks(conn, api_role, worker_role, tenant, learner, attempt, previous=None):
    """Check synthetic revision receipts independently of any licensed question files."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        await check_update_scope(conn,worker_role,"school_feedback_checks",set())
        insert = """INSERT INTO school_feedback_checks
            (tenant_id,learner_id,attempt_id,revision,request_id,check_key,try_no,answer_digest,correct)
            VALUES ($1,$2,$3,1,$4,'synthetic-skill',$5,$6,$7)
            ON CONFLICT DO NOTHING RETURNING created_at"""
        receipt = """SELECT request_id,try_no,correct,created_at FROM school_feedback_checks
            WHERE tenant_id=$1 AND learner_id=$2 AND attempt_id=$3 AND revision=1 ORDER BY try_no"""
        scope = tenant,learner,attempt
        request = previous[0] if previous else uuid4()
        digest = hashlib.sha256(request.bytes + b"synthetic-miss").digest()
        saved = await conn.fetchval(insert,*scope,request,1,digest,False)
        if previous is None:
            if saved is None:
                raise RuntimeError("Initial feedback practice receipt missing")
            return request,saved
        rows = await conn.fetch(receipt,*scope)
        if saved is not None or len(rows) != 1 or tuple(rows[0]) != (request,1,False,previous[1]):
            raise RuntimeError("Restored feedback practice receipt changed on replay")
        second = uuid4()
        digest = hashlib.sha256(second.bytes + b"synthetic-pass").digest()
        if await conn.fetchval(insert,*scope,second,2,digest,True) is None:
            raise RuntimeError("Restored feedback practice could not resume")
        if await conn.fetchval(insert,*scope,uuid4(),3,digest,True) is not None:
            raise RuntimeError("Restored feedback practice admitted a second pass")
        rows = await conn.fetch(receipt,*scope)
        if [(r["try_no"],r["correct"]) for r in rows] != [(1,False),(2,True)]:
            raise RuntimeError("Restored feedback practice history changed")


async def exercise_homework_draft(conn, api_role, worker_role, question, previous=None):
    """Check private text, revision and write permissions without printing draft data."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        await check_update_scope(conn,worker_role,"school_homework_drafts",
                                 {"assignment_key","revision","answer","updated_at"})
        answer = "  Synthetic first line\n    Synthetic second line  "
        if previous is None:
            tenant,learner = str(uuid4()),str(uuid4())
            key = hashlib.sha256(uuid4().bytes).hexdigest()
            saved = await conn.fetchval("""INSERT INTO school_homework_drafts
                (tenant_id,learner_id,question_id,assignment_key,revision,answer)
                VALUES ($1,$2,$3,$4,1,$5) RETURNING updated_at""",tenant,learner,question,key,answer)
            return tenant,learner,key,saved
        tenant,learner,key,saved = previous
        row = await conn.fetchrow("""SELECT assignment_key,revision,answer,updated_at
            FROM school_homework_drafts WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3""",
            tenant,learner,question)
        if not row or tuple(row) != (key,1,answer,saved):
            raise RuntimeError("Restored homework draft mismatch")
        update = """UPDATE school_homework_drafts SET answer='',revision=revision+1,updated_at=clock_timestamp()
            WHERE tenant_id=$1 AND learner_id=$2 AND question_id=$3 AND assignment_key=$4 AND revision=1
            RETURNING revision"""
        args = tenant,learner,question,key
        if await conn.fetchval(update,*args) != 2 or await conn.fetchval(update,*args) is not None:
            raise RuntimeError("Restored homework revision guard failed")


async def exercise_question_feedback(conn, api_role, worker_role, question, previous=None):
    """Verify restored reply links and the two mutable columns of a private rating."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        for table, allowed in (
            ("school_question_ratings", {"stars","changed_at"}),
            ("school_community_posts", {"state","featured","review_note","reviewer_id","revision","changed_at"}),
        ):
            await check_update_scope(conn, worker_role, table, allowed)
        if previous is None:
            tenant,root,reply = str(uuid4()),uuid4(),uuid4()
            for item,author,reference in ((root,"a",None),(reply,"b",root)):
                await conn.execute("""INSERT INTO school_community_posts
                    (tenant_id,author_id,id,request_id,content_key,kind,question_id,title,body,topic,reply_to)
                    VALUES($1,$2,$3,$3,$4,'solution',$5,'Synthetic','Synthetic reply','Test',$6)""",
                    tenant,author,item,item.bytes,question,reference)
            await conn.execute("""INSERT INTO school_question_ratings(tenant_id,learner_id,question_id,stars)
                VALUES ($1,'b',$2,4)""",tenant,question)
            return tenant,root,reply
        tenant,root,reply = previous
        if await conn.fetchval("""SELECT reply_to FROM school_community_posts
                WHERE tenant_id=$1 AND id=$2 AND question_id=$3""",tenant,reply,question) != root:
            raise RuntimeError("Restored question reply changed")
        if await conn.fetchval("""UPDATE school_question_ratings SET stars=5,changed_at=clock_timestamp()
                WHERE tenant_id=$1 AND learner_id='b' AND question_id=$2 AND stars=4
                RETURNING stars""",tenant,question) != 5:
            raise RuntimeError("Restored question rating unavailable")


async def exercise_paper_checks(conn, api_role, worker_role, tenant, learner, question, previous=None):
    """Validate restored short-practice receipts and indexes with the real API role."""
    async with conn.transaction(isolation="read_committed"):
        await conn.execute("SET LOCAL ROLE " + api_role)
        if await conn.fetchval("""
            SELECT has_any_column_privilege('school_paper_checks','UPDATE,REFERENCES')
                OR has_table_privilege('school_paper_checks','DELETE,TRUNCATE,TRIGGER')
                OR has_any_column_privilege($1::name,'school_paper_checks','SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege($1::name,'school_paper_checks','DELETE,TRUNCATE,TRIGGER')
            """,worker_role):
            raise RuntimeError("Excessive paper drill access")
        insert = """INSERT INTO school_paper_checks
            (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            ON CONFLICT (tenant_id,learner_id,request_id) DO NOTHING RETURNING checked_at"""
        # One short response per chapter with a miss and a correction. The
        # second Chapter 2 unit at 109 is checked after restore, below.
        attempts = previous or [(uuid4(),unit,f"demo-{unit}",n,n==2)
                                for unit in (1,101) for n in (1,2)]
        for rid,unit,key,n,correct in attempts:
            created = await conn.fetchval(insert,tenant,learner,rid,key,question,unit,n,correct,
                                          hashlib.sha256(rid.bytes+b"fixture").digest())
            if (created is None) != (previous is not None):
                raise RuntimeError("Paper receipt replay changed a stored attempt")
        restored = await conn.fetch("""SELECT request_id,unit,drill_key,attempt,correct FROM school_paper_checks
            WHERE tenant_id=$1 AND learner_id=$2 AND drill_key IN ('demo-1','demo-101')
            ORDER BY unit,attempt""",tenant,learner)
        if [tuple(r) for r in restored] != attempts:
            raise RuntimeError("Paper receipt chapter, order or outcome changed")
        if previous is not None:
            for unit in (1,101):
                try:
                    async with conn.transaction():
                        await conn.fetchval(insert,tenant,learner,uuid4(),f"demo-{unit}",question,unit,3,True,b"x"*32)
                except asyncpg.UniqueViolationError as exc:
                    if exc.constraint_name != "school_paper_pass":
                        raise
                else:
                    raise RuntimeError("Duplicate success accepted on the restored drill")
            for unit in (7,100,110):
                try:
                    async with conn.transaction():
                        await conn.fetchval(insert,tenant,learner,uuid4(),"invalid",question,unit,1,True,b"x"*32)
                except asyncpg.CheckViolationError as exc:
                    if exc.constraint_name != "school_paper_checks_unit_check":
                        raise
                else:
                    raise RuntimeError("Invalid paper unit accepted after restore")
            # Another part of the same paper remains independently playable.
            for unit in (1,109):
                if not await conn.fetchval(insert,tenant,learner,uuid4(),f"next-{unit}",question,unit,1,True,b"x"*32):
                    raise RuntimeError("Cannot progress after restoring a paper drill")
        return attempts


async def exercise_quick_checks(conn, api_role, previous=None):
    """Replay a missed check and cancel its still-pending replacement after restore."""
    tenant, learner = "drill-quick-class", "drill-quick-learner"
    state = SimpleNamespace()
    teacher = dict(tenant_id=tenant, subject_id="drill-quick-teacher")
    if previous is None:
        await save_snapshot(conn, tenant, learner, dict(records=[], topics=[]))

    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        if previous is None:
            solution = chapter_run.item_for(tenant, learner, 1, 0).answer
            for tries, answer in enumerate(("0", solution)):
                check = chapter_run.Check(unit=1, step=0, tries=tries, answer=answer, request_id=uuid4())
                await chapter_run._check(conn, tenant, learner, check)
            send = quick_checks.Assignment(unit=1, step=0, views=[account_slot(tenant, learner)],
                                           request_id=uuid4())
            batch = await quick_checks._assign(conn, state, teacher, send)
            first = await quick_checks.pending(conn, tenant, learner)
            answer = quick_checks.Answer(request_id=uuid4(), answer="0")
            result = await quick_checks._question(conn, tenant, learner, first["id"], answer)
            if result["status"] != "missed" or not result["worked"]:
                raise RuntimeError("Synthetic quick check was not graded")
            await quick_checks._assign(conn, state, teacher, send.model_copy(update={"request_id": uuid4()}))
            pending = await quick_checks.pending(conn, tenant, learner)
            if not pending or pending["id"] == first["id"]:
                raise RuntimeError("No replacement quick check")
            return send, batch, answer, result, pending

        send, batch, answer, result, pending = previous
        if (await quick_checks._assign(conn, state, teacher, send) != batch
                or await quick_checks._question(conn, tenant, learner, result["id"], answer) != result
                or await quick_checks.pending(conn, tenant, learner) != pending):
            raise RuntimeError("Restored quick check differs")
        await quick_checks._cancel(conn, state, teacher, pending["id"])
        report = await quick_checks.class_status(conn, tenant, [learner])
        if (await quick_checks.pending(conn, tenant, learner) is not None
                or report[learner][1, 0]["id"] != result["id"]):
            raise RuntimeError("Cancelling a replacement hid a restored result")


async def exercise_timed(conn, api_role, worker_role, tenant, learner, question, attempt, previous=None):
    """Check the saved response and immutable link to an existing, synthetic attempt."""
    async with conn.transaction():
        await conn.execute("SET LOCAL ROLE " + api_role)
        for table, allowed in ASSESSMENT_UPDATES.items():
            await check_update_scope(conn, worker_role, table, allowed)

        sid = previous or uuid4()
        if previous is None:
            await conn.execute("""INSERT INTO school_timed_sessions
                (id,tenant_id,learner_id,request_id,paper_id,title,minutes,marks,started_at,deadline)
                VALUES ($1,$2,$3,$4,'sample','Synthetic paper',6,2,now(),now()+interval '6 minutes')
            """, sid, tenant, learner, uuid4())
            await conn.execute("""INSERT INTO school_timed_items
                (session_id,number,question_id,max_marks,fingerprint)
                SELECT $1,1,id,max_marks,fingerprint FROM school_questions WHERE id=$2
            """, sid, question)
            await conn.execute("""UPDATE school_timed_items
                SET answer='synthetic answer', flagged=true WHERE session_id=$1""", sid)
            await conn.execute("""UPDATE school_timed_sessions
                SET revision=1, position=0, status='submitted', closed_at=now() WHERE id=$1""", sid)
            await conn.execute("""INSERT INTO school_timed_marks(session_id,question_id,attempt_id)
                VALUES ($1,$2,$3)""", sid, question, attempt)

        if not await conn.fetchval("""
            SELECT true FROM school_timed_sessions s
            JOIN school_timed_items i ON i.session_id=s.id
            JOIN school_timed_marks m USING(session_id,question_id)
            JOIN school_attempts a ON a.id=m.attempt_id AND a.question_id=i.question_id
             AND a.tenant_id=s.tenant_id AND a.learner_id=s.learner_id
            WHERE s.tenant_id=$1 AND s.learner_id=$2 AND s.id=$3 AND s.status='submitted'
              AND s.revision=1 AND i.flagged AND i.answer=a.answer
              AND i.question_id=$4 AND m.attempt_id=$5 FOR UPDATE OF s
        """, tenant, learner, sid, question, attempt):
            raise RuntimeError("Timed paper response or marking link differs")
        return sid


async def main():
    uri = os.environ["RESTORE_TEST_ADMIN_URL"]
    parsed = urlsplit(uri)
    if parsed.query or parsed.fragment:
        raise ValueError("Use a plain test database URL and PGSSLMODE for TLS")
    run = uuid4().hex
    source, restored = "drill_source_" + run, "drill_restored_" + run
    api_role, worker_role = "drill_api_" + run, "drill_worker_" + run
    args = dict(host=parsed.hostname, port=parsed.port or 5432, user=unquote(parsed.username),
                password=unquote(parsed.password or ""), command_timeout=10)
    environment = dict(os.environ, PGHOST=args["host"], PGPORT=str(args["port"]), PGUSER=args["user"],
                       PGPASSWORD=args["password"])
    admin = await asyncpg.connect(uri)
    created_dbs, created_roles = [], []
    try:
        for name in (source, restored):
            await admin.execute(f"CREATE DATABASE {name} TEMPLATE template0")
            created_dbs.append(name)
        for name in (api_role, worker_role):
            await admin.execute(f"CREATE ROLE {name} NOLOGIN")
            created_roles.append(name)
        conn = await asyncpg.connect(database=source, **args)
        try:
            await migrate(conn)
            grants = Path(__file__).with_name("grants.sql").read_text(encoding="utf8")
            grants = grants.replace("school_api", api_role).replace("school_worker", worker_role)
            await conn.execute(grants)
            tenant, learner = str(uuid4()), str(uuid4())
            question = "9618_s22_13_q1"
            # History needs a Cambridge-shaped key. The synthetic worker case
            # uses a separate ID so it never resolves a school's private bank.
            exercise = "drill-synthetic"
            await import_questions(conn, [dict(id=key, topic="Synthetic", prompt="Synthetic prompt",
                                               rubric="Synthetic rubric", max_marks=2)
                                          for key in (question, exercise, CHECKPOINT_QUESTION)])
            event = project_examiner(dict(asset_id=question, max_marks=2, question_part=""), learner_id=learner,
                                     record_id=str(uuid4()), revision=1, observed_on="2025-01-01",
                                     quality="complete", teacher_awarded_marks=1, teacher_confirmed=True)
            topic = project_tracker(record_id=str(uuid4()), learner_id=learner, revision=1, observed_on="2025-01-01",
                                    topic_ref="9618/4.1", status="Developing", evidence_quality="Partial",
                                    teacher_confirmed=True)
            await apply_batch(conn, tenant, [event, topic])
            await conn.execute("INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose) VALUES($1,$2,'grading')", tenant, learner)
            async with conn.transaction():
                await conn.execute("SET LOCAL ROLE " + api_role)
                # Exercise the production submission SQL under the limited role.
                # The drill isolates PostgreSQL; the rate-counter dependency is synthetic.
                state = SimpleNamespace(pool=conn, redis=SimpleNamespace(eval=AsyncMock(return_value=1)))
                request = SimpleNamespace(app=SimpleNamespace(state=state))
                # This synthetic attempt later receives teacher feedback. The
                # default for a legacy AI-only submission is private practice.
                body = Submission(request_id=uuid4(), question_id=exercise, answer="synthetic answer",
                                  ai_grading_consent=True, practice_only=False)
                who = {"subject_id": learner, "tenant_id": tenant}
                first = await submit(body, request, who)
                if await submit(body, request, who) != first:
                    raise RuntimeError("Submission replay failed")
                aid = first["attempt_id"]
                digest = hashlib.sha256(b"synthetic-evidence-projection").digest()
                await conn.execute("INSERT INTO school_turns(attempt_id,seq,request_id,question,reply,evidence_digest) "
                                   "VALUES($1,1,$2,'synthetic question','synthetic reply',$3)", aid, uuid4(), digest)
                await conn.fetchval("SELECT id FROM school_attempts WHERE id=$1 FOR UPDATE", aid)
                await conn.execute("INSERT INTO school_question_topics(tenant_id,question_id,topic_refs,revision,teacher_id) "
                                   "VALUES($1,$2,ARRAY['9618/4.1'],1,'teacher')", tenant, question)
                await conn.execute("UPDATE school_question_topics SET revision=2, published_at=now() "
                                   "WHERE tenant_id=$1 AND question_id=$2", tenant, question)
                if await conn.fetchval("SELECT has_table_privilege(current_user,'school_tokens','INSERT')"):
                    raise RuntimeError("Unexpected API token-issuance permission")
            worker_failure = await disconnect_claimed_worker(conn, source, args, worker_role)
            async with conn.transaction():
                await conn.execute("SET LOCAL ROLE " + api_role)
                await conn.execute("INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer) "
                                   "VALUES($1,1,1,'synthetic feedback','teacher')", aid)
            sharing = await exercise_sharing(conn, api_role, worker_role, tenant, learner)
            lessons = await exercise_lessons(conn, api_role, worker_role, tenant)
            drafts = await exercise_drafts(conn, api_role, worker_role, tenant, learner)
            revisions = await exercise_revisions(conn, api_role, tenant)
            daily = await exercise_daily(conn, api_role, worker_role, tenant, learner)
            chapter = await exercise_chapter(conn, api_role, worker_role, tenant, learner)
            network = await exercise_network(conn, api_role, tenant, learner)
            teaching = await seed_teaching(conn, api_role, tenant, learner, question)
            report = await verify_teaching(conn, api_role, tenant, learner, teaching)
            guides = await exercise_guides(conn,api_role,learner)
            recall_state = await exercise_recall(conn,api_role,worker_role,learner,guides)
            homework = await exercise_homework_draft(conn,api_role,worker_role,exercise)
            feedback = await exercise_question_feedback(conn,api_role,worker_role,exercise)
            paper = await exercise_paper_checks(conn,api_role,worker_role,tenant,learner,exercise)
            timed = await exercise_timed(conn,api_role,worker_role,tenant,learner,exercise,aid)
            quick = await exercise_quick_checks(conn, api_role)
            read_stamp = await exercise_feedback_read(conn,api_role,worker_role,tenant,learner,aid,exercise)
            check_receipt = await exercise_feedback_checks(conn,api_role,worker_role,tenant,learner,aid)
            homework_review = await exercise_homework_review(conn,api_role,worker_role,learner,exercise)
            before = await fingerprint(conn)
            if any(not before[0].get(table) for table in SHARING_TABLES + DAILY_TABLES + tuple(ASSESSMENT_UPDATES) + (
                    "school_feedback_checks","school_feedback_reads","school_homework_drafts",
                    "school_followups","school_chapter_checks","school_recall_checks","school_paper_checks")):
                raise RuntimeError("Incomplete community, daily challenge or follow-up recovery fixture")
        finally:
            await conn.close()
        with tempfile.TemporaryDirectory() as tmp:
            archive = str(Path(tmp) / "school.dump")
            tick = monotonic()
            tool("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", "--file", archive],
                 {**environment, "PGDATABASE": source})
            dumped = monotonic()
            tool("pg_restore", ["--no-owner", "--no-privileges", "--single-transaction", "--dbname", restored, archive],
                 {**environment, "PGDATABASE": restored})
            recovered = monotonic()
        conn = await asyncpg.connect(database=restored, **args)
        try:
            if await fingerprint(conn) != before:
                raise RuntimeError("Restored rows or table names differ")
            refs = await trusted_topic_refs(conn, tenant, question)
            memory = await memory_context(conn, tenant, learner, question, topic_refs=refs)
            if len(memory["reviewed_marks"]) != 1 or memory["reviewed_marks"][0]["awarded_marks"] != 1:
                raise RuntimeError("Restored history is unreadable")
            if len(memory["topic_judgements"]) != 1 or memory["topic_judgements"][0]["judgement"] != "developing":
                raise RuntimeError("Restored published topic scope differs")
            if await conn.fetchval("SELECT count(*) FROM school_jobs WHERE state='complete'") != 1:
                raise RuntimeError("Restored assessment job state differs")
            if await conn.fetchval("SELECT evidence_digest FROM school_turns WHERE attempt_id=$1", aid) != digest:
                raise RuntimeError("Restored tutor evidence projection differs")
            version = await conn.fetchval("SELECT max(version) FROM school_schema")
            if version != SCHEMA_VERSION:
                raise RuntimeError("Restored schema version differs")
            if (await apply_batch(conn, tenant, [event]))["replayed"] != 1:
                raise RuntimeError("Restored revision watermark differs")
            # The archive deliberately excludes ACLs. Reapply the same grants as deployment.
            await conn.execute(grants)
            await verify_teaching(conn, api_role, tenant, learner, teaching, report)
            await exercise_sharing(conn, api_role, worker_role, tenant, learner, sharing)
            await exercise_lessons(conn, api_role, worker_role, tenant, lessons)
            await exercise_drafts(conn, api_role, worker_role, tenant, learner, drafts)
            await exercise_revisions(conn, api_role, tenant, revisions)
            await exercise_chapter(conn, api_role, worker_role, tenant, learner, chapter)
            await exercise_network(conn, api_role, tenant, learner, network)
            await exercise_daily(conn, api_role, worker_role, tenant, learner, daily)
            await exercise_guides(conn,api_role,learner,guides)
            await exercise_recall(conn,api_role,worker_role,learner,guides,recall_state)
            await exercise_homework_draft(conn,api_role,worker_role,exercise,homework)
            await exercise_question_feedback(conn,api_role,worker_role,exercise,feedback)
            await exercise_paper_checks(conn,api_role,worker_role,tenant,learner,exercise,paper)
            await exercise_timed(conn,api_role,worker_role,tenant,learner,exercise,aid,timed)
            await exercise_quick_checks(conn, api_role, quick)
            await exercise_feedback_checks(conn,api_role,worker_role,tenant,learner,aid,check_receipt)
            await exercise_feedback_read(conn,api_role,worker_role,tenant,learner,aid,exercise,read_stamp)
            await exercise_homework_review(conn,api_role,worker_role,learner,exercise,homework_review)
            voice_failure = await voice_without_redis()
            print(json.dumps(dict(schema_version=version, verified_tables=len(before[0]), fixture_rows=sum(before[0].values()),
                                  dump_seconds=round(dumped-tick, 3), restore_seconds=round(recovered-dumped, 3),
                                  data_fingerprint_match=True, replay_verified=True, least_privilege_fixture=True,
                                  sharing_rows={name: before[0][name] for name in SHARING_TABLES},
                                  checkpoint_replay_verified=True,
                                  lesson_order_withdraw_replay_verified=True, lesson_republish_verified=True,
                                  draft_edit_verified=True, draft_text_erased=True, draft_submit_replay_verified=True,
                                  revision_links_and_notes_verified=True, revision_replay_verified=True,
                                  restored_resubmission_verified=True,
                                  network_checks=before[0]["school_network_checks"],
                                  network_permissions_verified=True, restored_network_replay_verified=True,
                                  restored_network_variant_verified=True, restored_network_progress_verified=True,
                                  chapter_checks=before[0]["school_chapter_checks"],
                                  chapter_replay_verified=True, restored_chapter_replacement_verified=True,
                                  restored_chapter_progress_verified=True, chapter_permissions_verified=True,
                                  matched_chapter_and_daily_guides=True, restored_guide_replay_verified=True,
                                  restored_guide_corrections_verified=True, restored_chapter_reminder_verified=True,
                                  recall_checks=before[0]["school_recall_checks"], recall_permissions_verified=True,
                                  restored_recall_replay_verified=True, restored_recall_schedule_verified=True,
                                  restored_recall_correction_verified=True,
                                  restored_reply_verified=True, restored_rating_update_verified=True,
                                  feedback_permissions_verified=True,
                                  feedback_checks=before[0]["school_feedback_checks"],
                                  feedback_check_permissions_verified=True,
                                  restored_feedback_check_replay_verified=True,
                                  restored_feedback_check_pass_verified=True,
                                  feedback_reads=before[0]["school_feedback_reads"],
                                  feedback_read_permissions_verified=True,
                                  restored_feedback_read_replay_verified=True,
                                  restored_feedback_revision_verified=True,
                                  homework_drafts=before[0]["school_homework_drafts"],
                                  homework_permissions_verified=True, restored_homework_revision_verified=True,
                                  paper_checks=before[0]["school_paper_checks"], paper_permissions_verified=True,
                                  restored_paper_receipt_replay_verified=True, restored_paper_progress_verified=True,
                                  restored_paper_unit_ranges_verified=True,
                                  timed_permissions_verified=True, restored_timed_marking_link_verified=True,
                                  quick_checks=before[0]["school_quick_checks"], quick_permissions_verified=True,
                                  restored_quick_replay_verified=True, restored_quick_cancel_verified=True,
                                  restored_single_pass_verified=True,
                                  homework_edits=before[0]["school_homework_edits"],
                                  question_flags=before[0]["school_question_flags"],
                                  restored_edit_replay_verified=True,restored_flag_removal_verified=True,
                                  restored_targeted_daily_replay_verified=True,homework_review_permissions_verified=True,
                                  daily_rows={name: before[0][name] for name in DAILY_TABLES},
                                  followup_rows=before[0]["school_followups"],
                                  diagnostics_match=True, helpful_timestamps_verified=True,
                                  peer_outcomes_and_suppression_verified=True, followup_replay_cancel_verified=True,
                                  daily_replay_verified=True, restored_daily_progress_verified=True,
                                  sharing_replay_verified=True, restored_role_writes_verified=True,
                                  worker_disconnect=worker_failure, voice_redis_unavailable=voice_failure)))
        finally:
            await conn.close()
    finally:
        for name in created_dbs:
            await admin.execute(f"DROP DATABASE {name}")
        for name in created_roles:
            await admin.execute(f"DROP ROLE {name}")
        await admin.close()


if __name__ == "__main__":
    asyncio.run(main())
