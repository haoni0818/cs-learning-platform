"""Chapter 1 practice. Only receipts are stored. Practice never writes exam evidence."""
from hashlib import sha256
from random import Random
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

import daily_coach
import daily_items
import mistake_guide


# These indices are persisted. A future change in generator or order needs a
# new version, including for rebuilding worked examples from older receipts.
TOPICS = ("数制与单位","补码运算","字符编码","图像表示","声音采样","数据压缩")
SKILLS = (
    ("存储单位换算","十进制转二进制","二进制转十六进制","BCD 编码"),
    ("反码表示","补码表示","读出有符号数","判断溢出后的值"),
    ("大写字母编码","由码值找字母","UTF-8 占用空间","末尾补位"),
    ("最小色深","矢量文件大小","位图文件大小","反推色深"),
    ("量化等级","单声道样本数","立体声文件大小","反推时长"),
    ("游程编码","游程长度上限","字典压缩","节省百分比"),
)
ALL = range(1,8)


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unit: int = Field(strict=True,ge=1,le=7)
    step: int = Field(strict=True,ge=0,le=5)
    tries: int = Field(strict=True,ge=0,le=2147483646)
    answer: str = Field(min_length=1,max_length=32)
    request_id: UUID


def item_for(tenant,learner,unit,step,variant=0,skill=None):
    topic = TOPICS[step if unit==7 else unit-1]
    skill = step if skill is None else skill
    seed = f"9618-chapter-v1:{len(tenant)}:{tenant}:{learner}:{unit}:{step}:{skill}:{variant}"
    return daily_items._BUILDERS[topic](Random(seed),skill)


def _count(unit):
    return 6 if unit==7 else 4


def _skill(rows,unit,step):
    if unit!=7:
        return step
    # All 24 passed receipts are immutable by this point, so both the choice
    # and any replay remain stable even on another day or on another device.
    return max(range(4),key=lambda s:(rows[step+1,s]["attempt"],s))


def _current(tenant,learner,rows,unit,step):
    last = rows.get((unit,step))
    skill = _skill(rows,unit,step)
    previous = None
    start = 0
    if last:
        item = item_for(tenant,learner,unit,step,last["variant"],skill)
        if last["correct"] or last["attempt"]%2:
            return item,last["variant"],skill,None
        previous = item
        start = last["variant"]+1
    elif unit==7:
        previous = item_for(tenant,learner,step+1,skill,rows[step+1,skill]["variant"])
    for variant in range(start,start+128):
        item = item_for(tenant,learner,unit,step,variant,skill)
        if not previous or (item.prompt!=previous.prompt and item.answer!=previous.answer):
            return item,variant,skill,previous if last else None
    raise HTTPException(503,"暂时无法生成不同的练习，请稍后再试。")


async def _latest(db,tenant,learner):
    data = await db.fetch("""
        SELECT DISTINCT ON (unit,step) unit,step,attempt,variant,correct,checked_at,guide_code,
                 (checked_at AT TIME ZONE 'Asia/Shanghai')::date AS checked_day
          FROM school_chapter_checks
         WHERE tenant_id=$1 AND learner_id=$2
         ORDER BY unit,step,attempt DESC
    """,tenant,learner)
    return {(r["unit"],r["step"]):r for r in data}


def _progress(rows):
    units = []
    for unit in ALL:
        count = _count(unit)
        done = sum(bool(rows.get((unit,s)) and rows[unit,s]["correct"]) for s in range(count))
        locked = unit==7 and not all(u["status"]=="complete" for u in units)
        missed = sum(rows[unit,s]["attempt"]-int(rows[unit,s]["correct"]) for s in range(count)
                     if (unit,s) in rows)
        first=sum(r["correct"] and r["attempt"]==1 for r in rows.values() if r["unit"]==unit)
        units.append(dict(unit=unit,topic="综合挑战" if unit==7 else TOPICS[unit-1],first_try=first,
                          completed=done,count=count,mistakes=missed,
                          status="locked" if locked else "complete" if done==count else "open"))
    return units


def _recommend(rows,units,signals):
    # Resume a student's active choice before suggesting a different topic.
    active = [u["unit"] for u in units if u["status"]=="open"]
    if not active:
        return 7,"已完成全部练习，可以对照解法或做同考点真题。"
    latest = max((r for r in rows.values() if r["unit"] in active),
                 key=lambda r:r["checked_at"],default=None)
    if latest:
        return latest["unit"],"接着上次的进度练，已通过的题会保留。" if latest["correct"] else "上次在这里遇到了困难，先把这一步弄懂。"
    if active==[7]:
        return 7,"每组挑一道新题，先考你曾出错的题型。"
    if signals:
        candidates = [(signals.weak[TOPICS[u-1]][0],u) for u in active if TOPICS[u-1] in signals.weak]
        if candidates:
            return min(candidates)[1],"这个考点有尚未回练的失分小问，建议先练基础。"
        due = [(signals.due[TOPICS[u-1]],u) for u in active if TOPICS[u-1] in signals.due]
        if due:
            return min(due)[1],"这个考点已到复习日，先热身再做真题。"
    return active[0],"按第一章的顺序练，也可以先选其他考点。"


async def practice_week(db,tenant,learner,day,rows,week):
    """Augment opted-in home weeks without changing the XP or badge contracts."""
    reviewed = await db.fetch("""SELECT review_day, false AS paper, count(*) AS total
        FROM school_recall_checks WHERE tenant_id=$1 AND learner_id=$2
          AND review_day BETWEEN $3::date-6 AND $3 GROUP BY review_day
        UNION ALL
        SELECT (checked_at AT TIME ZONE 'Asia/Shanghai')::date, true, count(*)
        FROM school_paper_checks WHERE tenant_id=$1 AND learner_id=$2 AND correct
          AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date BETWEEN $3::date-6 AND $3
        GROUP BY 1""",tenant,learner,day)
    reviews = {(r["review_day"].isoformat(),r["paper"]):r["total"] for r in reviewed}
    passed = {}
    for row in rows.values():
        if row["correct"]:
            key = row["checked_day"].isoformat()
            passed[key] = passed.get(key,0)+1
    for d in week["days"]:
        d.update(chapter=passed.get(d["day"],0), recall=reviews.get((d["day"],False),0),
                 paper=reviews.get((d["day"],True),0))
    week["study_days"] = sum(any(d[k] for k in ("questions","daily","cards","chapter","recall","paper"))
                             for d in week["days"])


def journey(rows, day, signals):
    """Compact, student-only route. Never return attempts, prompts, or solutions."""
    units = _progress(rows)
    unit, _ = _recommend(rows, units, signals)
    current = units[unit-1]
    step = current["completed"]
    # Only passing the last step completes a group. A retry or opening the
    # summary does not create a second completion on another day.
    finished_today = sum(u["status"]=="complete" and
                         rows[u["unit"],u["count"]-1]["checked_day"]==day for u in units)
    finished = current["status"]=="complete"
    topic, skill = None, None
    if not finished:
        index = step if unit==7 else unit-1
        topic = TOPICS[index]
        skill = SKILLS[index][_skill(rows,unit,step)]
    resumed = not finished and ((unit,step) in rows or step>0)
    source = ("complete" if finished else "resume" if resumed else "challenge" if unit==7
              else "weak" if signals and topic in signals.weak
              else "due" if signals and topic in signals.due else "sequence")
    return dict(day=day, unit=unit, topic=current["topic"], step=step, count=current["count"],
                skill=skill, focus_topic=topic, source=source, resumed=resumed,
                progress=[u["completed"] for u in units], finished=finished,
                completed_today=finished_today)


def _snapshot(tenant,learner,rows,unit,signals=None):
    units = _progress(rows)
    recommended,reason = _recommend(rows,units,signals)
    unit = unit or recommended
    group = units[unit-1]
    current,steps = None,[]
    if group["status"]!="locked":
        for step in range(group["count"]):
            skill = _skill(rows,unit,step)
            idx = step if unit==7 else unit-1
            last = rows.get((unit,step))
            passed = last and last["correct"]
            name = SKILLS[idx][skill]
            entry = dict(step=step,topic=TOPICS[idx],label=name,completed=bool(passed),
                         mistakes=last["attempt"]-int(last["correct"]) if last else 0)
            if passed:
                old = item_for(tenant,learner,unit,step,last["variant"],skill)
                entry.update(prompt=old.prompt,worked=old.explanation)
            elif step==group["completed"]:
                item,variant,_,old = _current(tenant,learner,rows,unit,step)
                tries = last["attempt"] if last else 0
                current = dict(unit=unit,step=step,topic=TOPICS[idx],skill=skill,label=name,tries=tries,
                               variant=variant,prompt=item.prompt,unit_label=item.unit,format=item._notation,
                               hint=item.hint if tries%2 else None,
                               worked=old.explanation if old else None,
                               previous_prompt=old.prompt if old else None,
                               revisit=bool(unit==7 and rows[idx+1,skill]["attempt"]>1))
                if tries%2:
                    current.update(mistake_guide.public(last.get("guide_code")))
            steps.append(entry)
    total=sum(u["completed"] for u in units)
    return dict(selected=unit,recommended=recommended,reason=reason,units=units,steps=steps,
                current=current,completed=total,finished=total==30)


async def _read(db,tenant,learner,unit=None):
    rows=await _latest(db,tenant,learner)
    # Only need the heavier history join when choosing the next unopened unit.
    signals=None
    if not unit:
        units=_progress(rows)
        unfinished={u["unit"] for u in units[:6] if u["status"]=="open"}
        if unfinished and not any(r["unit"] in unfinished for r in rows.values()):
            day=await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
            signals=await daily_coach.current(db,tenant,learner,day)
    view=_snapshot(tenant,learner,rows,unit,signals)
    passed={s["step"]:s for s in view["steps"] if s["completed"] and s["mistakes"]}
    if passed:
        # An earlier correction may have been for a different variant. Keep
        # the reminder separate from both the new prompt and its solution.
        history=await db.fetch("""
            SELECT DISTINCT ON (step) step,guide_code FROM school_chapter_checks
             WHERE tenant_id=$1 AND learner_id=$2 AND unit=$3 AND step=ANY($4::smallint[])
               AND NOT correct AND guide_code IS NOT NULL
             ORDER BY step,attempt DESC
        """,tenant,learner,view["selected"],list(passed))
        for row in history:
            passed[row["step"]].update(mistake_guide.public(row["guide_code"],brief=True))
    return view


def _stale():
    return HTTPException(409,"进度已更新，回到路线查看当前题目。")


def _result(body,correct,item,code=None):
    changed=not correct and body.tries%2==1
    return dict(unit=body.unit,step=body.step,tries=body.tries+1,correct=correct,changed=changed,
                worked=item.explanation if correct or changed else None,
                hint=None if correct or changed else item.hint,**mistake_guide.public(code))


async def _check(db,tenant,learner,body):
    # All attempts by one learner share the same transaction lock. The
    # read-committed statements below observe the winner of any earlier race.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618045))",
                     f"{len(tenant)}:{tenant}:{learner}")
    unit,step=body.unit,body.step
    digest=sha256(body.request_id.bytes+body.answer.encode()).digest()
    old=await db.fetchrow("""SELECT unit,step,attempt,variant,correct,answer_digest,guide_code
          FROM school_chapter_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
          tenant,learner,body.request_id)
    rows=await _latest(db,tenant,learner)
    if old:
        if (unit,step,body.tries+1,digest)!=(old["unit"],old["step"],old["attempt"],old["answer_digest"]):
            raise _stale()
        item=item_for(tenant,learner,unit,step,old["variant"],_skill(rows,unit,step))
        return _result(body,old["correct"],item,old["guide_code"])
    group=_progress(rows)[unit-1]
    last=rows.get((unit,step))
    if (group["status"]!="open" or group["completed"]!=step or
            body.tries!=(last["attempt"] if last else 0)):
        raise _stale()
    item,variant,_,_=_current(tenant,learner,rows,unit,step)
    try:
        correct=daily_items.check(item,body.answer)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    code=mistake_guide.identify(item,body.answer) if not correct and body.tries%2==0 else None
    await db.execute("""INSERT INTO school_chapter_checks
        (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,guide_code)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)""",
        tenant,learner,body.request_id,unit,step,body.tries+1,variant,correct,digest,code)
    return _result(body,correct,item,code)


def routes(student,budget):
    router=APIRouter(prefix="/v1/chapter-run")

    @router.get("/summary")
    async def summary(request:Request,who=Depends(student)):
        await budget(request,who,"chapter-read",180)
        async with request.app.state.pool.acquire() as db:
            rows=await _latest(db,who["tenant_id"],who["subject_id"])
            units=[u["completed"] for u in _progress(rows)]
            return dict(completed=sum(units),started=bool(rows),units=units)

    @router.get("")
    async def read(request:Request,unit:int|None=Query(None,ge=1,le=7),who=Depends(student)):
        await budget(request,who,"chapter-read",180)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who["tenant_id"],who["subject_id"],unit)

    @router.post("/check")
    async def check(request:Request,body:Check,who=Depends(student)):
        await budget(request,who,"chapter-check",90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
