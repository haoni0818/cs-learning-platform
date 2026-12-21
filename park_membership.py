"""Class park pilot. No routes or production migrations register this module yet.

One tenant represents one class. Pass an acquired asyncpg connection, the
authenticated principal and, for local previews, the server's roster restriction.
Neither a placement nor a moderation request can select a tenant or learner.
"""

from typing import Literal, get_args
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from class_relay import MEMBERS


Asset = Literal["bench", "flowers", "kite", "cherry", "lights",
                "picnic", "boat", "books", "swing", "tent"]
OBJECTS = frozenset(get_args(Asset))


class Placement(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    chapter: int = Field(strict=True, ge=1, le=12)
    object: Asset
    request_id: UUID


class Moderation(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    object: Asset
    action: Literal["hide", "restore"]
    revision: int = Field(strict=True, ge=1, le=2147483647)


# Only compile-time literal IDs are interpolated. Hiding preserves both unique
# slots so a retry cannot recreate the object or spend the chapter twice.
SCHEMA = f"""
CREATE TABLE school_park_objects(
    tenant_id text NOT NULL,
    learner_id text NOT NULL,
    chapter smallint NOT NULL CHECK (chapter = 1),
    object_key text NOT NULL CHECK (object_key IN {get_args(Asset)}),
    request_id uuid NOT NULL,
    approved boolean NOT NULL DEFAULT true,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY(tenant_id,learner_id,chapter),
    UNIQUE(tenant_id,object_key),
    UNIQUE(tenant_id,learner_id,request_id)
);
"""


def _scope(who, role):
    if not who or who.get("role") != role:
        raise HTTPException(403, "Access denied")
    tenant, subject = who.get("tenant_id"), who.get("subject_id")
    if not all(isinstance(key, str) and key.strip() for key in (tenant, subject)):
        raise HTTPException(403, "Access denied")
    return tenant, subject


# This receipt ledger is exclusively for Chapter 1. There is no fallback to
# self-assessments, practice totals or XP until Chapters 2–12 have real sources.
_STATUS = MEMBERS + """
SELECT EXISTS(SELECT 1 FROM members WHERE learner_id=$3) AS permitted,
       (SELECT count(DISTINCT (unit,step))=30 FROM school_chapter_checks
        WHERE tenant_id=$1 AND learner_id=$3 AND correct AND
            ((unit BETWEEN 1 AND 6 AND step BETWEEN 0 AND 3)
              OR (unit=7 AND step BETWEEN 0 AND 5))) AS earned,
       EXISTS(SELECT 1 FROM school_park_objects
              WHERE tenant_id=$1 AND learner_id=$3 AND chapter=1) AS spent
"""


async def chapter_status(db, who, chapter, *, allowed=None):
    tenant, learner = _scope(who, "student")
    if type(chapter) is not int or chapter not in range(1, 13):
        raise HTTPException(422, "Invalid chapter")
    if chapter != 1:
        return dict(chapter=chapter, available=False, earned=False, can_submit=False)
    row = await db.fetchrow(_STATUS, tenant, allowed, learner)
    if not row["permitted"]:
        raise HTTPException(403, "Access denied")
    return dict(chapter=1, available=True, earned=row["earned"],
                can_submit=row["earned"] and not row["spent"])


async def add(db, who, body: Placement, *, allowed=None):
    """Approve allowlisted scenery immediately. A replay never changes visibility."""
    tenant, learner = _scope(who, "student")
    async with db.transaction():
        gate = await chapter_status(db, who, body.chapter, allowed=allowed)
        if not gate["available"]:
            raise HTTPException(409, "Chapter rewards are not available yet")
        if not gate["earned"]:
            raise HTTPException(403, "Complete all chapter checks first")
        if gate["can_submit"]:
            inserted = await db.fetchval("""
                INSERT INTO school_park_objects
                    (tenant_id,learner_id,chapter,object_key,request_id)
                VALUES ($1,$2,$3,$4,$5)
                ON CONFLICT DO NOTHING RETURNING true""",
                tenant, learner, body.chapter, body.object, body.request_id)
            if inserted:
                return {"saved": True}
        # Under READ COMMITTED a fresh statement sees the winning transaction,
        # even when it committed while the unique index was resolving a race.
        replay = await db.fetchval("""
            SELECT true FROM school_park_objects
             WHERE tenant_id=$1 AND learner_id=$2 AND chapter=$3
               AND object_key=$4 AND request_id=$5""",
            tenant, learner, body.chapter, body.object, body.request_id)
        if not replay:
            raise HTTPException(409, "Chapter or object already used")
        return {"saved": True}


async def read(db, who, *, allowed=None):
    """Class scenery only. No owners, submission order, timestamps or progress."""
    tenant, learner = _scope(who, "student")
    keys = await db.fetchval(MEMBERS + """
        SELECT ARRAY(
            SELECT p.object_key FROM school_park_objects p
            JOIN members m ON m.learner_id=p.learner_id
            WHERE p.tenant_id=$1 AND p.approved ORDER BY p.object_key
        ) WHERE EXISTS(SELECT 1 FROM members WHERE learner_id=$3)
    """, tenant, allowed, learner)
    if keys is None:
        raise HTTPException(403, "Access denied")
    return {"objects": keys}


async def teacher_view(db, who):
    tenant, _ = _scope(who, "teacher")
    rows = await db.fetch("""
        SELECT object_key AS object, approved, revision
        FROM school_park_objects WHERE tenant_id=$1 ORDER BY object_key
    """, tenant)
    return {"items": [dict(row) for row in rows]}


async def moderate(db, who, body: Moderation):
    tenant, _ = _scope(who, "teacher")
    row = await db.fetchrow("""
        UPDATE school_park_objects SET approved=$3, revision=revision+1
        WHERE tenant_id=$1 AND object_key=$2 AND approved<>$3 AND revision=$4
        RETURNING object_key AS object, approved, revision
    """, tenant, body.object, body.action == "restore", body.revision)
    if not row:
        raise HTTPException(409, "Refresh the park before changing this object")
    return dict(row)
