"""Private timed papers. PostgreSQL owns the clock and the saved answers.

Finishing a paper only seals it. No attempt or grading job is created here.
"""
from contextlib import asynccontextmanager
import re
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field


SCHEMA = """
CREATE TABLE school_timed_sessions (
    id uuid PRIMARY KEY, tenant_id text NOT NULL, learner_id text NOT NULL,
    request_id uuid NOT NULL, paper_id text NOT NULL, title text NOT NULL,
    minutes integer NOT NULL CHECK (minutes > 0), marks integer NOT NULL CHECK (marks > 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
    started_at timestamptz NOT NULL, deadline timestamptz NOT NULL,
    closed_at timestamptz, status text NOT NULL DEFAULT 'active',
    UNIQUE (tenant_id, learner_id, request_id),
    CHECK (deadline = started_at + minutes * interval '1 minute'),
    CHECK ((status = 'active' AND closed_at IS NULL) OR
           (status = 'submitted' AND closed_at IS NOT NULL
             AND closed_at >= started_at AND closed_at < deadline) OR
           (status = 'expired' AND closed_at IS NOT NULL AND closed_at = deadline))
);
CREATE UNIQUE INDEX school_timed_active ON school_timed_sessions(tenant_id, learner_id)
    WHERE status = 'active';
CREATE INDEX school_timed_recent ON school_timed_sessions(tenant_id, learner_id, closed_at DESC)
    WHERE status <> 'active';
CREATE TABLE school_timed_items (
    session_id uuid NOT NULL REFERENCES school_timed_sessions(id),
    number integer NOT NULL CHECK (number > 0),
    question_id text NOT NULL REFERENCES school_questions(id),
    max_marks integer NOT NULL CHECK (max_marks > 0), fingerprint text NOT NULL,
    answer text NOT NULL DEFAULT '' CHECK (length(answer) <= 12000),
    flagged boolean NOT NULL DEFAULT false,
    PRIMARY KEY (session_id, question_id), UNIQUE (session_id, number)
);
"""


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    paper_id: str = Field(pattern=r"^(sample|9618_[sw][0-9]{2}_[12][1-3])$")
    request_id: UUID


class Finish(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=0, le=2147483647)


class Save(Finish):
    question_id: str = Field(min_length=1, max_length=128, pattern=r"^[^\x00]+$")
    answer: str = Field(max_length=12000, pattern=r"^[^\x00]*$")
    flagged: bool = Field(strict=True)
    position: int = Field(strict=True, ge=0, le=74)


QUESTION = re.compile(r"(9618_([sw])([0-9]{2})_([12][1-3]))_q([1-9][0-9]?)")


async def _catalogue(db):
    """Return paper_id -> (public descriptor, ordered private question references)."""
    rows = await db.fetch("SELECT id,paper,max_marks,fingerprint FROM school_questions ORDER BY id")
    if len(rows) == 4 and all(row["id"].startswith("demo-") for row in rows):
        return {"sample": (dict(paper_id="sample", title="Sample paper", minutes=6,
                                marks=sum(row["max_marks"] for row in rows), count=4), rows)}

    groups = {}
    for row in rows:
        match = QUESTION.fullmatch(row["id"])
        if match:
            paper_id, season, year, component, number = match.groups()
            groups.setdefault((year, season, component, paper_id), {})[int(number)] = row

    papers = {}
    for key in sorted(groups, reverse=True):
        year, season, component, paper_id = key
        questions = groups[key]
        ordered = [questions[n] for n in sorted(questions)]
        if (max(questions) != len(questions)
                or sum(q["max_marks"] for q in ordered) != 75
                or any(q["paper"] not in (None, int(component[0])) for q in ordered)):
            continue
        series = "May/June" if season == "s" else "Oct/Nov"
        title = f"Paper {component[0]} · {series} 20{year} · 9618/{component}"
        papers[paper_id] = (dict(paper_id=paper_id, title=title, minutes=90 if component[0]=="1" else 120,
                                 marks=75, count=len(ordered)), ordered)
    return papers


async def _expire(db, owner):
    await db.execute("""UPDATE school_timed_sessions
        SET status='expired',closed_at=deadline,revision=revision+1
        WHERE tenant_id=$1 AND learner_id=$2 AND status='active' AND deadline<=clock_timestamp()""",
        *owner)


@asynccontextmanager
async def _locked(request, who):
    owner = who["tenant_id"], who["subject_id"]
    async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
        # Include starts (where no row yet exists) and reads that can expire a paper.
        key = f"timed:{len(owner[0])}:{owner[0]}:{owner[1]}"
        await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618))", key)
        await _expire(db, owner)
        yield db, owner


def _error(code, detail):
    # A rejected late save must still commit the automatic expiry.
    return JSONResponse({"detail": detail}, status_code=code)


async def _session(db, owner, sid, compact_item=None):
    row = await db.fetchrow("""SELECT id,paper_id,title,minutes,marks,revision,position,status,
        CASE WHEN status='active' THEN greatest(0,ceil(extract(epoch FROM deadline-clock_timestamp()))::int)
             ELSE 0 END AS remaining_seconds
        FROM school_timed_sessions WHERE tenant_id=$1 AND learner_id=$2 AND id=$3""", *owner, sid)
    if not row:
        return _error(404, "Paper session not found.")
    result = dict(row)
    if result["status"] == "active" and not result["remaining_seconds"]:
        await _expire(db, owner)
        result.update(status="expired", revision=row["revision"]+1)
    if compact_item and result["status"] == "active":
        item = await db.fetchrow("""SELECT question_id,number,max_marks,answer,flagged
            FROM school_timed_items WHERE session_id=$1 AND question_id=$2""", sid, compact_item)
        fields = ("id", "revision", "position", "remaining_seconds", "status")
        return dict({k: result[k] for k in fields}, item=dict(item))
    items = await db.fetch("""SELECT question_id,number,max_marks,answer,flagged
        FROM school_timed_items WHERE session_id=$1 ORDER BY number""", sid)
    return dict(result, items=[dict(item) for item in items])


async def _start(db, owner, body):
    previous = await db.fetchrow("""SELECT id,paper_id FROM school_timed_sessions
        WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""", *owner, body.request_id)
    if previous:
        if previous["paper_id"] != body.paper_id:
            return _error(409, "This request was used for another paper.")
        return await _session(db, owner, previous["id"])
    if await db.fetchval("""SELECT id FROM school_timed_sessions
            WHERE tenant_id=$1 AND learner_id=$2 AND status='active'""", *owner):
        return _error(409, "Resume your current paper before starting another.")
    papers = await _catalogue(db)
    if body.paper_id not in papers:
        return _error(404, "Paper unavailable.")
    paper, rows = papers[body.paper_id]
    sid = uuid4()
    await db.execute("""WITH stamp AS (SELECT clock_timestamp() AS t)
        INSERT INTO school_timed_sessions
            (tenant_id,learner_id,id,request_id,paper_id,title,minutes,marks,started_at,deadline)
        SELECT $1,$2,$3,$4,$5,$6,$7::int,$8,t,t+$7::int*interval '1 minute' FROM stamp""",
        *owner, sid, body.request_id, body.paper_id, paper["title"], paper["minutes"], paper["marks"])
    await db.executemany("""INSERT INTO school_timed_items
        (session_id,number,question_id,max_marks,fingerprint) VALUES ($1,$2,$3,$4,$5)""",
        [(sid, i, row["id"], row["max_marks"], row["fingerprint"]) for i,row in enumerate(rows,1)])
    return await _session(db, owner, sid)


async def _change(db, owner, sid, body, compact=False):
    row = await db.fetchrow("""SELECT status,revision FROM school_timed_sessions
        WHERE tenant_id=$1 AND learner_id=$2 AND id=$3 FOR UPDATE""", *owner, sid)
    if not row:
        return _error(404, "Paper session not found.")
    saving = isinstance(body, Save)
    if row["status"] != "active":
        if saving:
            return _error(409, "This paper is closed.")
        return await _session(db, owner, sid)
    if row["revision"] != body.revision:
        return _error(409, "This paper has changed. Reload it before continuing.")
    if saving:
        valid = await db.fetchval("""SELECT EXISTS (SELECT FROM school_timed_items
            WHERE session_id=$1 AND question_id=$2) AND EXISTS (SELECT FROM school_timed_items
            WHERE session_id=$1 AND number=$3)""", sid, body.question_id, body.position + 1)
        if not valid:
            return _error(422, "Invalid question or position.")
        changed = await db.fetchval("""UPDATE school_timed_sessions SET position=$2,revision=revision+1
            WHERE id=$1 AND deadline>clock_timestamp() RETURNING id""", sid, body.position)
        if changed:
            await db.execute("""UPDATE school_timed_items SET answer=$3,flagged=$4
                WHERE session_id=$1 AND question_id=$2""", sid, body.question_id, body.answer, body.flagged)
        else:
            await _expire(db, owner)
            return _error(409, "This paper is closed.")
    else:
        await db.execute("""WITH stamp AS (SELECT clock_timestamp() AS t)
            UPDATE school_timed_sessions SET status='submitted',closed_at=t,revision=revision+1
            FROM stamp WHERE id=$1 AND deadline>t""", sid)
    return await _session(db, owner, sid, body.question_id if saving and compact else None)


def routes(student, budget):
    router = APIRouter(prefix="/v1/timed")

    @router.get("")
    async def overview(request: Request, who=Depends(student)):
        await budget(request, who, "timed-read", 120)
        async with _locked(request, who) as (db, owner):
            papers = await _catalogue(db)
            sid = await db.fetchval("""SELECT id FROM school_timed_sessions
                WHERE tenant_id=$1 AND learner_id=$2 AND status='active'""", *owner)
            active = await _session(db, owner, sid) if sid else None
            recent = await db.fetch("""SELECT s.id,s.paper_id,s.title,s.status,s.marks,s.closed_at,
                count(*) AS count,count(*) FILTER (WHERE i.answer ~ '[^[:space:]]') AS answered
                FROM (SELECT * FROM school_timed_sessions WHERE tenant_id=$1 AND learner_id=$2
                    AND status<>'active' ORDER BY closed_at DESC LIMIT 8) s
                JOIN school_timed_items i ON i.session_id=s.id
                GROUP BY s.id,s.paper_id,s.title,s.status,s.marks,s.closed_at ORDER BY s.closed_at DESC""",
                *owner)
            return dict(papers=[p for p,_ in papers.values()],
                        active=active if active and active["status"]=="active" else None,
                        recent=[dict(row) for row in recent])

    @router.post("/start")
    async def start(request: Request, body: Start, who=Depends(student)):
        await budget(request, who, "timed-start", 12)
        async with _locked(request, who) as (db, owner):
            return await _start(db, owner, body)

    @router.get("/{id}")
    async def read(request: Request, id: UUID, who=Depends(student)):
        await budget(request, who, "timed-read", 120)
        async with _locked(request, who) as (db, owner):
            return await _session(db, owner, id)

    @router.post("/{id}/save")
    async def save(request: Request, id: UUID, body: Save, compact: bool=False, who=Depends(student)):
        await budget(request, who, "timed-save", 120)
        async with _locked(request, who) as (db, owner):
            return await _change(db, owner, id, body, compact=compact)

    @router.post("/{id}/finish")
    async def finish(request: Request, id: UUID, body: Finish, who=Depends(student)):
        await budget(request, who, "timed-finish", 30)
        async with _locked(request, who) as (db, owner):
            return await _change(db, owner, id, body)

    return router
