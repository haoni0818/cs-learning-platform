"""Evidence for spaced practice on previously unsubmitted 9618 question families.

This view has no write path. A regrade or loss of grading permission changes
the result immediately. Daily short questions and XP are never exam evidence.
"""
import asyncio
from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, Request

import diagnostics
import learning_links
from learning_progress import PASS_PERCENT
import part_evidence
import part_marks
from study_map import family


# Even a provisional import or a revisited note rules out a claim that a stem
# is new. It cannot earn a level. Only the question reference leaves the DB.
ARCHIVE = """
SELECT DISTINCT p.learner_id AS owner, i.item->>'question_id' AS question_id
FROM school_revision_profiles p
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.evidence->'records')='array'
    THEN p.evidence->'records' ELSE '[]'::jsonb END) r(record)
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.record->'items')='array'
    THEN r.record->'items' ELSE '[]'::jsonb END) i(item)
WHERE p.tenant_id=$1 AND p.learner_id=ANY($2::text[]) AND i.item->>'question_id' IS NOT NULL
UNION
SELECT learner_id, evidence->>'question_id' FROM school_learning_evidence
WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND evidence->>'kind'='reviewed_marks'
  AND evidence->>'question_id' IS NOT NULL
"""
STAGES = ("history","building","verified","retained","retry","pending")
GAPS = (1,7)


def _whole(topic,q):
    return learning_links.FOCUS.get((topic,q),"").startswith(("Full question · ", "整题 · "))


def _eligible(topic,q,bank):
    if _whole(topic,q):
        return True
    names = part_marks.labels(topic,q)
    if not names:
        return False
    caps = part_marks.limits(q,bank[q]["fingerprint"],bank[q]["max_marks"])
    return caps.keys() >= set(names)


def _evidence(topic,q,bank,attempts,marks,first_id):
    """Mixed questions must have a full validated sheet and an exact annotated scope."""
    if _whole(topic,q):
        for day,at,aid,score,source,_ in attempts[q]["days"] or ():
            cap = bank[q]["max_marks"]
            yield (at,aid),dict(question_id=q,day=day,score=score,max_marks=cap,
                passed=score*100>=cap*PASS_PERCENT,first=aid==first_id,
                source=source,basis="whole",parts=[])
        return
    scope = marks.refs.get((topic,q))
    if not scope:
        return
    for day,at,aid,_,points in marks.timeline.get(q,()):
        if not points:
            continue
        parts = [{field:points[k][field] for field in ("part","score","max_marks")} for k in scope]
        yield (at,aid),dict(question_id=q,day=day,first=aid==first_id,basis="parts",
            score=sum(p["score"] for p in parts),max_marks=sum(p["max_marks"] for p in parts),
            parts=parts,source=points[scope[0]]["source"],passed=not any(points[k]["weak"] for k in scope))


def proof_chain(events):
    """A failed exact check restarts the chain. Retakes can establish a new baseline.
    A first submission on a fresh family can advance at most one step.
    """
    chain = []
    for point in events:
        if not point["passed"]:
            chain.clear()
        elif not chain:
            chain.append(point)
        elif (len(chain)<=len(GAPS) and point["first"]
              and (point["day"]-chain[-1]["day"]).days>=GAPS[len(chain)-1]
              and all(family(point["question_id"])!=family(p["question_id"]) for p in chain)):
            chain.append(point)
    return chain


def _history(topic,ids,marks,attempts):
    points = [dict(question_id=q,**p) for q in ids if q not in attempts
              for p in marks.parts(topic,q) if p["source"] in ("history","memory")
              and (q,p["part"]) not in marks.revisited]
    return min(points,key=lambda p:p["score"]/p["max_marks"],default=None)


def _target(topic,q):
    return dict(question_id=q,focus=learning_links.FOCUS.get((topic,q),"")) if q else None


def evaluate(day,bank,attempts,marks,archive):
    """Build one learner's minimal evidence timeline. Never return identifiers for submissions."""
    archived = {family(q) for q in archive}
    earliest,latest = {},{}
    for q,row in attempts.items():
        f = family(q)
        a,b = (row["first_at"],row["first_id"]),(row["created_at"],row["latest_id"])
        if f not in earliest or a<earliest[f]:
            earliest[f]=a
        if f not in latest or b>latest[f][0]:
            latest[f]=(b,row["latest_id"]!=row["graded_id"])
    used = archived | earliest.keys()
    rows = []
    for topic,catalog in learning_links.LINKS.items():
        chapter = learning_links.CHAPTERS.get(topic)
        ids = [q for q in catalog if q in bank]
        if not chapter or not ids or not any(family(q) in used or q in marks.current for q in ids):
            continue
        recorded = _history(topic,ids,marks,attempts)
        entries = []
        for q in ids:
            if q not in attempts:
                continue
            f=family(q)
            first_id = None if f in archived else earliest[f][1]
            entries.extend(_evidence(topic,q,bank,attempts,marks,first_id))
        events = [p for _,p in sorted(entries,key=lambda e:e[0]) if p["day"]<=day]
        recent = max((latest[family(q)] for q in ids if family(q) in latest),default=None)
        waiting = bool(recent and recent[1])
        if not events and not recorded and not waiting:
            continue
        chain = proof_chain(events)
        last = events[-1] if events else None
        next_on = None
        if waiting:
            stage="pending"
        elif chain:
            stage=("building","verified","retained")[len(chain)-1]
            if len(chain)<=len(GAPS):
                next_on = chain[-1]["day"] + timedelta(days=GAPS[len(chain)-1])
        else:
            stage="retry" if last else "history"
        choices = []
        families=set()
        for q in ids:
            f=family(q)
            if f not in used and f not in families and _eligible(topic,q,bank):
                choices.append(q)
                families.add(f)
        due = bool(next_on and next_on<=day)
        q = None
        if stage=="retry":
            q = last["question_id"]
        elif stage=="history":
            q = recorded["question_id"]
        rows.append(dict(topic=topic,chapter=chapter,stage=stage,next_on=next_on,due=due,
                         latest=last,prior=events[-2] if len(events)>1 else None,history=recorded,
                         chain=chain,target=_target(topic,q),options=choices,checks=len(events)))
    # A question may cover two topics on different review dates. Only after
    # evaluating every topic do we know which fresh families are needed later.
    # Stable ordering also keeps a due review available if every option is held.
    held = reserved(rows)
    for row in rows:
        if row["due"] and row["options"]:
            row["options"].sort(key=lambda q: family(q) in held)
            row["target"] = _target(row["topic"], row["options"][0])
    return rows


def reserved(rows):
    """Protect one new family per remaining step from automatic practice suggestions."""
    held = set()
    for r in rows if isinstance(rows,(list,tuple)) else ():
        if not isinstance(r,dict) or not r.get("next_on") or r.get("due"):
            continue
        options = r.get("options")
        chain = r.get("chain")
        if not isinstance(options,(list,tuple)):
            continue
        # An over-long chain leaves no remaining step; a negative slice
        # would instead reserve almost every option.
        keep = max(0, len(GAPS) + 1 - (len(chain) if isinstance(chain,(list,tuple)) else 0))
        held.update(family(q) for q in options[:keep])
    return held


def summary(rows):
    counts=Counter(r["stage"] for r in rows)
    return dict(**{k:counts[k] for k in STAGES},total=len(rows),
                ready=sum(1 for r in rows if r["due"] and r["target"]),
                exhausted=sum(1 for r in rows if r["next_on"] and not r["options"]),
                next_on=min((r["next_on"] for r in rows if r["next_on"] and not r["due"]
                             and r["options"]),default=None))


async def for_plan(db,tenant,learner,today,bank,attempts,marks):
    archive = [r["question_id"] for r in await db.fetch(ARCHIVE,tenant,[learner])]
    return await asyncio.to_thread(evaluate,today,bank,attempts,marks,archive)


def _batch(sql):
    # All inputs are constants from student_path. The only substitution is the
    # fixed SQL identifier for the current roster member. Values remain bound.
    return """SELECT m.member AS owner, s.* FROM unnest($2::text[]) m(member)
              CROSS JOIN LATERAL (""" + sql.replace("$2","m.member") + ") s"


def current_marks(attempts):
    """Count each paper question once, under its latest submission only.

    Saved or unverified answers have no attributable mark. An older result can
    still be inspected in the evidence timeline, never as a current award.
    """
    counts = dict(teacher=0, ai=0, unmarked=0)
    latest = None
    stamp = None
    for question_id, row in attempts.items():
        source = row["source"]
        if (source not in ("teacher", "ai") or row["graded_id"] != row["latest_id"]
                or row["score"] is None or not 0 <= row["score"] <= row["max_marks"]):
            counts["unmarked"] += 1
            continue
        counts[source] += 1
        key = row["created_at"], row["latest_id"]
        if stamp is None or key > stamp:
            stamp = key
            latest = dict(question_id=question_id, source=source, score=row["score"],
                          max_marks=row["max_marks"], day=row["graded_day"])
    return dict(**counts, latest=latest)


def _aggregate(day,bank,members,records):
    output={}
    for learner,identity in members.items():
        data=records[learner]
        attempts={r["question_id"]:r for r in data["attempts"]}
        marks=part_evidence.Evidence(bank,attempts,data["history"],data["memory"])
        for row in evaluate(day,bank,attempts,marks,data["archive"]):
            topic=row["topic"]
            block=output.setdefault(topic,dict(topic=topic,chapter=row["chapter"],rows=[]))
            block["rows"].append(dict(view=identity["view"],**{k:row[k] for k in
                ("stage","next_on","due","latest","prior","target","options")}))
    return list(output.values())


async def _read(db,who,state,*,staff,only=None,activity=False):
    import student_path
    tenant=who["tenant_id"]
    day=await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    if not staff:
        learner=who["subject_id"]
        bank,attempts,marks,_,tracking=await student_path.practice_records(db,tenant,learner)
        rows=await for_plan(db,tenant,learner,day,bank,attempts,marks)
        report = dict(day=day,topics=rows,summary=summary(rows),gaps=GAPS,percent=PASS_PERCENT)
        if activity:
            import daily_coach
            import evidence_activity
            signals = await asyncio.to_thread(daily_coach.Practice,day,bank,attempts,marks,tracking)
            report["activity"] = await evidence_activity.read(db,tenant,learner,day,signals=signals)
            import quick_checks
            tasks = (await quick_checks.class_status(db, tenant, [learner])).get(learner, {})
            for topic in report["activity"]["topics"]:
                for skill in topic["skills"]:
                    task = tasks.get((topic["unit"], skill["step"]))
                    if task:
                        skill["check"] = dict(id=task["id"], status=task["status"])
            report["papers"] = current_marks(attempts)
        return report
    members=await diagnostics._members(db,tenant,state)
    if only is not None:
        selected=set(only)
        members={k:v for k,v in members.items() if k in selected}
    if not members:
        return dict(day=day,topics=[])
    selected=list(members)
    bank={r["id"]:r for r in await db.fetch(student_path.BANK)}
    records={user:defaultdict(list) for user in members}
    for key,sql,args in (("attempts",student_path.ATTEMPTS,(PASS_PERCENT,)),
                         ("history",student_path.HISTORY,()),("memory",student_path.MEMORY,())):
        for item in await db.fetch(_batch(sql),tenant,selected,*args):
            records[item["owner"]][key].append(item)
    for item in await db.fetch(ARCHIVE,tenant,selected):
        records[item["owner"]]["archive"].append(item["question_id"])
    return dict(day=day,topics=await asyncio.to_thread(_aggregate,day,bank,members,records))


def routes(student,teacher,budget):
    router=APIRouter()

    @router.get("/v1/transfer")
    async def student_report(request: Request, activity: bool=False, who=Depends(student)):
        await budget(request,who,"student-transfer",90)
        state=request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who,state,staff=False,activity=activity)

    @router.get("/v1/teacher/transfer")
    async def teacher_report(request: Request, who=Depends(teacher)):
        await budget(request,who,"teacher-transfer",60)
        state=request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _read(db,who,state,staff=True)

    return router
