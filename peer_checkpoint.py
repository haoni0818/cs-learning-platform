"""Voluntary, topic-specific exam checks after practising a classmate's card.

A start is a commitment to one fresh question, never a submission or a mark.
Only the first submission of that family can supply a score. No result cache.
"""
import asyncio
from collections import defaultdict
from datetime import date, timedelta

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

import class_relay
import community
import learning_links
from learning_progress import PASS_PERCENT
import part_evidence
import skill_progress
import student_path
from study_map import family
from study_growth import LOCAL


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(min_length=1, max_length=40)
    question_id: str = Field(pattern=community.QID)
    day: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")

    @field_validator("day")
    @classmethod
    def calendar_date(cls, value):
        date.fromisoformat(value)
        return value


# All parameters are derived from the session or the database clock. No title,
# author name, answers, comments or reader details in the public representation.
LIVE = class_relay.MEMBERS + """
, live AS (
    SELECT p.id::text AS card,p.topic,c.learner_id,c.request_id,c.checked_on,c.seq
    FROM school_card_checks c
    JOIN school_community_posts p ON p.tenant_id=c.tenant_id AND p.id::text=c.card_id
    JOIN members r ON r.learner_id=c.learner_id
    JOIN members a ON a.learner_id=p.author_id
    WHERE c.tenant_id=$1 AND ($3::text IS NULL OR c.learner_id=$3)
      AND p.author_id<>c.learner_id AND p.kind='flashcard' AND p.state='published'
      AND c.checked_on BETWEEN $4::date-34 AND $4::date
      AND c.checked_on>=(p.created_at AT TIME ZONE 'Asia/Shanghai')::date
      AND p.topic=ANY($5::text[])
)
"""
RECENT = LIVE + """
SELECT DISTINCT ON (topic) topic,card,request_id,checked_on
FROM live WHERE checked_on>=$4::date-6 ORDER BY topic,checked_on DESC,seq DESC
"""
STARTS = LIVE + """
SELECT s.topic,s.learner_id,s.question_id,s.started_at,s.week_start
FROM school_peer_checkpoints s JOIN live l
  ON l.learner_id=s.learner_id AND s.card_request_id=l.request_id AND l.topic=s.topic
WHERE s.tenant_id=$1 AND s.started_at>=(($4::date-27)::timestamp AT TIME ZONE 'Asia/Shanghai')
  AND s.started_at<=$6::timestamptz
  AND l.checked_on BETWEEN (s.started_at AT TIME ZONE 'Asia/Shanghai')::date-6
                      AND (s.started_at AT TIME ZONE 'Asia/Shanghai')::date
ORDER BY s.started_at DESC
"""
WEEK = timedelta(days=7)


def _row(topic, phase, q=None, start=None, point=None, due=None):
    return dict(topic=topic, chapter=learning_links.CHAPTERS[topic], phase=phase, question_id=q,
                focus=learning_links.FOCUS.get((topic,q),""),
                started_on=start.astimezone(LOCAL).date() if start else None,
                expires_on=(start+WEEK).astimezone(LOCAL).date() if start else None,
                evidence=point, next_on=due)


def _first(attempts):
    result={}
    for q,r in attempts.items():
        f=family(q)
        key=(r["first_at"],r["first_id"],q)
        if f not in result or key<result[f]:
            result[f]=key
    return result


def outcome(start,now,bank,attempts,marks,archived,first):
    topic,q,at=start["topic"],start["question_id"],start["started_at"]
    def result(phase,point=None):
        return _row(topic,phase,q,at,point)
    if (q not in bank or q not in learning_links.LINKS[topic] or family(q) in archived
            or not skill_progress._eligible(topic,q,bank)):
        return result("invalid")
    earliest=first.get(family(q))
    if not earliest or earliest[0]>=at+WEEK:
        return result("expired" if now>=at+WEEK else "open")
    when,aid,stem=earliest
    if stem!=q or when<=at or when>now:
        return result("invalid")
    # A later and higher grade on another submission cannot rescue this check.
    if not any(event[2]==aid for event in attempts[q]["days"] or ()):
        return result("pending")
    for (_,key),point in skill_progress._evidence(topic,q,bank,attempts,marks,aid):
        if key==aid:
            return result("passed" if point["passed"] else "review",point)
    return result("missing")


def _report(now,bank,attempts,marks,archive,recent,starts,blocked):
    today=now.astimezone(LOCAL).date()
    week=today-timedelta(days=today.weekday())
    first=_first(attempts)
    archived={family(q) for q in archive}
    progress=skill_progress.evaluate(today,bank,attempts,marks,archive)
    by_topic={r["topic"]:r for r in progress}
    held=skill_progress.reserved(progress)
    used=set(first)|archived
    reserved={family(s["question_id"]) for s in starts if s["started_at"]+WEEK>now}
    last={}
    for s in starts:
        last.setdefault(s["topic"],s)
    rows=[]
    for t in dict.fromkeys([*last,*recent]):
        past=last.get(t)
        if past:
            row=outcome(past,now,bank,attempts,marks,archived,first)
            if (t not in recent or t in blocked or recent[t]["checked_on"]<week
                    or row["phase"] in ("pending","missing","open")):
                rows.append(row)
                continue
        if t in blocked:
            # A hidden or withdrawn source must never be silently replaced by
            # another receipt for the same topic and week.
            continue
        prior=by_topic.get(t)
        due=prior["next_on"] if prior else None
        if prior and (prior["stage"]=="pending" or due and due>today):
            rows.append(_row(t,"wait",due=due))
            continue
        fresh=[q for q in learning_links.LINKS[t] if q in bank and family(q) not in used
               and skill_progress._eligible(t,q,bank)]
        q=next((q for q in fresh if family(q) not in held|reserved),None)
        rows.append(_row(t,"ready" if q else "wait" if fresh else "empty",q))
    return dict(day=today,percent=PASS_PERCENT,topics=rows)


async def personal(db,tenant,who,allowed,now):
    day=now.astimezone(LOCAL).date()
    week=day-timedelta(days=day.weekday())
    if not await db.fetchval(class_relay.MEMBERS+"SELECT EXISTS(SELECT 1 FROM members WHERE learner_id=$3)",
                             tenant,allowed,who):
        raise HTTPException(403,"Paper checks unavailable for this account.")
    args=(tenant,allowed,who,day,list(learning_links.LINKS))
    recent={r["topic"]:r for r in await db.fetch(RECENT,*args)}
    starts=await db.fetch(STARTS,*args,now)
    if not recent and not starts:
        return dict(day=day,percent=PASS_PERCENT,topics=[]),recent
    blocked={r["topic"] for r in await db.fetch("""SELECT topic FROM school_peer_checkpoints
               WHERE tenant_id=$1 AND learner_id=$2 AND week_start=$3""",tenant,who,week)}
    bank,attempts,marks,_,_=await student_path.practice_records(db,tenant,who)
    archive=[r["question_id"] for r in await db.fetch(skill_progress.ARCHIVE,tenant,[who])]
    report=await asyncio.to_thread(_report,now,bank,attempts,marks,archive,recent,starts,blocked)
    return report,recent


def _aggregate(now,bank,records,private):
    learners=set()
    passed=assessed=0
    for owner,data in records.items():
        attempts={r["question_id"]:r for r in data["attempts"]}
        marks=part_evidence.Evidence(bank,attempts,(),())
        first=_first(attempts)
        archived={family(q) for q in data["archive"]}
        for s in data["starts"]:
            earliest=first.get(family(s["question_id"]))
            if not earliest or earliest[1] in private:
                continue
            phase=outcome(s,now,bank,attempts,marks,archived,first)["phase"]
            if phase in ("passed","review"):
                assessed+=1
                passed+=int(phase=="passed")
                learners.add(owner)
    if len(learners)<3:
        return dict(ready=False)
    return dict(ready=True,learners=len(learners),assessed=assessed,passed=passed)


async def classroom(db,tenant,allowed,now):
    day=now.astimezone(LOCAL).date()
    records=defaultdict(lambda:defaultdict(list))
    for row in await db.fetch(STARTS,tenant,allowed,None,day,list(learning_links.LINKS),now):
        records[row["learner_id"]]["starts"].append(row)
    if len(records)<3:
        return dict(ready=False)
    ids=list(records)
    bank={r["id"]:r for r in await db.fetch(student_path.BANK)}
    for row in await db.fetch(skill_progress._batch(student_path.ATTEMPTS),tenant,ids,PASS_PERCENT):
        records[row["owner"]]["attempts"].append(row)
    for row in await db.fetch(skill_progress.ARCHIVE,tenant,ids):
        records[row["owner"]]["archive"].append(row["question_id"])
    private={r["id"] for r in await db.fetch("""SELECT id FROM school_attempts
              WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND practice_only""",tenant,ids)}
    return await asyncio.to_thread(_aggregate,now,bank,records,private)


def changed():
    return HTTPException(409,"The list changed. Choose another question.")


async def _begin(db,tenant,user,allowed,body):
    now=await db.fetchval("SELECT clock_timestamp()")
    report,recent=await personal(db,tenant,user,allowed,now)
    day=report["day"]
    row=next((v for v in report["topics"] if v["topic"]==body.topic),None)
    if body.day!=day.isoformat() or not row or body.question_id!=row["question_id"]:
        raise changed()
    if row["phase"]=="open":
        return row
    if row["phase"]!="ready":
        raise changed()
    receipt=recent[body.topic]
    # Hold the source against concurrent moderation until the start commits.
    if not await db.fetchval("""SELECT true FROM school_community_posts WHERE tenant_id=$1
        AND id::text=$2 AND state='published' AND topic=$3 FOR SHARE""",tenant,receipt["card"],body.topic):
        raise changed()
    stamp=await db.fetchval("""INSERT INTO school_peer_checkpoints
        (tenant_id,learner_id,week_start,topic,question_id,card_request_id)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING started_at""",
        tenant,user,day-timedelta(days=day.weekday()),body.topic,body.question_id,receipt["request_id"])
    if not stamp or stamp.astimezone(LOCAL).date()!=day:
        raise changed()
    return _row(body.topic,"open",body.question_id,stamp)


def routes(student,teacher,budget):
    router=APIRouter()

    @router.get("/v1/community/checkpoint")
    async def view(request:Request,who=Depends(student)):
        await budget(request,who,"peer-checkpoint",90)
        state=request.app.state
        tenant=who["tenant_id"]
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            report,_=await personal(db,tenant,who["subject_id"],class_relay.roster(state,tenant),
                                    await db.fetchval("SELECT current_timestamp"))
            return report

    @router.post("/v1/community/checkpoint")
    async def begin(body:Start,request:Request,who=Depends(student)):
        await budget(request,who,"checkpoint-start",45)
        state=request.app.state
        tenant,user=who["tenant_id"],who["subject_id"]
        key=f"{len(tenant)}:{tenant}:{user}"
        for retry in range(12):
            try:
                async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read"):
                    # Never read from a snapshot taken before waiting for another
                    # start. Release the connection and retry with a new snapshot.
                    if await db.fetchval("SELECT pg_try_advisory_xact_lock(hashtextextended($1,9618040))",key):
                        return await _begin(db,tenant,user,class_relay.roster(state,tenant),body)
            except asyncpg.SerializationError:
                pass
            await asyncio.sleep(min(.015*(retry+1),.12))
        raise HTTPException(503,"Another check is starting. Please wait.")

    @router.get("/v1/community/checkpoint/first")
    async def first(request:Request,topic:str,question_id:str,who=Depends(student)):
        """Resolve an explicit request for feedback in the student's own journal.

        Keep row IDs off the board. Only an active, scored checkpoint may
        deep-link to this answer, even if a later submission scored better.
        """
        await budget(request,who,"checkpoint-first",45)
        state=request.app.state
        tenant,user=who["tenant_id"],who["subject_id"]
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            report,_=await personal(db,tenant,user,class_relay.roster(state,tenant),
                                    await db.fetchval("SELECT current_timestamp"))
            if not any(t["topic"]==topic and t["question_id"]==question_id
                       and t["phase"] in ("passed","review","missing") for t in report["topics"]):
                raise HTTPException(404,"First-attempt feedback not available yet.")
            aid=await db.fetchval("""SELECT id FROM school_attempts WHERE tenant_id=$1
                  AND learner_id=$2 AND question_id=$3 ORDER BY created_at,id LIMIT 1""",tenant,user,question_id)
            return {"id":str(aid)}

    @router.get("/v1/teacher/community/checkpoint")
    async def overview(request:Request,who=Depends(teacher)):
        await budget(request,who,"teacher-checkpoint",90)
        state=request.app.state
        tenant=who["tenant_id"]
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await classroom(db,tenant,class_relay.roster(state,tenant),
                                   await db.fetchval("SELECT current_timestamp"))

    return router
