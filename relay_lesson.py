"""Three worked examples before the first peer card. No copies of student work."""
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StrictStr, field_validator

from as_cards import BY_ID, TOPICS
import class_relay
import community


# Deliberate progressions, e.g. read the bits, reinterpret the sign, choose
# the minimum colour depth. Only immutable, locally authored card IDs.
EXAMPLES = {
    1: ("ch1-02", "ch1-06", "ch1-12"),
    2: ("as-02-01-1", "as-02-04-1", "as-02-07-1"),
    3: ("as-03-09-1", "as-03-10-1", "as-03-11-1"),
    4: ("as-04-01-1", "as-04-02-1", "as-04-03-1"),
    5: ("as-05-04-1", "as-05-05-1", "as-05-06-1"),
    6: ("as-06-01-1", "as-06-02-1", "as-06-03-1"),
    7: ("as-07-01-1", "as-07-03-1", "as-07-04-1"),
    8: ("as-08-01-1", "as-08-03-1", "as-08-04-1"),
    9: ("as-09-03-1", "as-09-04-1", "as-09-01-1"),
    10: ("as-10-03-1", "as-10-02-1", "as-10-01-1"),
    11: ("as-11-02-1", "as-11-03-1", "as-11-04-1"),
    12: ("as-12-03-1", "as-12-04-1", "as-12-06-1"),
}


class Selection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    revision: int = Field(strict=True, ge=0, le=2147483646)
    request_id: UUID
    card_ids: list[StrictStr] = Field(max_length=3)

    @field_validator("start")
    @classmethod
    def calendar_date(cls, value):
        date.fromisoformat(value)
        return value


def eligible(chapter, ids):
    return (len(ids) == 3 and all(i in BY_ID for i in ids)
            and len({BY_ID[i]["topic"] for i in ids}
                    & set(class_relay.CHAPTER_TOPICS[chapter])) == 3)


def card(key):
    data = BY_ID[key]
    return dict(id=key, topic=data["topic"], title=data["front"], body=data["back"], starter=True)


CURRENT = """
SELECT revision,card_ids FROM school_relay_lessons
WHERE tenant_id=$1 AND week_start=$2 ORDER BY revision DESC LIMIT 1
"""

PERSONAL = class_relay.MEMBERS + """
SELECT k.id,coalesce(i.saved,false) AS saved,
       EXISTS (SELECT FROM school_card_checks c WHERE c.tenant_id=$1 AND c.learner_id=$3
          AND c.card_id=k.id AND c.checked_on BETWEEN $5::date AND $6::date) AS checked
FROM unnest($4::text[]) AS k(id)
LEFT JOIN school_community_interactions i ON i.tenant_id=$1 AND i.learner_id=$3 AND i.item_id=k.id
WHERE EXISTS (SELECT FROM members WHERE learner_id=$3)
"""


async def lesson(db, tenant, user, allowed=None, today=None):
    day = today or await db.fetchval(class_relay.DAY)
    start, _, chapter = class_relay.week(day)
    row = await db.fetchrow(CURRENT, tenant, start)
    custom = row and row["card_ids"]
    ids = custom or EXAMPLES[chapter]
    if not eligible(chapter, ids):
        raise HTTPException(503, "This week’s examples are unavailable.")
    result = dict(start=start, chapter=chapter, revision=row["revision"] if row else 0,
                  source="teacher" if custom else "system", cards=[card(k) for k in ids])
    if user is None:
        result["choices"] = [card(k) for t in class_relay.CHAPTER_TOPICS[chapter] for k in TOPICS[t]]
    else:
        flags = {r["id"]: r for r in await db.fetch(PERSONAL, tenant, allowed, user, ids, start, day)}
        if not flags:
            raise HTTPException(403, "This account cannot join the class relay.")
        for item in result["cards"]:
            flag = flags[item["id"]]
            item.update(saved=flag["saved"], checked=flag["checked"])
    return result


def stale():
    return HTTPException(409, "This week’s selection has changed. Check the newest version.")


async def publish(db, tenant, body):
    # Serialize only the rare teacher writes, using a fresh read-committed
    # snapshot after the lock. Even a late retry cannot restore a withdrawn set.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618041))", tenant)
    start, _, chapter = class_relay.week(await db.fetchval(
        "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date"))
    if body.start != start.isoformat():
        raise stale()
    old = await db.fetchrow("""SELECT week_start,revision,card_ids FROM school_relay_lessons
                               WHERE tenant_id=$1 AND request_id=$2""", tenant, body.request_id)
    if old:
        if (old["week_start"] != start or old["revision"] != body.revision + 1
                or old["card_ids"] != body.card_ids):
            raise stale()
        return dict(revision=old["revision"], replayed=True)
    if body.card_ids and not eligible(chapter, body.card_ids):
        raise HTTPException(422, "Pick three examples on different topics in this chapter.")
    row = await db.fetchrow(CURRENT, tenant, start)
    if (row["revision"] if row else 0) != body.revision:
        raise stale()
    if body.card_ids == (row["card_ids"] if row else []):
        raise HTTPException(409, "No changes. See the current selection.")
    revision = body.revision + 1
    await db.execute("""INSERT INTO school_relay_lessons
        (tenant_id,week_start,revision,request_id,card_ids) VALUES($1,$2,$3,$4,$5)""",
        tenant, start, revision, body.request_id, body.card_ids)
    await community._alert(db, tenant, None, public=True)
    return dict(revision=revision, replayed=False)


def routes(student, teacher, budget):
    router = APIRouter()

    async def read(request, who, user):
        await budget(request, who, "relay-lesson", 90)
        state, tenant = request.app.state, who["tenant_id"]
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await lesson(db, tenant, user, class_relay.roster(state, tenant))

    @router.get("/v1/community/lesson")
    async def practice(request: Request, who=Depends(student)):
        return await read(request, who, who["subject_id"])

    @router.get("/v1/teacher/community/lesson")
    async def preview(request: Request, who=Depends(teacher)):
        return await read(request, who, None)

    @router.post("/v1/teacher/community/lesson")
    async def select(body: Selection, request: Request, who=Depends(teacher)):
        await budget(request, who, "lesson-selection", 45)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await publish(db, who["tenant_id"], body)

    return router
