"""Chapter 1 progress for the authenticated teacher's configured roster."""

from collections import Counter

from fastapi import APIRouter, Depends, Request

import chapter_run
import diagnostics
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
        for key, member in sorted(roster.items(), key=lambda m: (m[1]["view"] != "student", m[1]["name"]))
    }
    if papers:
        import paper_drills
        index={d.key:d for d in paper_drills.DRILLS}
        for r in papers:
            d=index.get(r["drill_key"])
            if not d or d.question_id!=r["question_id"] or d.topic!=chapter_run.TOPICS[r["unit"]-1]:
                continue
            state="first" if r["first_try"] else "retry" if r["passed"] else "pending"
            members[r["learner_id"]]["papers"].append(dict(
                unit=r["unit"],question_id=d.question_id,part=d.part,state=state,after_group=r["after_group"]))
        for m in members.values():
            m["papers"].sort(key=lambda p:(p["unit"],p["question_id"],p["part"]))
    observations = [Counter() for _ in skills]
    for result in results:
        member = members[result["learner_id"]]
        state = "first" if result["first_try"] else "retry" if result["passed"] else "pending"
        unit, step = result["unit"], result["step"]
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
        code = result["initial_guide"]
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


async def _report(db, tenant, state):
    roster = await diagnostics._members(db, tenant, state)
    today = await db.fetchval(TODAY_SQL)
    if not roster:
        return _summary({}, today, set(), [])
    ids = list(roster)
    checked = {r["learner_id"] for r in await db.fetch(CHECKED_IN, tenant, None, ids, today)}
    results = await db.fetch(RESULTS, tenant, ids)
    papers = await db.fetch(PAPER_RESULTS, tenant, ids)
    return _summary(roster, today, checked, results, papers)


def routes(teacher, budget):
    router = APIRouter()

    @router.get("/v1/teacher/chapter-class")
    async def chapter_class(request: Request, who=Depends(teacher)):
        await budget(request, who, "teacher-chapter-class", 30)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _report(db, who["tenant_id"], state)

    return router
