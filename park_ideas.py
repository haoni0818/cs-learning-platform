"""Local class park ideas and teacher-reviewed, self-contained GLB exhibits.

Briefs never leave this service except for authenticated teacher review. There
is no generation service, external fetch, user-chosen filename or public URL.
"""
import json
import re
import struct
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from class_relay import MEMBERS
import park_membership as park


MAX_GLB = 12 * 1024 * 1024
PUBLISH_PATH = re.compile(
    r"/v1/teacher/park/ideas/[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}/publish"
)
SCHEMA = f"""
CREATE TABLE school_park_ideas(
    tenant_id text NOT NULL, learner_id text NOT NULL,
    chapter smallint NOT NULL DEFAULT 1 CHECK(chapter=1),
    id uuid NOT NULL, request_id uuid NOT NULL,
    brief text NOT NULL CHECK(char_length(brief) BETWEEN 10 AND 160),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    status text NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending','rejected','published','hidden')),
    slot smallint, model bytea,
    PRIMARY KEY(tenant_id,id),
    UNIQUE(tenant_id,learner_id,request_id),
    UNIQUE(tenant_id,slot),
    CHECK((status='published' AND slot IS NOT NULL AND slot BETWEEN 0 AND 6
            AND model IS NOT NULL AND octet_length(model) BETWEEN 28 AND {MAX_GLB})
       OR (status<>'published' AND slot IS NULL AND model IS NULL))
);
CREATE UNIQUE INDEX school_park_one_idea
    ON school_park_ideas(tenant_id,learner_id,chapter) WHERE status<>'rejected';
"""

# Conservative input filter, not a guarantee of anonymity. A teacher must review
# the text locally before sharing any derivative work.
_CONTACT = re.compile(
    r"\b(?:https?|www|ftp|email|address|phone|wechat|whatsapp|postcode|postal|zip|"
    r"street|st|road|rd|avenue|ave|lane|ln|boulevard|blvd|drive|dr|suite|apartment|"
    r"apt|flat|district|p[. ]*o[. ]*box|room\s*\d+)\b|"
    r"\.[a-z]{2,}\b|(?:\d[ .\-]*){4}|\b(?:dot|at)\s+(?:com|org|net|edu|cn)\b",
    re.I,
)


class Idea(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    brief: str = Field(strict=True, min_length=10, max_length=160)
    request_id: UUID

    @field_validator("brief")
    @classmethod
    def validate_brief(cls, raw):
        value = raw.strip()
        if (not re.fullmatch(r"[A-Za-z0-9 ,.'!?()\-]{10,160}", value)
                or len(re.findall(r"[a-zA-Z]{2,}", value)) < 2 or _CONTACT.search(value)):
            raise ValueError("Use a short English art description without contact details.")
        return value


async def _lock(db, tenant):
    # All placement, idea and moderation writes in the pilot share this short
    # per-class transaction lock. Never wait on file uploads inside the lock.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1::text,9618050))", tenant)


async def _active(db, tenant, learner):
    return await db.fetchval("""
        SELECT status FROM school_park_ideas WHERE tenant_id=$1 AND learner_id=$2
            AND chapter=1 AND status<>'rejected'""", tenant, learner)


async def place(db, who, body, *, allowed=None):
    tenant, learner = park._scope(who, "student")
    async with db.transaction():
        await _lock(db, tenant)
        if await _active(db, tenant, learner):
            raise HTTPException(409, "Your chapter reward is already in use")
        return await park.add(db, who, body, allowed=allowed)


async def submit(db, who, body: Idea, *, allowed=None):
    tenant, learner = park._scope(who, "student")
    async with db.transaction():
        await _lock(db, tenant)
        gate = await park.chapter_status(db, who, 1, allowed=allowed)
        if not gate["earned"]:
            raise HTTPException(403, "Complete Chapter 1 first")
        replay = await db.fetchval("""
            SELECT brief=$4 FROM school_park_ideas
             WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
            tenant, learner, body.request_id, body.brief)
        if replay:
            return  # A replay must not resubmit a rejected brief.
        if replay is False or not gate["can_submit"] or await _active(db, tenant, learner):
            raise HTTPException(409, "Your chapter reward or request is already in use")
        await db.execute("""
            INSERT INTO school_park_ideas(tenant_id,learner_id,id,request_id,brief)
            VALUES ($1,$2,$3,$4,$5)""", tenant, learner, uuid4(), body.request_id, body.brief)


async def student_state(db, who, allowed):
    """Single snapshot for class scenery and the viewer's own entitlement."""
    tenant, learner = park._scope(who, "student")
    async with db.transaction(isolation="repeatable_read", readonly=True):
        scene = await park.read(db, who, allowed=allowed)
        gate = await park.chapter_status(db, who, 1, allowed=allowed)
        status = await _active(db, tenant, learner)
        exhibits = await db.fetch(MEMBERS + """
            SELECT i.id, i.slot FROM school_park_ideas i
            JOIN members m ON m.learner_id=i.learner_id
            WHERE i.tenant_id=$1 AND i.status='published' ORDER BY i.slot
        """, tenant, allowed)
        return dict(objects=scene["objects"], earned=gate["earned"],
                    can_submit=gate["can_submit"] and status is None,
                    pending=status=="pending", exhibits=[dict(row) for row in exhibits])


async def exhibit(db, who, exhibit_id, allowed):
    role = who.get("role")
    if role not in ("student", "teacher"):
        raise HTTPException(403, "Access denied")
    tenant, subject = park._scope(who, role)
    model = await db.fetchval(MEMBERS + """
        SELECT i.model FROM school_park_ideas i
        JOIN members m ON m.learner_id=i.learner_id
        WHERE i.tenant_id=$1 AND i.status='published' AND i.id=$3
          AND ($4::boolean OR EXISTS(SELECT 1 FROM members WHERE learner_id=$5))
    """, tenant, allowed, exhibit_id, role=="teacher", subject)
    if model is None:
        raise HTTPException(404, "Exhibit not available")
    return model


async def queue(db, who):
    tenant, _ = park._scope(who, "teacher")
    rows = await db.fetch("""
        SELECT id,brief,status,slot FROM school_park_ideas WHERE tenant_id=$1
        ORDER BY (status='pending') DESC, created_at DESC, id
    """, tenant)
    return {"items": [dict(row) for row in rows]}


async def review(db, who, idea_id, action, model=None):
    tenant, _ = park._scope(who, "teacher")
    transitions = {"reject": (["pending"], "rejected"),
                   "hide": (["published"], "hidden"),
                   "publish": (["pending", "hidden"], "published")}
    sources, target = transitions[action]
    slot = None
    if action == "publish":
        check_glb(model)
    async with db.transaction():
        await _lock(db, tenant)
        if action == "publish":
            slot = await db.fetchval("""
                SELECT n FROM generate_series(0,6) n
                WHERE NOT EXISTS(SELECT 1 FROM school_park_ideas WHERE tenant_id=$1 AND slot=n)
                ORDER BY n LIMIT 1""", tenant)
            if slot is None:
                raise HTTPException(409, "All seven exhibition spaces are in use")
        row = await db.fetchrow("""
            UPDATE school_park_ideas SET status=$3, slot=$4, model=$5
            WHERE tenant_id=$1 AND id=$2 AND status=ANY($6::text[])
            RETURNING id,brief,status,slot
        """, tenant, idea_id, target, slot, model, sources)
        if not row:
            raise HTTPException(409, "No matching idea in the required state")
        return dict(row)


def _no_links(pairs):
    data = {}
    for key, value in pairs:
        if key.casefold() in ("uri", "url") or key in data:
            raise ValueError
        data[key] = value
    return data


def _integer(value, lo, hi):
    if type(value) is not int or not lo <= value <= hi:
        raise ValueError
    return value


def check_glb(data):
    """Check one GLB 2.0 JSON chunk and its single, local binary buffer."""
    if not data or len(data) > MAX_GLB:
        raise HTTPException(413 if data else 422, "Expected a GLB up to 12 MiB")
    try:
        magic, version, size, length, kind = struct.unpack_from("<4sIII4s", data)
        if ((magic, version, size, kind) != (b"glTF", 2, len(data), b"JSON")
                or length % 4 or length > 2 * 1024 * 1024):
            raise ValueError
        end = 20 + length
        n, tag = struct.unpack_from("<I4s", data, end)
        if tag != b"BIN\0" or n % 4 or end + 8 + n != size:
            raise ValueError
        doc = json.loads(data[20:end].decode("utf8"), object_pairs_hook=_no_links)
        buffers = doc["buffers"]
        if (doc["asset"]["version"] != "2.0" or not isinstance(buffers, list)
                or len(buffers) != 1 or not isinstance(doc["meshes"], list) or not doc["meshes"]):
            raise ValueError
        used = _integer(buffers[0]["byteLength"], max(1, n - 3), n)
        views, images = doc["bufferViews"], doc.get("images", [])
        if not isinstance(views, list) or not views or not isinstance(images, list):
            raise ValueError
        spans = []
        for view in views:
            _integer(view["buffer"], 0, 0)
            offset = _integer(view.get("byteOffset", 0), 0, used)
            count = _integer(view["byteLength"], 1, used - offset)
            start = end + 8 + offset
            spans.append(memoryview(data)[start:start+count])
        for image in images:
            content = spans[_integer(image["bufferView"], 0, len(spans) - 1)]
            if image["mimeType"] == "image/png":
                if content[:8] != b"\x89PNG\r\n\x1a\n" or content[12:16] != b"IHDR":
                    raise ValueError
            elif image["mimeType"] == "image/jpeg":
                if content[:3] != b"\xff\xd8\xff":
                    raise ValueError
            else:
                raise ValueError
    except (ValueError, KeyError, AttributeError, TypeError, struct.error, RecursionError):
        raise HTTPException(422, "Use a self-contained GLB 2.0 file with PNG or JPEG textures") from None
