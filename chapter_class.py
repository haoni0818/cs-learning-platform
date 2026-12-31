"""Chapter practice for the authenticated teacher's configured roster."""

from collections import Counter

from fastapi import APIRouter, Depends, Request

import chapter_run
import diagnostics
import network_items
import network_run
from learning_progress import SCORED_ATTEMPTS_SQL
from mistake_guide import public
from study_growth import TODAY_SQL


# One observation per learner and step, regardless of attempts. Only the
# first response can contribute to a class-wide example. Never project a
# student's entry, the answer digest, question, or an arbitrary code.
RESULTS = """
    SELECT learner_id, unit, step,
           bool_or(correct AND attempt=1) AS first_try,
           bool_or(correct) AS passed,
           max(guide_code) FILTER (WHERE attempt=1 AND NOT correct) AS initial_guide
    FROM school_chapter_checks
    WHERE tenant_id=$1 AND learner_id=ANY($2::text[])
    GROUP BY learner_id,unit,step
"""

# One result per learner and lesson step. Retries replace an open result,
# and a mixed question remains independent of the original topic check.
NETWORK_RESULTS = """
    SELECT DISTINCT ON (learner_id,unit,step)
           learner_id,unit,step,skill,attempt,correct
      FROM school_network_checks
     WHERE tenant_id=$1 AND learner_id=ANY($2::text[])
     ORDER BY learner_id,unit,step,attempt DESC
"""

# Batch equivalent of study_growth.CHECKIN_SQL for one Shanghai day. Keep
# grade validation, revocations and submission date identical to student
# check-in. A login or a wrong chapter answer alone cannot earn a stamp.
CHECKED_IN = """
    SELECT learner_id FROM school_card_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND checked_on=$4::date
    UNION
    SELECT learner_id FROM school_daily_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND correct AND day=$4::date
    UNION
    SELECT learner_id FROM school_chapter_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND correct
       AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date=$4::date
    UNION
    SELECT learner_id FROM school_network_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND correct
       AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date=$4::date
    UNION
    SELECT learner_id FROM school_paper_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND correct
       AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date=$4::date
    UNION
    SELECT learner_id FROM school_recall_checks
     WHERE tenant_id=$1 AND learner_id=ANY($3::text[]) AND review_day=$4::date
    UNION
    SELECT learner_id FROM (""" + SCORED_ATTEMPTS_SQL + """) AS graded
     WHERE learner_id=ANY($3::text[]) AND score BETWEEN 0 AND max_marks
       AND (created_at AT TIME ZONE 'Asia/Shanghai')::date=$4::date
"""


PAPER_RESULTS = """
    WITH groups_done AS (
        SELECT learner_id, unit, max(checked_at) AS done
        FROM school_chapter_checks
        WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND unit<=6 AND correct
        GROUP BY learner_id,unit HAVING count(*)=4
    )
    SELECT p.learner_id,p.unit,p.question_id,p.drill_key,
           bool_or(p.correct) AS passed, bool_or(p.correct AND p.attempt=1) AS first_try,
           coalesce(min(p.checked_at)>=g.done,false) AS after_group
      FROM school_paper_checks p LEFT JOIN groups_done g USING (learner_id,unit)
     WHERE p.tenant_id=$1 AND p.learner_id=ANY($2::text[])
     GROUP BY p.learner_id,p.unit,p.question_id,p.drill_key,g.done
"""


def _summary(roster, today, checked, results, papers=()):
    skills = [
        dict(unit=unit, step=step, topic=topic, label=label,
             first=0, retry=0, pending=0, unseen=len(roster))
        for unit, (topic, labels) in enumerate(zip(chapter_run.TOPICS, chapter_run.SKILLS), 1)
        for step, label in enumerate(labels)
    ]
    members = {
        key: dict(name=member["name"], checked_in=key in checked,papers=[],
                  basics=["unseen"] * len(skills), mixed=["unseen"] * len(chapter_run.TOPICS))
        for key, member in _ordered(roster)
    }
    if papers:
        import paper_drills
        index={d.key:d for d in paper_drills.DRILLS}
        for r in papers:
            if not 1 <= r["unit"] <= len(chapter_run.TOPICS):
                continue
            d=index.get(r["drill_key"])
            if not d or d.question_id!=r["question_id"] or d.topic!=chapter_run.TOPICS[r["unit"]-1]:
                continue
            state="first" if r["first_try"] else "retry" if r["passed"] else "pending"
            members[r["learner_id"]]["papers"].append(dict(
                unit=r["unit"],question_id=d.question_id,part=d.part,state=state,after_group=r["after_group"]))
        for m in members.values():
            m["papers"].sort(key=lambda p:(p["unit"],p["question_id"],p["part"]))
    observations = [Counter() for _ in skills]
    seen = set()
    for row in results:
        try:
            result = dict(row)
        except (TypeError, ValueError):
            continue
        learner = result.get("learner_id")
        unit, step = result.get("unit"), result.get("step")
        # One observation per learner and step: a duplicated row must not
        # double-count a skill or drive unseen below zero, and an
        # out-of-range unit/step must not wrap onto another skill.
        if (not isinstance(learner, str) or learner not in members
                or type(unit) is not int or type(step) is not int
                or not 1 <= unit <= len(chapter_run.TOPICS) + 1
                or not 0 <= step < (len(chapter_run.TOPICS) if unit == 7 else 4)
                or (learner, unit, step) in seen):
            continue
        seen.add((learner, unit, step))
        member = members[learner]
        state = "first" if result.get("first_try") else "retry" if result.get("passed") else "pending"
        if unit == 7:
            # Mixed items target an individual skill selected by prior errors.
            # Never pool them with an independent first answer to the same skill.
            member["mixed"][step] = state
            continue
        index = (unit - 1) * 4 + step
        member["basics"][index] = state
        skill = skills[index]
        skill[state] += 1
        skill["unseen"] -= 1
        code = result.get("initial_guide")
        if code and state != "first":
            observations[index][code] += 1

    for skill, patterns in zip(skills, observations):
        # Tie-break independently of the roster's display order. This is an
        # observed answer pattern, not a claim about any student's intent.
        for code, count in sorted(patterns.items(), key=lambda pair: (-pair[1], pair[0])):
            if count < 2:
                break
            guide = public(code).get("guide")
            if guide:
                skill["example"] = dict(count=count, title=guide["title"],
                                        prompt=guide["prompt"], why=guide["why"])
                break

    # Rank by actual people needing help, not by attempts or number absent.
    priorities = sorted(
        (i for i, skill in enumerate(skills) if skill["pending"] or skill["retry"]),
        key=lambda i: (-skills[i]["pending"], -skills[i]["retry"], i))
    strengths = sorted(
        (i for i, skill in enumerate(skills)
         if skill["first"] >= 2 and not skill["pending"] and not skill["retry"]),
        key=lambda i: (-skills[i]["first"], i))
    return dict(day=today, members=list(members.values()), skills=skills,
                priorities=priorities, strengths=strengths)


def _ordered(roster):
    return sorted(roster.items(), key=lambda m: (m[1]["view"] != "student", m[1]["name"], m[1]["view"]))


def _add_networks(report, roster, results, papers=()):
    """Keep Chapter 2 outside the Chapter 1 intervention and recipient lists."""
    units = [dict(unit=u["unit"], title=u["title"], first=0, retry=0, pending=0,
                  unseen=len(roster) * u["total"]) for u in network_run._progress({})]
    students = {}
    for member, (learner, _) in zip(report["members"], _ordered(roster), strict=True):
        students[learner] = member["networks"] = dict(
            first=0, retry=0, pending=0, unseen=network_run.TOTAL, challenge=0, needs=[])
    skills = {}
    for r in results:
        unit, step, skill = r["unit"], r["step"], r["skill"]
        state = "pending" if not r["correct"] else "first" if r["attempt"] == 1 else "retry"
        student = students[r["learner_id"]]
        for counts in (units[unit-1], student):
            counts[state] += 1
            counts["unseen"] -= 1
        mixed = unit == network_run.MIXED
        if mixed and r["correct"]:
            student["challenge"] += 1
        if state != "pending":
            continue
        topic = step + 1 if mixed else unit
        label = network_items.SKILLS[topic-1][skill]
        student["needs"].append(("Challenge · " if mixed else "") + label)
        item = skills.setdefault((unit, topic, skill), dict(
            title=network_items.TITLES[topic-1], mixed=mixed, label=label, pending=0))
        item["pending"] += 1
    # Count people once in the collapsed header, even with multiple open sets.
    report["networks"] = dict(
        units=units, total=network_run.TOTAL,
        started=sum(s["unseen"] < network_run.TOTAL for s in students.values()),
        finished=sum(s["first"] + s["retry"] == network_run.TOTAL for s in students.values()),
        waiting=sum(s["pending"] > 0 for s in students.values()),
        focus=[skills[k] for k in sorted(skills, key=lambda k: (-skills[k]["pending"], k))[:3]])
    if papers:
        _network_papers(report["networks"], students, papers)


def _network_papers(summary, students, papers):
    """One result per learner and drill, separate from lessons and exam marks."""
    import network_papers
    index = {d.key: d for d in network_papers.catalog()}
    for r in papers:
        drill = index.get(r["drill_key"])
        if (not drill or r["unit"] != 100 + drill.unit or r["question_id"] != drill.question_id
                or r["learner_id"] not in students):
            continue
        state = "first" if r["first_try"] else "retry" if r["passed"] else "pending"
        totals = summary.setdefault("papers", dict(first=0, retry=0, pending=0))
        student = students[r["learner_id"]].setdefault("papers", dict(first=0, retry=0, pending=0, needs=[]))
        totals[state] += 1
        student[state] += 1
        if state == "pending":
            student["needs"].append(network_papers.label(drill))
    for student in students.values():
        if "papers" in student:
            student["papers"]["needs"].sort()


def _add_checks(report, tenant, roster, current):
    """The teacher can address a roster member without seeing a login slot.

    First responses remain historical. Only the latest independent question
    on the same skill affects whether a correction still needs follow-up.
    """
    from student_accounts import account_slot

    for skill in report["skills"]:
        skill["checks"] = dict(ready=0, blocked=0, pending=0, passed=0, missed=0)
    for member, (learner, _) in zip(report["members"], _ordered(roster), strict=True):
        member["recipient"] = account_slot(tenant, learner)
        rows = current.get(learner, {})
        tasks = member["checks"] = []
        busy = any(row["status"] == "pending" for row in rows.values())
        for i, skill in enumerate(report["skills"]):
            if member["basics"][i] != "retry":
                continue
            tally = skill["checks"]
            task = rows.get((skill["unit"], skill["step"]))
            if task:
                tasks.append(dict(index=i, id=task["id"], status=task["status"],
                                  can_cancel=task["can_cancel"], created_at=task["created_at"],
                                  answered_at=task["answered_at"]))
                tally[task["status"]] += 1
            if not task or task["status"] == "missed":
                tally["blocked" if busy else "ready"] += 1

    def priority(i):
        s = report["skills"][i]
        checks = s["checks"]
        # Don't keep sending checks after a successful independent attempt.
        # Remaining errors are more important than an untested correction.
        return (-(s["pending"] + checks["missed"]), -checks["missed"],
                -checks["ready"], -checks["pending"], i)

    report["priorities"] = sorted((i for i, s in enumerate(report["skills"])
        if s["pending"] or s["checks"]["missed"] or s["checks"]["ready"]), key=priority)
    return report


async def _report(db, tenant, state, *, issuer=None, networks=False):
    roster = await diagnostics._members(db, tenant, state)
    today = await db.fetchval(TODAY_SQL)
    if not roster:
        report = _summary({}, today, set(), [])
        if networks:
            _add_networks(report, {}, [])
        return report
    ids = list(roster)
    checked = {r["learner_id"] for r in await db.fetch(CHECKED_IN, tenant, None, ids, today)}
    results = await db.fetch(RESULTS, tenant, ids)
    papers = await db.fetch(PAPER_RESULTS, tenant, ids)
    report = _summary(roster, today, checked, results, papers)
    if networks:
        _add_networks(report, roster, await db.fetch(NETWORK_RESULTS, tenant, ids), papers)
    if issuer is not None:
        import quick_checks
        current = await quick_checks.class_status(db, tenant, ids, teacher=issuer)
        _add_checks(report, tenant, roster, current)
    return report


def routes(teacher, budget):
    router = APIRouter()

    @router.get("/v1/teacher/chapter-class")
    async def chapter_class(request: Request, checks: bool=False, networks: bool=False, who=Depends(teacher)):
        await budget(request, who, "teacher-chapter-class", 30)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _report(db, who["tenant_id"], state, issuer=who["subject_id"] if checks else None,
                                 networks=networks)

    return router
