"""Teacher warm-up signals from the last seven Shanghai calendar days."""
import asyncio
from collections import Counter, defaultdict
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Request

import daily_items
import daily_path
import diagnostics
import mistake_guide
import recall


# A variant can span a first miss and a retry. Preserve the first observation,
# including a null diagnosis, and use the actual step attempt for first passes.
# No digests, request IDs, submitted text or prompts enter this projection.
_RESULTS = """
    SELECT v.learner_id, v.day, v.step_index, v.variant,
           v.first_attempt, v.first_try, v.passed, v.initial_guide, p.topics[v.step_index+1] AS topic
      FROM (
          SELECT tenant_id, learner_id, day, step_index, variant,
                 min(attempt) AS first_attempt,
                 bool_or(correct AND attempt=1) AS first_try,
                 bool_or(correct) AS passed,
                 (array_agg(guide_code ORDER BY attempt) FILTER (WHERE NOT correct))[1] AS initial_guide
            FROM school_daily_checks
           WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND day BETWEEN $3 AND $4
           GROUP BY tenant_id, learner_id, day, step_index, variant
      ) v JOIN school_daily_paths p USING (tenant_id, learner_id, day)
     ORDER BY v.learner_id, v.day DESC, v.step_index, v.first_attempt
"""

_TOPIC_ORDER = {topic: i for i, topic in enumerate(daily_items.SUPPORTED_TOPICS)}
_STATES = ("unresolved", "replacement", "corrected", "first")


def _collect(tenant, batch, progress, latest):
    for row in batch:
        learner, day, topic = row["learner_id"], row["day"], row["topic"]
        # Completion is a set of three passed steps on one date, independent
        # of the number of replacement variants or distinct skills observed.
        progress[learner, day] |= (1 << row["step_index"]) if row["passed"] else 0
        if topic not in _TOPIC_ORDER:
            continue
        seed = daily_path.item_seed(tenant, learner, day, topic, row["variant"])
        skill = daily_items.skill_for(topic, seed)
        group = latest[topic, skill]
        # Newest day first, then ascending attempt within the day. Preserve
        # the earliest guide, including when batches split a step.
        if learner not in group:
            group[learner] = dict(day=day, state="unresolved", guide=row["initial_guide"])
        record = group[learner]
        if day == record["day"] and row["passed"]:
            # A replacement can have the same broad skill label while
            # testing a different operation. Use the first attempt on this
            # variant, not its number (a preset may start above zero).
            if row["first_attempt"] > 1:
                record["state"] = "replacement"
            else:
                record["state"] = "first" if row["first_try"] else "corrected"


def _project(roster, latest, lesson):
    skills = []
    for (topic, skill), group in latest.items():
        item = dict(topic=topic, skill=skill, label=recall._label(topic,skill),
                    first=0, corrected=0, replacement=0, unresolved=0, rows=[])
        patterns = Counter()
        for learner, evidence in group.items():
            state = evidence["state"]
            item[state] += 1
            item["rows"].append(dict(view=roster[learner]["view"], day=evidence["day"], state=state))
            if state != "first" and evidence["guide"]:
                patterns[evidence["guide"]] += 1
        item["rows"].sort(key=lambda r: (_STATES.index(r["state"]), r["view"]))
        for code, count in sorted(patterns.items(), key=lambda pair: (-pair[1], pair[0])):
            if count < 2:
                break
            guide = mistake_guide.public(code).get("guide")
            if guide:
                item["example"] = dict(title=guide["title"], prompt=guide["prompt"],
                                       why=guide["why"], count=count)
                break
        if lesson is not None:
            teaching = lesson(topic, skill)
            if teaching is not None:
                item["lesson"] = teaching
        skills.append(item)
    skills.sort(key=lambda s: (-s["unresolved"], -s["replacement"], -s["corrected"], -len(s["rows"]),
                               _TOPIC_ORDER[s["topic"]], s["skill"]))
    return skills


async def _report(db, tenant, state, lesson=None):
    today = await db.fetchval(daily_path.TODAY_SQL)
    start = today - timedelta(days=6)
    roster = await diagnostics._members(db, tenant, state)
    progress, latest = defaultdict(int), defaultdict(dict)
    if roster:
        # One scoped query, bounded batches even when a learner retried often.
        # Keep deterministic skill reconstruction off the API event loop.
        cursor = await db.cursor(_RESULTS, tenant, list(roster), start, today)
        while batch := await cursor.fetch(512):
            await asyncio.to_thread(_collect, tenant, batch, progress, latest)
    started = {learner for learner, _ in progress}
    completed = {learner for (learner, _), mask in progress.items() if mask == 7}
    return dict(today=today, from_day=start, total=len(roster), started=len(started),
                completed=len(completed), skills=_project(roster, latest, lesson))


def library(lesson):
    """Build an anonymous collection from the supported syllabus keys only."""
    library = []
    for topic in daily_items.PRACTICE_TOPICS:
        for skill in range(4) if topic in daily_items.TOPICS else (4,):
            item = lesson(topic, skill) if lesson is not None else None
            if item:
                library.append(dict(topic=topic, skill=skill, label=recall._label(topic, skill), lesson=item))
    return library


def routes(teacher, budget, lesson=None):
    router = APIRouter()

    @router.get("/v1/teacher/daily-review")
    async def daily_review(request: Request, view: Literal["summary", "roster", "library"]="summary",
                           who=Depends(teacher)):
        lane = "teacher-daily-review" if view=="summary" else "teacher-daily-"+view
        await budget(request, who, lane, 30)
        if view == "library":
            # Anonymous content only. Opening the library never scans a class.
            return {"lessons": library(lesson)}
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            # Only an explicitly expanded, private staff list needs display names.
            # Recheck the current roster and return no other learning data here.
            if view == "roster":
                members = await diagnostics._members(db, who["tenant_id"], state)
                return {"members": list(members.values())}
            return await _report(db, who["tenant_id"], state, lesson)

    return router
