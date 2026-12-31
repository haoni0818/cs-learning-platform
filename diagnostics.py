"""Teacher-only class diagnostics. Project marks and labels, never student text."""
from decimal import Decimal
import re

from fastapi import APIRouter, Depends, Request
import learning_links

from learning_progress import SCORED_ATTEMPTS_SQL
from student_accounts import account_slot


ROSTER = """
SELECT p.learner_id, a.login_name
FROM school_revision_profiles p
LEFT JOIN school_accounts a USING(tenant_id,learner_id)
WHERE p.tenant_id=$1 AND ($2::text[] IS NULL OR p.learner_id=ANY($2))
ORDER BY p.learner_id
"""

# A saved draft is neither a scored attempt nor a replacement for an earlier
# score. Rank after validation and use the same tie-break as student progress.
QUESTIONS = """
WITH eligible AS (
    SELECT learner_id, question_id, topic, max_marks, id, score, source, created_at
    FROM (""" + SCORED_ATTEMPTS_SQL + """) s
    WHERE learner_id=ANY($3::text[]) AND score BETWEEN 0 AND max_marks
)
SELECT DISTINCT ON (question_id,learner_id) question_id,topic,max_marks,learner_id,
       score,source,created_at,
       first_value(score) OVER (PARTITION BY question_id,learner_id ORDER BY created_at,id) AS first,
       count(*) OVER (PARTITION BY question_id,learner_id) AS attempts
FROM eligible
ORDER BY question_id,learner_id,created_at DESC,id DESC
"""

DAILY = """
WITH days AS (
    SELECT c.learner_id, p.topics[c.step_index+1] AS topic, c.day,
           bool_or(c.attempt=1 AND c.correct) AS first_correct,
           bool_or(c.correct) AS passed, count(*) AS tries, bool_or(NOT c.correct) AS missed
    FROM school_daily_checks c JOIN school_daily_paths p USING (tenant_id,learner_id,day)
    WHERE c.tenant_id=$1 AND c.learner_id=ANY($2::text[]) AND c.day<=$3::date
    GROUP BY c.learner_id,p.topics[c.step_index+1],c.day
), latest AS (
    SELECT DISTINCT ON (topic,learner_id) topic,learner_id,day,first_correct,passed,tries,
           max(day) FILTER (WHERE missed AND day>=$3::date-29)
               OVER (PARTITION BY topic,learner_id) AS last_missed
    FROM days ORDER BY topic,learner_id,day DESC
)
SELECT topic,learner_id,day,first_correct,passed,tries,
       first_correct AND coalesce(last_missed<day,false) AS confirmed
FROM latest ORDER BY topic,learner_id
"""

# Only project a linked item's part and fraction. Record ordinality is used
# internally to avoid combining separate assignments for the same question.
HISTORY = """
SELECT p.learner_id,q.id AS question_id,q.topic,q.max_marks,r.position,
       i.item->>'part' AS part, i.item->>'score' AS score,
       (coalesce(r.record->'provisional' <> 'false'::jsonb,true)
        OR coalesce(i.item->'provisional' <> 'false'::jsonb,false)) AS provisional
FROM school_revision_profiles p
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.evidence->'records')='array' THEN p.evidence->'records' ELSE '[]'::jsonb END
) WITH ORDINALITY AS r(record,position)
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r.record->'items')='array' THEN r.record->'items' ELSE '[]'::jsonb END
) WITH ORDINALITY AS i(item,position)
JOIN school_questions q ON q.id=i.item->>'question_id'
WHERE p.tenant_id=$1 AND p.learner_id=ANY($2::text[])
  AND q.id ~ '^9618_[msw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$'
  AND jsonb_typeof(i.item->'part')='string' AND length(i.item->>'part') BETWEEN 1 AND 40
  AND jsonb_typeof(i.item->'score')='string' AND length(i.item->>'score') BETWEEN 3 AND 18
ORDER BY q.id,p.learner_id,r.position,i.position
"""

TRACKING = """
SELECT p.learner_id, t.item->>'topic' AS topic,
       t.item->>'chapter' AS chapter, t.item->>'status' AS status
FROM school_revision_profiles p
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.evidence->'topics')='array' THEN p.evidence->'topics' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(item,position)
WHERE p.tenant_id=$1 AND p.learner_id=ANY($2::text[])
  AND t.item->>'status' IN ('Secure','Developing','Needs Review','Not Assessed')
  AND t.item->>'chapter' ~ '^([1-9]|1[0-9]|20)$'
  AND jsonb_typeof(t.item->'topic')='string' AND length(t.item->>'topic') BETWEEN 1 AND 120
ORDER BY p.learner_id,t.position
"""

_PART = re.compile(
    r"(?:(?:第[1-9][0-9]?组 *)?Q?(?:[1-9][0-9]?)(?: *\((?:[a-z]|[ivx]{1,5})\)){0,3}"
    r"|(?:[a-z]|\([a-z]\))(?: *\([ivx]{1,5}\))?|\([ivx]{1,5}\))"
    r"(?: (?:A|B|Analyse|Update|Sort)|-(?:term|meaning|address|oldest))?", re.ASCII | re.I)
_FRACTION = re.compile(r"([0-9]{1,3}(?:\.[0-9]{1,2})?) */ *([0-9]{1,3}(?:\.[0-9]{1,2})?)")
_LABEL = re.compile(r"[\w .,/()（）&+%·、，'’–—-]{1,120}")
_IDENTIFIER = re.compile(r"[a-fA-F0-9]{16,}|[0-9]{8,}|[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-|//")


def _safe_topic(label):
    return bool(label and label.strip() and _LABEL.fullmatch(label) and not _IDENTIFIER.search(label))


def _point(row):
    if not isinstance(row, dict):
        try:
            row = dict(row)
        except (TypeError, ValueError):
            return None
    part, score, cap = row.get("part"), row.get("score"), row.get("max_marks")
    if not isinstance(part, str) or not isinstance(score, str) or type(cap) is not int or cap <= 0:
        return None
    if not _PART.fullmatch(part):
        return None
    ratio = _FRACTION.fullmatch(score)
    if not ratio:
        return None
    earned, possible = ratio.groups()
    if not 0 < Decimal(possible) <= cap or Decimal(earned) > Decimal(possible):
        return None
    return dict(part=part, score=f"{earned}/{possible}")


async def _members(db, tenant, state):
    names = getattr(state, "local_names", {})
    slots = getattr(state, "local_slots", None)
    allowed = None if slots is None else [
        key[1] for key in slots if key[0] == tenant and key in names
    ]
    members = {}
    for row in await db.fetch(ROSTER, tenant, allowed):
        key = tenant, row["learner_id"]
        view = account_slot(*key) if slots is None else slots[key]
        name = names.get(key) or row["login_name"] or ("Student " + view[:6])
        members[key[1]] = dict(view=view, name=name)
    return members


def _question(groups, row):
    return groups.setdefault(row["question_id"], dict(
        question_id=row["question_id"], topic=row["topic"], max_marks=row["max_marks"], rows=[]))


async def _report(db, tenant, state):
    members = await _members(db, tenant, state)
    roster = sorted(members.values(), key=lambda m: (m["view"] != "student", m["name"]))
    output = dict(members=roster, questions=[], daily=[], history=[], tracking=[])
    if not members:
        return output
    ids = list(members)
    views = {key: member["view"] for key, member in members.items()}
    order = {member["view"]: n for n, member in enumerate(roster)}
    questions, daily, history, tracking = {}, {}, {}, {}
    for row in await db.fetch(QUESTIONS, tenant, None, ids):
        group = _question(questions, row)
        group["rows"].append(dict(view=views[row["learner_id"]], score=row["score"],
                                  first=row["first"], attempts=row["attempts"], source=row["source"],
                                  last_at=row["created_at"].isoformat()))

    today = await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    for row in await db.fetch(DAILY, tenant, ids, today):
        if not _safe_topic(row["topic"]):
            continue
        group = daily.setdefault(row["topic"], dict(topic=row["topic"], chapter=learning_links.CHAPTERS.get(row["topic"]), rows=[]))
        group["rows"].append(dict(view=views[row["learner_id"]], day=row["day"].isoformat(),
                                  first_correct=row["first_correct"], passed=row["passed"],
                                  tries=row["tries"], confirmed=row["confirmed"]))

    records = {}
    for row in await db.fetch(HISTORY, tenant, ids):
        point = _point(row)
        if point is None:
            continue
        key = row["question_id"], row["learner_id"], row["position"], row["provisional"]
        if key not in records:
            records[key] = dict(view=views[row["learner_id"]], points=[], provisional=row["provisional"])
            _question(history, row)["rows"].append(records[key])
        # An imported record repeating the same part/score must not
        # inflate the point list; cap points per record as well.
        points = records[key]["points"]
        if point not in points and len(points) < 100:
            points.append(point)

    for row in await db.fetch(TRACKING, tenant, ids):
        if not _safe_topic(row["topic"]):
            continue
        key = int(row["chapter"]), row["topic"]
        view = views[row["learner_id"]]
        tracking.setdefault(key, {})[view] = dict(view=view, status=row["status"])
    output["tracking"] = [dict(chapter=c, topic=t, rows=list(tracking[c, t].values()))
                          for c, t in sorted(tracking)]
    output["questions"] = list(questions.values())
    output["daily"] = list(daily.values())
    output["history"] = list(history.values())
    for key in ("questions", "daily", "history", "tracking"):
        for group in output[key]:
            group["rows"].sort(key=lambda r: order[r["view"]])
    return output


def routes(student, teacher, budget):
    router = APIRouter()

    @router.get("/v1/teacher/diagnostics")
    async def diagnostics(request: Request, who=Depends(teacher)):
        await budget(request, who, "teacher-diagnostics", 60)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await _report(db, who["tenant_id"], state)

    return router
