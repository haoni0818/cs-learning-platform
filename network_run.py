"""Chapter 2 communication practice. Only the signed-in learner can read their work."""

from hashlib import sha256
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator

import network_items as bank


MIXED = 10
TOTAL = 36


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unit: int = Field(strict=True, ge=1, le=10)
    step: int = Field(strict=True, ge=0, le=8)
    tries: int = Field(strict=True, ge=0, le=2147483646)
    answer: int = Field(strict=True, ge=0, le=2)
    request_id: UUID

    @model_validator(mode="after")
    def valid_step(self):
        if self.unit != MIXED and self.step > 2:
            raise ValueError("A topic has three questions.")
        return self


async def _latest(db, tenant, learner):
    rows = await db.fetch("""
        SELECT DISTINCT ON (unit,step) unit,step,attempt,skill,variant,version,correct,checked_at,
               (checked_at AT TIME ZONE 'Asia/Shanghai')::date AS checked_day
          FROM school_network_checks
         WHERE tenant_id=$1 AND learner_id=$2
         ORDER BY unit,step,attempt DESC
    """, tenant, learner)
    return {(r["unit"], r["step"]): r for r in rows}


def _progress(rows):
    units = []
    for unit in range(1, MIXED + 1):
        final = unit == MIXED
        total = 9 if final else 3
        passed = sum(r["correct"] for r in rows.values() if r["unit"] == unit)
        locked = final and any(u["status"] != "complete" for u in units)
        units.append(dict(
            unit=unit, topic=None if final else bank.TOPICS[unit-1],
            title="Mixed challenge" if final else bank.TITLES[unit-1],
            completed=passed, total=total,
            status="locked" if locked else "complete" if passed == total else "open",
        ))
    return units


def _recommend(rows, units):
    active = [u["unit"] for u in units if u["status"] == "open"]
    latest = max((r for r in rows.values() if r["unit"] in active),
                 key=lambda r: (r["checked_at"], r["unit"]), default=None)
    if latest:
        return latest["unit"]
    return active[0] if active else MIXED


def _source(unit, step):
    return step + 1 if unit == MIXED else unit


def _skill(rows, unit, step):
    if unit != MIXED:
        return step
    # Each prerequisite is complete and immutable. Target the skill that
    # took most attempts, breaking ties by topic to vary the challenge.
    return max(range(3), key=lambda s: (rows[step+1, s]["attempt"], (s-step) % 3))


def preferred(rows_one, rows_two, *, first_finished, second_finished):
    """Choose a path by the most recent checked answer across devices."""
    if second_finished:
        return False
    if first_finished:
        return True
    latest = max((r["checked_at"] for r in rows_two.values()), default=None)
    return latest is not None and all(r["checked_at"] < latest for r in rows_one.values())


def journey(rows, day):
    """Student home summary, without prompts, recorded answers or identifiers."""
    units = _progress(rows)
    unit = _recommend(rows, units)
    target = units[unit-1]
    step = target["completed"]
    finished = target["status"] == "complete"
    progress = [u["completed"] for u in units]
    today = sum(u["status"] == "complete" and rows[u["unit"], u["total"]-1]["checked_day"] == day
                for u in units)
    skill = None if finished else bank.SKILLS[_source(unit, step)-1][_skill(rows, unit, step)]
    return dict(unit=unit, step=step, topic=target["topic"], title=target["title"],
                focus_topic=None if finished else bank.TOPICS[_source(unit, step)-1],
                skill=skill, count=target["total"], completed=sum(progress), total=TOTAL,
                finished=finished, progress=progress, started=bool(rows),
                resumed=not finished and (step > 0 or (unit, step) in rows), completed_today=today)


async def summary(db, tenant, learner, day):
    return journey(await _latest(db, tenant, learner), day)


def _item(tenant, learner, unit, step, attempt, skill, variant, version):
    # Both tries in one pair share the exact prompt and option order. The
    # stored indices, receipt version and pair number also reproduce replays.
    seed = (f"9618-network-v{version}:{len(tenant)}:{tenant}:{learner}:"
            f"{unit}:{step}:{skill}:{variant}:{(attempt-1)//2}")
    return bank.item_for(_source(unit, step), skill, variant, seed)


def _restore(tenant, learner, row):
    return _item(tenant, learner, row["unit"], row["step"], row["attempt"],
                 row["skill"], row["variant"], row["version"])


def _question(tenant, learner, rows, unit, step):
    last = rows.get((unit, step))
    tries = last["attempt"] if last else 0
    if last:
        skill = last["skill"]
        variant = last["variant"] if tries % 2 else 1 - last["variant"]
    else:
        skill = _skill(rows, unit, step)
        if unit == MIXED:
            # An unseen question whenever the learner has only seen one
            # version, otherwise the one they did not just pass.
            variant = 1 - rows[step+1, skill]["variant"]
        else:
            seed = f"9618-network-v1:{len(tenant)}:{tenant}:{learner}:{unit}:{step}"
            variant = sha256(seed.encode()).digest()[0] % 2
    return _item(tenant, learner, unit, step, tries+1, skill, variant, 1), skill, variant


async def _read(db, tenant, learner, unit=None):
    rows = await _latest(db, tenant, learner)
    units = _progress(rows)
    recommended = _recommend(rows, units)
    unit = unit or recommended
    selected = units[unit-1]
    current, steps = None, []
    if selected["status"] != "locked":
        for step in range(selected["total"]):
            last = rows.get((unit, step))
            tries = last["attempt"] if last else 0
            skill = last["skill"] if last else _skill(rows, unit, step)
            label = bank.SKILLS[_source(unit, step)-1][skill]
            entry = dict(step=step, skill=label, completed=bool(last and last["correct"]), tries=tries)
            if entry["completed"]:
                item = _restore(tenant, learner, last)
                entry.update(prompt=item.prompt, options=item.options, choice=item.key, worked=item.worked)
            elif step == selected["completed"]:
                item, _, _ = _question(tenant, learner, rows, unit, step)
                current = dict(unit=unit, step=step, skill=label, tries=tries,
                               prompt=item.prompt, options=item.options, hint=item.hint if tries % 2 else None)
            steps.append(entry)
    completed = sum(u["completed"] for u in units)
    return dict(selected=unit, recommended=recommended, units=units, steps=steps, current=current,
                completed=completed, total=TOTAL, finished=completed == TOTAL)


async def mistakes(db,tenant,learner,*,summary=False):
    """Return one correction per missed step, distinct from scheduled reviews."""
    rows = await _latest(db,tenant,learner)
    selected = [r for r in rows.values() if not r["correct"] or r["attempt"] > 1]
    pending = sum(not r["correct"] for r in selected)
    result = dict(pending=pending, corrected=len(selected)-pending)
    if summary:
        return result
    entries = []
    for r in sorted(selected,key=lambda r:(not r["correct"],r["checked_at"]),reverse=True):
        source = _source(r["unit"],r["step"])-1
        entry = dict(unit=r["unit"],step=r["step"],day=r["checked_day"],
                     title=bank.TITLES[source],skill=bank.SKILLS[source][r["skill"]],corrected=r["correct"])
        if r["correct"]:
            # Reconstruct only the actual scenario passed. A prior miss
            # can refer to another version still needed for the challenge.
            q = _restore(tenant,learner,r)
            entry.update(prompt=q.prompt,answer=q.options[q.key],worked=q.worked)
        entries.append(entry)
    return dict(**result,items=entries)


def _result(body, item, correct):
    # With only two scenarios per skill, either can recur on a retry. Keep
    # their solutions private until the learner passes the current question.
    changed = not correct and body.tries % 2 == 1
    result = dict(unit=body.unit, step=body.step, tries=body.tries+1,
                  correct=correct, changed=changed,
                  hint=None if correct or changed else item.hint)
    if correct:
        result.update(worked=item.worked, answer_text=item.options[item.key])
    return result


def _stale():
    return HTTPException(409, "Your progress changed. Reopen the lesson to continue.")


async def _check(db, tenant, learner, body):
    # Serialise a learner's devices before checking replay IDs, tries and
    # prerequisites. Each query sees the winner under READ COMMITTED.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618054))",
                     f"{len(tenant)}:{tenant}:{learner}")
    unit, step = body.unit, body.step
    digest = sha256(body.request_id.bytes + bytes([body.answer])).digest()
    old = await db.fetchrow("""
        SELECT unit,step,attempt,skill,variant,version,correct,answer_digest
          FROM school_network_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3
    """, tenant, learner, body.request_id)
    if old:
        if (unit, step, body.tries+1, digest) != (old["unit"], old["step"], old["attempt"], old["answer_digest"]):
            raise _stale()
        return _result(body, _restore(tenant, learner, old), old["correct"])

    rows = await _latest(db, tenant, learner)
    group = _progress(rows)[unit-1]
    last = rows.get((unit, step))
    if (group["status"] != "open" or group["completed"] != step
            or body.tries != (last["attempt"] if last else 0)):
        raise _stale()
    item, skill, variant = _question(tenant, learner, rows, unit, step)
    correct = body.answer == item.key
    await db.execute("""
        INSERT INTO school_network_checks
        (tenant_id,learner_id,request_id,unit,step,attempt,skill,variant,version,correct,answer_digest)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$10)
    """, tenant, learner, body.request_id, unit, step, body.tries+1, skill, variant, correct, digest)
    return _result(body, item, correct)


def routes(student, budget):
    router = APIRouter(prefix="/v1/chapters/2")

    @router.get("")
    async def read(request: Request, unit: int | None = Query(None, ge=1, le=10), who=Depends(student)):
        await budget(request, who, "network-read", 180)
        async with request.app.state.pool.acquire() as db:
            return await _read(db, who["tenant_id"], who["subject_id"], unit)

    @router.post("/check")
    async def check(request: Request, body: Check, who=Depends(student)):
        await budget(request, who, "network-check", 90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db, who["tenant_id"], who["subject_id"], body)

    return router
