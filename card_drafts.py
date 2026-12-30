"""Explicitly saved student flashcards. Never visible to moderation until sent."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from as_cards import BY_ID, TOPICS
import class_relay
import community


LIMIT = 12


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=0, le=2147483646)
    topic: str = Field(min_length=1, max_length=40)
    title: str = Field(max_length=120)
    body: str = Field(max_length=2000)
    parent_id: UUID | None = None


class Send(Draft):
    request_id: UUID
    consent: StrictBool


def validate(request, data):
    if data.topic not in TOPICS:
        raise HTTPException(422, "Choose a topic from this course.")
    if not (data.title.strip() or data.body.strip()):
        raise HTTPException(422, "Write a question or answer before saving.")
    if isinstance(data, Send) and (not data.revision or not data.consent
                                 or not data.title.strip() or not data.body.strip()):
        raise HTTPException(422, "Complete both sides and confirm consent before submitting.")
    community._screen(request, data.title, data.body, data.topic)


def missing():
    return HTTPException(404, "Draft not found.")


def conflict():
    return HTTPException(409, "Draft changed elsewhere. You can save your text as a new draft.")


COLUMNS = "draft_id AS id,revision,topic,title,updated_at,parent_id"
SCOPE = " FROM school_card_drafts WHERE tenant_id=$1 AND learner_id=$2"
KEY = SCOPE + " AND draft_id=$3"


async def _current(db, tenant, user, draft_id):
    # Serialize writes for a single writer, including first saves racing for
    # the last free slot. The next statement sees the last commit.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618043))",
                     f"{len(tenant)}:{tenant}:{user}")
    return await db.fetchrow("SELECT revision,state,topic,title,body,submit_request_id,parent_id" + KEY,
                             tenant, user, draft_id)


async def save(db, tenant, user, draft_id, data):
    args = tenant, user, draft_id
    row = await _current(db, *args)
    values = data.topic, data.title, data.body
    if not row:
        if data.revision:
            raise missing()
        if data.parent_id:
            await community._revision_source(db,tenant,user,data.parent_id,"flashcard",None)
            if await db.fetchval("""SELECT EXISTS (SELECT FROM school_community_posts
                    WHERE tenant_id=$1 AND author_id=$2 AND parent_id=$3)""",tenant,user,data.parent_id):
                raise HTTPException(409,"A newer version is in My posts.")
        if await db.fetchval("SELECT count(*)" + SCOPE + " AND state='active'", tenant, user) >= LIMIT:
            raise HTTPException(409, "You have 12 drafts. Submit or delete one first.")
        await db.execute("""INSERT INTO school_card_drafts
            (tenant_id,learner_id,draft_id,topic,title,body,parent_id) VALUES($1,$2,$3,$4,$5,$6,$7)""",
            *args, *values, data.parent_id)
    else:
        if row["state"] != "active" or row["parent_id"] != data.parent_id:
            raise conflict()
        if data.revision != row["revision"]:
            if (row["revision"] == data.revision + 1
                    and (row["topic"],row["title"],row["body"]) == values):
                return dict(id=draft_id, revision=row["revision"])
            raise conflict()
        await db.execute("""UPDATE school_card_drafts SET revision=revision+1,topic=$4,title=$5,
            body=$6,updated_at=clock_timestamp() WHERE tenant_id=$1 AND learner_id=$2 AND draft_id=$3""",
            *args, *values)
    return dict(id=draft_id, revision=data.revision+1)


async def _erase(db, tenant, user, draft_id, request_id=None):
    # Retain only a consumed version token, so delayed writes cannot revive
    # the original text. A sent post is the sole copy in the moderation flow.
    await db.execute("""UPDATE school_card_drafts SET revision=revision+1,state=$4,
        topic='',title='',body='',parent_id=NULL,submit_request_id=$5,updated_at=clock_timestamp()
        WHERE tenant_id=$1 AND learner_id=$2 AND draft_id=$3""",
        tenant, user, draft_id, "submitted" if request_id else "discarded", request_id)


async def discard(db, tenant, user, draft_id, revision):
    row = await _current(db, tenant, user, draft_id)
    if not row:
        raise missing()
    if row["state"] == "active" and revision == row["revision"]:
        await _erase(db, tenant, user, draft_id)
    elif row["state"] != "discarded" or row["revision"] != revision+1:
        raise conflict()
    return dict(ok=True)


async def submit(db, tenant, user, draft_id, data):
    row = await _current(db, tenant, user, draft_id)
    if not row:
        raise missing()
    content = community.Contribution(kind="flashcard",topic=data.topic,title=data.title,
                                     body=data.body,request_id=data.request_id,parent_id=data.parent_id)
    if (row["state"] == "submitted" and row["revision"] == data.revision+1
            and row["submit_request_id"] == data.request_id):
        return await community._receipt(db,tenant,user,content)
    if (row["state"] != "active" or row["revision"] != data.revision
            or row["parent_id"] != data.parent_id):
        raise conflict()
    # A receipt for a different draft (or the ordinary form) cannot consume
    # this draft. Any validation failure rolls the entire transaction back.
    result = await community._submit(db,tenant,user,content,allow_replay=False)
    await _erase(db,tenant,user,draft_id,data.request_id)
    return result


async def _identity(db, state, who):
    tenant, user = who["tenant_id"], who["subject_id"]
    if not await db.fetchval(class_relay.MEMBERS+"SELECT EXISTS(SELECT FROM members WHERE learner_id=$3)",
                             tenant,class_relay.roster(state,tenant),user):
        raise HTTPException(403,"Drafts unavailable for this account.")
    return tenant,user


def _display(row):
    item = dict(row)
    if not item["parent_id"]:
        del item["parent_id"]
    return item


def routes(student,budget):
    router = APIRouter(prefix="/v1/community/drafts")

    @router.get("/examples")
    async def examples(request: Request,topic: str=Query(max_length=40),who=Depends(student)):
        await budget(request,who,"draft-examples",90)
        if topic not in TOPICS:
            raise HTTPException(422, "Choose a topic from this course.")
        return dict(topic=topic,items=[dict(front=BY_ID[k]["front"],back=BY_ID[k]["back"])
                                      for k in TOPICS[topic]])

    @router.get("")
    async def index(request: Request,who=Depends(student)):
        await budget(request,who,"draft-read",120)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            ids = await _identity(db,request.app.state,who)
            rows = await db.fetch("SELECT "+COLUMNS+SCOPE+
                                  " AND state='active' ORDER BY updated_at DESC,draft_id LIMIT $3",*ids,LIMIT)
            return dict(items=[_display(r) for r in rows],limit=LIMIT)

    @router.get("/{draft_id}")
    async def open_one(draft_id: UUID,request: Request,who=Depends(student)):
        await budget(request,who,"draft-read",120)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            ids = await _identity(db,request.app.state,who)
            row = await db.fetchrow("SELECT "+COLUMNS+",body"+KEY+" AND state='active'",*ids,draft_id)
            if not row:
                raise missing()
            item = _display(row)
            if row["parent_id"]:
                parent = await db.fetchrow("""SELECT title,body,topic,review_note AS reason,
                        EXISTS(SELECT FROM school_community_posts c
                               WHERE c.tenant_id=$1 AND c.parent_id=$3) AS has_revision
                        FROM school_community_posts
                        WHERE tenant_id=$1 AND author_id=$2 AND id=$3""",*ids,row["parent_id"])
                if not parent:
                    raise missing()
                item["previous"] = {k:parent[k] for k in ("title","body","topic","reason")}
                if parent["has_revision"]:
                    item["has_revision"] = True
            return item

    @router.put("/{draft_id}")
    async def persist(draft_id: UUID,data: Draft,request: Request,who=Depends(student)):
        await budget(request,who,"draft-write",60)
        validate(request,data)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            ids = await _identity(db,request.app.state,who)
            return await save(db,*ids,draft_id,data)

    @router.delete("/{draft_id}")
    async def remove(draft_id: UUID,request: Request,revision: int=Query(ge=1, le=2147483646),who=Depends(student)):
        await budget(request,who,"draft-write",60)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            ids = await _identity(db,request.app.state,who)
            return await discard(db,*ids,draft_id,revision)

    @router.post("/{draft_id}/submit")
    async def send(draft_id: UUID,data: Send,request: Request,who=Depends(student)):
        await budget(request,who,"community_post",12)
        validate(request,data)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            ids = await _identity(db,request.app.state,who)
            return await submit(db,*ids,draft_id,data)

    return router
