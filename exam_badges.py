"""Student-only exam achievements computed from live marks in one read snapshot.

No rewards table. Retracting a score, permission or publication changes what
can be shown. Card clicks, XP and teacher-confirmed history cannot earn a tier.
"""
import asyncio

from fastapi import APIRouter, Depends, Request

import learning_links
from learning_progress import PASS_PERCENT
import skill_progress
import student_path
from study_map import family


LEVELS = {"building":1, "verified":2, "retained":3}


def _priority(row):
    action = row["action"]
    if action in ("transfer","retained"):
        return 0, row["next_on"].toordinal()
    if action=="retry":
        return 1, 0
    if action=="history":
        return (2 if row["history"]["weak"] else 3), 0
    return 4, row["chapter"]


def _view(day, bank, attempts, marks, archive, *, evidence=None, only=None):
    if evidence is None:
        evidence = skill_progress.evaluate(day,bank,attempts,marks,archive)
    index = {p["topic"]:p for p in evidence}
    used = {family(q) for q in (*archive,*attempts)}
    protected = skill_progress.reserved(evidence)
    rows = []
    topics = ([only] if isinstance(only,str) and only in learning_links.LINKS
              else [] if only
              else sorted(learning_links.LINKS,key=learning_links.CHAPTERS.__getitem__))
    for topic in topics:
        relevant = [q for q in learning_links.LINKS[topic] if q in bank and
                    skill_progress._eligible(topic,q,bank)]
        all_families = {family(q) for q in relevant}
        # Never suggest a reserved new stem as another topic's starter.
        # An old question can still supply the first, unspaced proof.
        fresh = [q for q in relevant if family(q) not in used and family(q) not in protected]
        possible = [q for q in relevant if family(q) not in protected]
        old = [q for q in possible if family(q) in used]
        p = index.get(topic)
        stage = p["stage"] if p else "new"
        level = LEVELS.get(stage,0)
        when = p["next_on"] if p else None
        due = bool(p and p["due"])
        target = None
        options = p["options"] if p else [q for q in relevant if family(q) not in used]
        if stage=="pending":
            action="pending"
        elif stage=="retained":
            action="complete"
        elif stage in ("retry","history"):
            target=p["target"]
            action=stage if target else "empty"
        elif level:
            if not options:
                action="empty"
            elif due and p["target"]:
                action="transfer" if level==1 else "retained"
                target=p["target"]
            else:
                action="wait"
        elif possible:
            # Starting with a previously seen item preserves scarce new
            # families for the two later, first-submission checks.
            action="begin"
            target=skill_progress._target(topic,(old or fresh)[0])
        else:
            action="empty"
        incomplete = any(q in attempts and attempts[q]["graded_id"] and
                         not skill_progress._whole(topic,q) and
                         (not marks.timeline.get(q) or not marks.timeline[q][-1][-1])
                         for q in relevant)
        rows.append(dict(topic=topic,chapter=learning_links.CHAPTERS[topic],stage=stage,level=level,
                         next_on=when,due=due,action=action,target=target,
                         proof=p["chain"] if level else [],
                         latest=p["latest"] if p and stage!="pending" else None,
                         history=p["history"] if p else None,
                         available=len({family(q) for q in options}),
                         capacity=min(3,len(all_families)),missing_parts=incomplete))
    recommended = min((r for r in rows if r["target"]),key=_priority,default=None)
    return dict(day=day,percent=PASS_PERCENT,gaps=skill_progress.GAPS,
                summary=dict(foundation=sum(r["level"]>=1 for r in rows),
                             transfer=sum(r["level"]>=2 for r in rows),
                             retained=sum(r["level"]>=3 for r in rows),
                             chapters=len({r["chapter"] for r in rows if r["level"]}),
                             eligible=sum(bool(r["capacity"]) for r in rows),
                             tracked=len(index),actionable=sum(bool(r["target"]) for r in rows)),
                recommended=recommended["topic"] if recommended else None,topics=rows)


async def _read(db,who):
    tenant,learner=who["tenant_id"],who["subject_id"]
    today=await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    bank,attempts,marks,_,_=await student_path.practice_records(db,tenant,learner)
    archive=[r["question_id"] for r in await db.fetch(skill_progress.ARCHIVE,tenant,[learner])]
    return await asyncio.to_thread(_view,today,bank,attempts,marks,archive)


def routes(student,budget):
    router=APIRouter()

    @router.get("/v1/exam-badges")
    async def medals(request:Request,who=Depends(student)):
        await budget(request,who,"exam-badges",90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who)

    return router
