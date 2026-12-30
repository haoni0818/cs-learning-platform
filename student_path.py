"""A read-only practice queue scoped to the authenticated learner."""
import asyncio
from collections import defaultdict
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request

import community
import daily_items
import diagnostics
import followups
import learning_links
import paper_chapters
import part_evidence
from learning_progress import PASS_PERCENT, SCORED_ATTEMPTS_SQL
import practice_sets
import study_map
import skill_progress


# Keep the latest submission and the latest valid score separately. A newer
# ungraded answer suspends a retry, without discarding the previous result.
# Timed work enters this view only after a marking request creates an attempt.
# Use the paper's seal time for ordering, freshness and Shanghai review dates.
# Request history and grading queues keep the original submission timestamp.
ATTEMPTS = """
WITH attempts AS MATERIALIZED (
    SELECT s.question_id, s.id, coalesce(ts.closed_at,s.created_at) AS created_at,
           s.score, s.max_marks, s.source
    FROM (""" + SCORED_ATTEMPTS_SQL + """) s
    LEFT JOIN school_timed_marks tm ON tm.attempt_id=s.id AND tm.question_id=s.question_id
    LEFT JOIN school_timed_sessions ts ON ts.id=tm.session_id AND ts.tenant_id=$1
        AND ts.learner_id=s.learner_id AND ts.status IN ('submitted','expired')
), latest AS (
    SELECT DISTINCT ON (question_id) question_id,id,created_at,
           first_value(id) OVER (PARTITION BY question_id ORDER BY created_at,id) AS first_id,
           min(created_at) OVER (PARTITION BY question_id) AS first_at
    FROM attempts ORDER BY question_id,created_at DESC,id DESC
), valid AS (
    SELECT *, lag(score) OVER (PARTITION BY question_id ORDER BY created_at,id) AS previous
    FROM attempts WHERE score BETWEEN 0 AND max_marks
), graded AS (
    SELECT DISTINCT ON (question_id) question_id,id,score,previous,max_marks,created_at,source,
           max(created_at) FILTER (WHERE previous*100<max_marks*$3 AND score*100>=max_marks*$3)
             OVER (PARTITION BY question_id) AS corrected_at
    FROM valid ORDER BY question_id,created_at DESC,id DESC
), timeline AS (
    SELECT v.question_id,array_agg(ROW((v.created_at AT TIME ZONE 'Asia/Shanghai')::date,
           v.created_at,v.id,v.score,v.source,
           CASE WHEN v.source='teacher' THEN r.part_scores::text
                WHEN jsonb_typeof(j.result #> '{learner,points}')='array' THEN
                   (SELECT jsonb_agg(jsonb_build_array(p->'part',p->'awarded'))::text
                    FROM jsonb_array_elements(j.result #> '{learner,points}') p)
           END) ORDER BY v.created_at,v.id) AS days
    FROM valid v LEFT JOIN LATERAL (
        SELECT part_scores FROM school_reviews WHERE attempt_id=v.id ORDER BY revision DESC LIMIT 1
    ) r ON v.source='teacher'
    LEFT JOIN school_jobs j ON j.attempt_id=v.id AND v.source='ai'
    GROUP BY v.question_id
)
SELECT l.question_id,l.id AS latest_id,l.created_at,l.first_at,l.first_id,
       (l.created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
       g.id AS graded_id,g.score,g.previous,g.max_marks,g.corrected_at,g.source,t.days,
       (g.created_at AT TIME ZONE 'Asia/Shanghai')::date AS graded_day,
       (g.corrected_at AT TIME ZONE 'Asia/Shanghai')::date AS corrected_day,
       (SELECT count(*) FROM school_community_posts p
        WHERE p.tenant_id=$1 AND p.question_id=g.question_id AND p.state='published'
          AND """ + community._THREAD_VISIBLE + """) AS discussions
FROM latest l LEFT JOIN graded g ON g.question_id=l.question_id
LEFT JOIN timeline t ON t.question_id=l.question_id
ORDER BY l.created_at DESC,l.id DESC
"""

BANK = r"""
SELECT id,fingerprint,max_marks,substring(topic FROM '(?i)^chapter\s+([1-9]|1[0-9]|20)(?:\D|$)') AS chapter
FROM school_questions
WHERE id ~ '^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$'
ORDER BY substr(id,7,2) DESC,id
"""

# A linked, confirmed subpart is evidence for practice, never a whole-paper
# mark. No free-text comment or name is used to guess the question number.
HISTORY = """
SELECT q.id AS question_id,q.max_marks,i.item->>'part' AS part,i.item->>'score' AS score,
       EXISTS (SELECT 1 FROM school_revision_notes n WHERE n.tenant_id=p.tenant_id
           AND n.learner_id=p.learner_id AND n.item=i.item->>'id' AND n.revisited) AS revisited
FROM school_revision_profiles p
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.evidence->'records')='array'
    THEN p.evidence->'records' ELSE '[]'::jsonb END) r(record)
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.record->'items')='array'
    THEN r.record->'items' ELSE '[]'::jsonb END) i(item)
JOIN school_questions q ON q.id=i.item->>'question_id'
WHERE p.tenant_id=$1 AND p.learner_id=$2
  AND r.record->'provisional'='false'::jsonb
  AND coalesce(i.item->'provisional','false'::jsonb)='false'::jsonb
  AND jsonb_typeof(i.item->'part')='string' AND length(i.item->>'part') BETWEEN 1 AND 40
  AND jsonb_typeof(i.item->'score')='string' AND length(i.item->>'score') BETWEEN 3 AND 18
ORDER BY q.id
"""

# The exchange stores one current record per topic and NULL on withdrawal.
# A teacher must explicitly associate a published question with its topic ref.
MEMORY = """
WITH evidence AS (
    SELECT record_id,evidence AS e FROM school_learning_evidence
    WHERE tenant_id=$1 AND learner_id=$2 AND evidence->>'review'='teacher_confirmed'
), marks AS (
    SELECT e,dense_rank() OVER (PARTITION BY e->>'question_id',e->>'question_part'
        ORDER BY e->>'observed_on' DESC NULLS LAST) AS recency
    FROM evidence WHERE e->>'kind'='reviewed_marks'
)
SELECT q.id AS question_id, NULL::text AS ref, e->>'question_part' AS part,
       (e->>'awarded_marks')::int AS score, (e->>'max_marks')::int AS cap
FROM marks JOIN school_questions q ON q.id=e->>'question_id'
WHERE recency=1 AND e->>'quality' IN ('complete','partial')
  AND CASE WHEN e->>'awarded_marks' ~ '^[0-9]{1,3}$' AND e->>'max_marks' ~ '^[0-9]{1,3}$'
           THEN (e->>'awarded_marks')::int <= (e->>'max_marks')::int
                 AND (e->>'max_marks')::int BETWEEN 1 AND q.max_marks ELSE false END
UNION
SELECT t.question_id,e->>'topic_ref' AS ref,NULL,NULL,NULL
FROM evidence JOIN school_question_topics t ON t.tenant_id=$1 AND e->>'topic_ref'=ANY(t.topic_refs)
WHERE e->>'kind'='topic_judgement' AND e->>'judgement'='needs_review'
  AND e->>'quality' IN ('complete','partial')
ORDER BY 1
"""


def _family(qid):
    return learning_links.FAMILY.get(qid,qid)


def _passed(row):
    return row["score"] is not None and row["score"]*100>=row["max_marks"]*PASS_PERCENT


class _Queue:
    def __init__(self, bank, attempts, today, marks):
        self.marks = marks
        self.bank, self.attempts, self.today = bank,attempts,today
        self.items, self.waiting, self.evidence = [],[],[]
        self.used = set()
        self.last_seen = {}
        for qid,row in attempts.items():  # Most recent first.
            self.last_seen.setdefault(_family(qid),row)
        self.families = set(self.last_seen)
        self.covered = set()
        self.topics = defaultdict(list)
        for topic, ids in learning_links.LINKS.items():
            for qid in ids:
                group = self.topics[_family(qid)]
                if topic not in group:
                    group.append(topic)

    def _reserve(self, qid):
        self.used.add(qid)
        self.families.add(_family(qid))
        self.covered.update(self.topics[_family(qid)])

    def add(self, qid, kind, reason, topic=None, prior=None):
        if qid in self.used or qid not in self.bank:
            return
        self._reserve(qid)
        question = self.bank[qid]
        chapter = question["chapter"]
        if not topic:
            topics = self.topics[_family(qid)]
            topic = topics[0] if topics and (kind!="assigned" or len(topics)==1) else (
                f"Chapter {chapter}" if chapter else "9618 past papers")
        record = self.attempts.get(qid)
        graded = record and record["graded_id"]
        self.items.append(dict(kind=kind,question_id=qid,topic=topic,max_marks=question["max_marks"],
            reason=reason,focus=learning_links.FOCUS.get((topic,qid),""),
            parts=self.marks.parts(topic,qid),
            score=record["score"] if graded else None,attempt_id=str(graded) if graded else None,
            prior_question_id=prior,discussion_count=record["discussions"] if graded else 0))

    def wait(self, qid, kind, reason):
        if qid in self.used or qid not in self.bank or qid not in self.attempts:
            return
        self._reserve(qid)
        self.waiting.append(dict(kind=kind,question_id=qid,reason=reason,
            attempt_id=str(self.attempts[qid]["latest_id"]),max_marks=self.bank[qid]["max_marks"]))

    def fresh(self, ids):
        return next((q for q in ids if q in self.bank and _family(q) not in self.families),None)

    def tasks(self, assigned, personal):
        for task in assigned["items"]:
            if task["active"]:
                if task["attempted"]:
                    self.wait(task["question_id"],"assigned","Assignment submitted. Awaiting marks.")
                else:
                    self.add(task["question_id"],"assigned","Your teacher set a follow-up. Answer the full question.",task.get("focus_topic"))
        for task in (personal or {}).get("items",[]):
            if not task["optional"] and task["score"] is None:
                if task["attempted"]:
                    self.wait(task["question_id"],"set","Required question submitted. Awaiting marks.")
                else:
                    self.add(task["question_id"],"set","You have an unanswered question in your personal set.")

    def review(self):
        ordinary = []
        for qid,row in self.attempts.items():
            graded = row["score"] is not None
            pending = row["latest_id"]!=row["graded_id"]
            if (graded and row["previous"] is not None and row["score"]>row["previous"]
                    and (self.today-row["graded_day"]).days<30 and len(self.evidence)<3):
                self.evidence.append(dict(question_id=qid,previous=row["previous"],score=row["score"],
                    max_marks=row["max_marks"],attempt_id=str(row["graded_id"])))
            if qid in self.used:
                continue
            topic,point = self.marks.target(qid)
            if graded and (point or not _passed(row)):
                if pending:
                    self.wait(qid,"retry","Correction submitted. Awaiting marks.")
                elif point:
                    self.add(qid,"retry",f"Overall {row['score']}/{row['max_marks']}, {point['part']} scored "
                        f"{point['score']}/{point['max_marks']}. Read the feedback, then retry the full question independently.",topic or "Full review")
                else:
                    self.add(qid,"retry",f"Last mark {row['score']}/{row['max_marks']}, below {PASS_PERCENT}%. Review the feedback before correcting your answer.",
                             "Full review" if self.marks.current.get(qid) else None)
            elif pending and row["day"]==self.today and len(ordinary)<3:
                ordinary.append(qid)
        for qid in ordinary:
            self.wait(qid,"practice","Practice saved. No mark yet.")

    def history(self, records, tracking):
        mapped = defaultdict(list)
        for row in records:
            if row["ref"] is not None:
                mapped[row["ref"]].append(row["question_id"])
        for qid in self.marks.losses:
            if self.fresh([qid]):
                topic,point = self.marks.target(qid,history=True)
                reason = (f"Previously, {point['part']} scored {point['score']}/{point['max_marks']}. Recall the method for this part, then try the full question."
                          if point else "You previously lost marks on part of this question. Try it again.")
                self.add(qid,"history",reason,topic or "Past paper review")
        labels = {r["topic"].strip():r["status"] for r in tracking}
        for topic,status in labels.items():
            if status=="Needs Review" and topic not in self.covered:
                qid = self.fresh(learning_links.LINKS.get(topic,()))
                if qid:
                    self.add(qid,"history","Your history suggests revisiting this topic with a related question.",topic)
        for ids in mapped.values():
            if not self.used.intersection(ids):
                qid = self.fresh(ids)
                if qid:
                    self.add(qid,"history","This question covers a topic your teacher flagged.")

    def transfer(self, *, same_day, held=()):
        for qid,row in self.attempts.items():
            if row["latest_id"]!=row["graded_id"] or qid in self.used:
                continue
            for topic in self.topics[_family(qid)]:
                if topic in self.covered or topic in held:
                    continue
                corrected,day = self.marks.correction(topic,qid)
                if not corrected or (day==self.today)!=same_day:
                    continue
                ids = learning_links.LINKS[topic]
                if any(_family(other)!=_family(qid) and _family(other) in self.last_seen and
                       self.last_seen[_family(other)]["created_at"]>corrected for other in ids):
                    continue
                new = self.fresh(ids)
                if new:
                    label = "This part" if self.marks.parts(topic,qid) else "This question"
                    self.add(new,"transfer",label+" reached 80% after correction. Try another question on the same skill.",topic,qid)
                    # Parity with the guest surface: a correction from an
                    # earlier day is a delayed independent check, so the
                    # Today card can name its lag (lag_days>=1).
                    if not same_day and self.items and self.items[-1]["question_id"]==new:
                        self.items[-1]["lag_days"]=(self.today-day).days
                    break

    def verify(self, rows):
        """Offer one precise check per original family. No XP or progress from opening it."""
        used=set()
        for row in sorted((x for x in rows if x["due"] and x["options"]),key=lambda x:x["next_on"]):
            topic=row["topic"]
            baseline=row["chain"][-1]
            origin=baseline["question_id"]
            if topic in self.covered or _family(origin) in used:
                continue
            target=self.fresh(row["options"])
            if target:
                elapsed=(self.today-baseline["day"]).days
                self.add(target,"spaced",f"{elapsed} days since your last pass. Try a fresh question "
                         "and see how many marks you can earn on your first attempt.",topic,origin)
                if self.items and self.items[-1]["question_id"]==target:
                    self.items[-1]["verification"]=row["stage"]
                    self.items[-1]["lag_days"]=elapsed
                used.add(_family(origin))

    def daily(self, results):
        for row in results:
            topic = row["topic"]
            if (topic not in daily_items.SUPPORTED_TOPICS or topic in self.covered or row["first_correct"]
                    or (self.today-row["day"]).days>=30):
                continue
            ids = learning_links.LINKS.get(topic,())
            if any(_family(q) in self.last_seen and self.last_seen[_family(q)]["day"]>=row["day"] for q in ids):
                continue
            qid = self.fresh(ids)
            if qid:
                self.add(qid,"daily","Practise a skill you missed on the daily challenge.",topic)

    def fallback(self):
        if self.items:
            return
        for topic in daily_items.TOPICS:
            qid = self.fresh(learning_links.LINKS.get(topic,()))
            if qid:
                self.add(qid,"chapter","Start Chapter 1 with a new exam question.",topic)
                return
        qid = self.fresh(q for q,r in self.bank.items() if r["chapter"]=="1")
        if qid:
            self.add(qid,"chapter","Continue Chapter 1 with a new exam question.")


async def practice_records(db, tenant, learner):
    """Use the same grade precedence and exact part validation for all recommendations."""
    bank = {r["id"]:paper_chapters.path_row(r) for r in await db.fetch(BANK)}
    attempts = {r["question_id"]:r for r in await db.fetch(ATTEMPTS,tenant,learner,PASS_PERCENT)}
    history = await db.fetch(HISTORY,tenant,learner)
    memory = await db.fetch(MEMORY,tenant,learner)
    marks = await asyncio.to_thread(part_evidence.Evidence,bank,attempts,history,memory)
    tracking = await db.fetch(diagnostics.TRACKING,tenant,[learner])
    return bank,attempts,marks,memory,tracking


async def _next_review(db, tenant, learner, today, *, progress=None, paper_state=None, network_groups=None):
    """Reflect today's notebook queue without displacing original paper corrections."""
    import paper_practice
    import network_papers
    import recall

    # Uncorrected original subparts stay on the original scan. The same
    # family exclusions apply here as when the student opens the exercise.
    open_item = await db.fetchval("""
        SELECT EXISTS (
            SELECT FROM school_paper_checks
            WHERE tenant_id=$1 AND learner_id=$2
            GROUP BY drill_key HAVING NOT bool_or(correct)
        )""",tenant,learner)
    if open_item:
        bank,held,latest=paper_state or await paper_practice._state(db,tenant,learner)
        try:
            groups,_=paper_practice._plan(0,bank,held,latest)
        except HTTPException as exc:
            # A changed bank version may suspend practice. Keep the ordinary
            # lesson usable. The full practice screen will surface the error.
            if exc.status_code!=503:
                raise
        else:
            for group in groups:
                if group["pending"]:
                    return dict(kind="paper",unit=group["unit"],title=group["topic"],
                                pending=group["pending"])

        for group in network_groups or ():
            if group["pending"]:
                return dict(kind="paper",chapter=2,unit=group["unit"],
                            title=network_papers.TITLES[group["unit"]-1],pending=group["pending"])

    notebook = await recall._read(db,tenant,learner,summary=True,warmup=True,today=today)
    warmup = notebook["warmup"]
    if progress is not None:
        progress.update({key:warmup[key] for key in ("day","done","goal","correct","remaining","next_on")})
    if not warmup["queue"]:
        return None
    row = warmup["queue"][0]
    scope={r.get("chapter",1) for r in warmup["queue"]+warmup["results"]}
    extra={"chapter":2 if scope=={2} else 0} if 2 in scope else {}
    return dict(kind="recall",topic=row["topic"],skill=row["skill"],**extra,
                title=row.get("display_topic") or row["topic"],label=row["label"],
                stage=row["stage"],source=row["source"],
                warmup={key:warmup[key] for key in ("day","goal","done")})


async def _read(db, state, who, *, full_map=False, home=False, topic=None, journey=False, networks=False):
    tenant, learner = who["tenant_id"],who["subject_id"]
    today = await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    bank,attempts,marks,memory,tracking = await practice_records(db,tenant,learner)
    queue = _Queue(bank,attempts,today,marks)
    queue.tasks(await followups._list(db,state,who,teacher=False),await practice_sets.current(db,tenant,learner))
    queue.review()
    plan = study_map.Plan(bank, attempts, today, tracking,marks)
    archive=[r["question_id"] for r in await db.fetch(skill_progress.ARCHIVE,tenant,[learner])]
    progress=await asyncio.to_thread(skill_progress.evaluate,today,bank,attempts,marks,archive)
    plan.progress={x["topic"]:x for x in progress}
    plan.overview=skill_progress.summary(progress)
    queue.verify(progress)
    # Reserve the next two unseen families for upcoming checks. A deliberate
    # student choice, a teacher assignment or an existing plan can still use them.
    queue.families.update(skill_progress.reserved(progress))
    held=plan.waiting | {x["topic"] for x in progress if x["next_on"] and x["options"]}
    queue.transfer(same_day=False,held=held)
    plan.enqueue(queue)
    queue.history(memory,tracking)
    queue.daily(await db.fetch(diagnostics.DAILY,tenant,[learner],today))
    queue.transfer(same_day=True,held=held)
    queue.fallback()
    if full_map:
        return plan.detail(queue)
    result=dict(items=queue.items,waiting=queue.waiting,evidence=queue.evidence,review=plan.summary())
    if home:
        import today_focus
        if journey:
            import chapter_run
            import daily_coach
            # Reuse the existing repeatable-read snapshot and evidence. No
            # duplicate exam-history query or a second set of recommendations.
            rows = await chapter_run._latest(db,tenant,learner)
            signals = daily_coach.Practice(today,bank,attempts,marks,tracking,plan=plan)
            lesson = result["journey"] = chapter_run.journey(rows,today,signals)
            network_rows = {}
            paper_state = network_groups = None
            if networks:
                import network_run
                network_rows = await network_run._latest(db,tenant,learner)
                other = result["networks"] = network_run.journey(network_rows,today)
                import paper_practice
                paper_state = await paper_practice._state(db,tenant,learner,None)
                try:
                    network_groups,_ = paper_practice._plan(0,*paper_state,chapter=2)
                    result["network_drills"] = paper_practice.network_overview(network_groups,network_rows)
                except HTTPException as exc:
                    if exc.status_code!=503:
                        raise
                # A read, preview or chapter switch alone cannot replace the
                # current lesson. Use the most recent answer across devices.
                result["lesson_chapter"] = 1
                if network_run.preferred(rows,network_rows,first_finished=lesson["finished"],
                                         second_finished=other["finished"]):
                    result["lesson_chapter"] = 2
                    lesson = other
            active_paper = await db.fetchrow("""
                SELECT title FROM school_timed_sessions
                WHERE tenant_id=$1 AND learner_id=$2 AND status='active' AND deadline>now()
            """, tenant, learner)
            if active_paper:
                result["timed"] = dict(active_paper)
            # Do not interrupt a required task or the middle of a lesson.
            mandatory=any(x["kind"] in ("assigned","set") for x in queue.items)
            if not mandatory and not lesson["resumed"]:
                progress_summary = {}
                result["next_review"]=await _next_review(db,tenant,learner,today,progress=progress_summary,
                                                        paper_state=paper_state,network_groups=network_groups)
                if progress_summary:
                    result["warmup"] = progress_summary
            suggested = lesson.get("focus_topic",lesson.get("topic"))
            if topic is None and suggested in learning_links.LINKS:
                topic = suggested
        result.update(await today_focus.read(db,who,today,topic,bank,attempts,marks,archive,progress,queue,daily_log=journey))
        if journey:
            await chapter_run.practice_week(db,tenant,learner,today,rows,result["week"],networks=network_rows)
    return result


def routes(student, teacher, budget):
    router = APIRouter()

    @router.get("/v1/student-path")
    async def recommended(request: Request, view:Literal["plan","today"]="plan",
                          topic:str|None=Query(None,min_length=1,max_length=40),journey:bool=False,networks:bool=False,who=Depends(student)):
        await budget(request,who,"student-path",90)
        if (journey and view!="today") or (networks and not journey):
            raise HTTPException(422,"Open your learning path from Today.")
        if topic is not None and (view!="today" or topic not in learning_links.LINKS):
            raise HTTPException(422,"Choose a topic from today’s list.")
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,state,who,home=view=="today",topic=topic,journey=journey,networks=networks)

    @router.get("/v1/study-map")
    async def topic_map(request: Request, who=Depends(student)):
        await budget(request,who,"study-map",70)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,state,who,full_map=True)

    return router
