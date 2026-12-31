"""Private spaced practice from chapter, daily and corrected paper mistakes.

No action on the practice schedule can change marks, mastery, or rewards. Reads
derive enrolment from immutable source receipts, so no backfill or scheduled job
is required. A later source error starts a new cycle for that topic and skill.
"""
from datetime import date, timedelta
from hashlib import sha256
from random import Random
from secrets import compare_digest, token_hex
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

import chapter_run
import due_queue
import daily_items
import daily_path
import daily_quick
import mistake_guide
import paper_drills
import paper_variants
import network_papers

TODAY_SQL = daily_path.TODAY_SQL
INTERVALS = (1, 3, 7)  # stage count only; due dates follow natural weeks
# Natural-week rhythm (Aaron, trial operation): an independent check falls
# due on the Monday of the next calendar week (Asia/Shanghai). During a
# school holiday nothing falls due and nothing is overdue; a due date
# inside the break moves to the first Monday after it. Aaron: edit these
# dates to the school's actual holiday.
HOLIDAYS = ((date(2027, 2, 5), date(2027, 2, 13)),)  # Spring Festival break


def _in_holiday(day):
    return any(start <= day <= end for start, end in HOLIDAYS)


def _defer_holiday(day):
    for start, end in HOLIDAYS:
        if start <= day <= end:
            day = end + timedelta(days=1)
            day += timedelta(days=(7 - day.weekday()) % 7)
    return day

PAPER_PREFIX = "paper:"
PRACTICE_NONCE = r"^[0-9a-f]{96}$"


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(min_length=1, max_length=80)
    skill: int = Field(strict=True, ge=0, le=4)
    token: str = Field(min_length=64, max_length=64, pattern=r"^[0-9a-f]{64}$")
    request_id: UUID
    answer: str = Field(min_length=1, max_length=32)


class PracticeAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(min_length=1, max_length=80)
    skill: int = Field(strict=True, ge=0, le=4)
    nonce: str = Field(pattern=PRACTICE_NONCE)
    answer: str = Field(min_length=1, max_length=32)


def _paper(topic, skill):
    if skill != 4 or not topic.startswith(PAPER_PREFIX):
        return None
    key = topic[len(PAPER_PREFIX):]
    bank = network_papers.catalog() if key.startswith("net1-") else paper_drills.DRILLS
    drill = next((d for d in bank if d.key == key), None)
    if drill is None:
        raise _stale()
    return drill


def _label(topic, skill):
    if not isinstance(topic, str):
        return ""
    drill = _paper(topic,skill) if type(skill) is int else None
    if drill:
        if isinstance(drill,network_papers.Drill):
            return network_papers.label(drill)
        return paper_variants.label(drill.key)
    # A negative or boolean skill would wrap onto another skill's label.
    if type(skill) is int and 0 <= skill < 4 and topic in chapter_run.TOPICS:
        return chapter_run.SKILLS[chapter_run.TOPICS.index(topic)][skill]
    return topic


def _due(day, stage):
    if stage >= 3:
        return None
    monday = day - timedelta(days=day.weekday())
    return _defer_holiday(monday + timedelta(days=7))


def item_for(tenant, learner, topic, skill, day, variant):
    # Preserve the seed and builder of every historical receipt. The same high
    # bit as Daily three marks new short reviews. Extra practice has no receipt.
    quick = isinstance(variant, int) and variant >= daily_quick.BASE
    if quick:
        variant -= daily_quick.BASE
    elif isinstance(variant, str) and variant.startswith("extra-v2:"):
        quick = True
        variant = "extra-v1:" + variant.removeprefix("extra-v2:")
    key = f"9618-recall-v1:{len(tenant)}:{tenant}:{len(learner)}:{learner}:{topic}:{skill}:{day}:{variant}"
    if skill < 4:
        builders = daily_quick.BUILDERS if quick else daily_items._BUILDERS
        return builders[topic](Random(key),skill)
    drill = _paper(topic,skill)
    if drill:
        seed = sha256(f"{key}:{drill.question_id}".encode()).hexdigest()
        if isinstance(drill,network_papers.Drill):
            slot=variant%4 if isinstance(variant,int) else None
            return network_papers.make(drill,seed,slot)
        return paper_variants.make(drill.key,seed)
    make = daily_quick.make if quick else daily_items.make
    return make(topic,sha256(key.encode()).hexdigest())


def _changed(question, earlier):
    # A shuffled list of answer choices is not a fresh stem.
    return all((question.stem or question.prompt)!=(q.stem or q.prompt)
               and question.answer!=q.answer for q in earlier)


async def _paper_sources(db, tenant, learner, day):
    # A pass, not the original miss, anchors the first interval. The unique
    # pass index bounds this scan even for a drill with many prior retries.
    rows = await db.fetch("""
        SELECT p.drill_key,p.question_id,p.unit,p.request_id,
               (p.checked_at AT TIME ZONE 'Asia/Shanghai')::date AS day
          FROM school_paper_checks p
         WHERE p.tenant_id=$1 AND p.learner_id=$2 AND p.correct AND p.attempt>1
           AND (p.checked_at AT TIME ZONE 'Asia/Shanghai')::date <= $3
           AND EXISTS (
               SELECT 1 FROM school_paper_checks m
                WHERE m.tenant_id=p.tenant_id AND m.learner_id=p.learner_id
                  AND m.drill_key=p.drill_key AND m.question_id=p.question_id
                  AND m.unit=p.unit AND NOT m.correct AND m.attempt<p.attempt
                  AND m.checked_at<=p.checked_at
           )""",tenant,learner,day)
    catalog = {d.key:d for d in paper_drills.DRILLS}
    if any(101<=r["unit"]<=109 for r in rows):
        catalog.update((d.key,d) for d in network_papers.catalog())
    found = {}
    for row in rows:
        drill = catalog.get(row["drill_key"])
        if not drill or drill.question_id != row["question_id"]:
            continue
        expected = (drill.unit+100 if isinstance(drill,network_papers.Drill)
                    else chapter_run.TOPICS.index(drill.topic)+1)
        if row["unit"]!=expected:
            continue
        topic = PAPER_PREFIX + drill.key
        if len(topic) <= 80:
            found[topic,4] = dict(source="paper",request_id=row["request_id"],day=row["day"])
    return found


async def _chapter_sources(db, tenant, learner, day):
    # Each base skill and the later mixed challenge may refer to the same skill.
    # The mixed selector is fixed once all 24 foundation steps have passed.
    found = {}
    wrong = await db.fetch("""
        SELECT DISTINCT ON (unit,step) unit,step,attempt,variant,request_id,
            (checked_at AT TIME ZONE 'Asia/Shanghai')::date AS day
          FROM school_chapter_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND NOT correct
           AND (checked_at AT TIME ZONE 'Asia/Shanghai')::date <= $3
         ORDER BY unit,step,attempt DESC""",tenant,learner,day)
    steps = await chapter_run._latest(db,tenant,learner) if any(r["unit"]==7 for r in wrong) else {}
    for row in wrong:
        unit, step = row["unit"], row["step"]
        topic = chapter_run.TOPICS[step if unit==7 else unit-1]
        if unit==7 and any((step+1,i) not in steps for i in range(4)):
            continue
        skill = chapter_run._skill(steps,unit,step)
        key = topic,skill
        if key not in found or found[key]["day"]<=row["day"]:
            found[key] = dict(row,source="chapter")
    return found


async def _daily_sources(db, tenant, learner, day, *, today_only=False):
    # One row per failed daily variant, newest first. Daily variants can change
    # the skill after two errors, so collapsing by day alone loses information.
    comparison = "=" if today_only else "<="
    wrong = await db.fetch(f"""
        SELECT c.day,c.step_index,c.variant,c.request_id,p.topics[c.step_index+1] AS topic
          FROM (SELECT DISTINCT ON (day,step_index,variant)
                    day,step_index,variant,request_id,tenant_id,learner_id
                  FROM school_daily_checks
                 WHERE tenant_id=$1 AND learner_id=$2 AND NOT correct AND day{comparison}$3
                 ORDER BY day DESC,step_index,variant DESC,attempt DESC) c
          JOIN school_daily_paths p USING(tenant_id,learner_id,day)
         ORDER BY c.day DESC,c.step_index,c.variant DESC""",tenant,learner,day)
    found = {}
    for row in wrong:
        topic = row["topic"]
        if topic not in daily_items.SUPPORTED_TOPICS:
            continue
        seed = daily_path.item_seed(tenant,learner,row["day"],topic,row["variant"])
        key = topic,daily_items.skill_for(topic,seed)
        if key not in found:
            found[key] = dict(row,source="daily")
    return found


def _effective_source(daily, chapter):
    # The two practice modes have no shared attempt order. Chapter wins ties.
    return chapter if chapter and chapter["day"] >= daily["day"] else daily


async def _sources(db, tenant, learner, day):
    found = await _chapter_sources(db, tenant, learner, day)
    for key, daily in (await _daily_sources(db, tenant, learner, day)).items():
        found[key] = _effective_source(daily, found.get(key))
    found.update(await _paper_sources(db,tenant,learner,day))
    return found


async def _state(db, tenant, learner, day, *, warmup=False):
    sources = await _sources(db,tenant,learner,day)
    history = {}
    if sources:
        latest = """
            SELECT DISTINCT ON (topic,skill) topic,skill,source_id,source_day,
                   review_day,variant,stage,correct,guide_code
              FROM school_recall_checks
             WHERE tenant_id=$1 AND learner_id=$2 AND review_day<=$3
             ORDER BY topic,skill,review_day DESC"""
        if warmup:
            # Rebuild each completed skill's original place in today's queue.
            # Only today's receipts need a previous interval, in the same cycle.
            latest = """
                SELECT r.*, prev.review_day AS previous_day, prev.stage AS previous_stage
                  FROM (""" + latest + """) r
                  LEFT JOIN LATERAL (
                      SELECT p.review_day,p.stage FROM school_recall_checks p
                       WHERE r.review_day=$3 AND p.tenant_id=$1 AND p.learner_id=$2
                         AND p.topic=r.topic AND p.skill=r.skill AND p.review_day<$3
                         AND p.source_id=r.source_id AND p.source_day=r.source_day
                       ORDER BY p.review_day DESC LIMIT 1
                  ) prev ON TRUE"""
        rows = await db.fetch(latest, tenant, learner, day)
        history = {(r["topic"],r["skill"]):r for r in rows}
    return sources,history


def _entry(key, source, prior, day):
    topic,skill = key
    active = prior and prior["source_id"]==source["request_id"] and prior["source_day"]==source["day"]
    stage = prior["stage"] if active else 0
    last = prior["review_day"] if active else None
    due = _due(last or source["day"],stage)
    status = "kept" if not due else "due" if due<=day and not _in_holiday(day) else "waiting"
    entry = dict(topic=topic,skill=skill,label=_label(topic,skill),
                 source=source["source"],source_day=source["day"],stage=stage,
                 due_on=due,status=status,last_on=last,last_correct=prior["correct"] if active else None)
    drill = _paper(topic,skill)
    if drill:
        entry.update(display_topic=drill.topic,question_id=drill.question_id,part=drill.part)
        if isinstance(drill,network_papers.Drill):
            entry.update(chapter=2,display_topic=network_papers.TITLES[drill.unit-1])
    return entry


async def daily_reviews(db, tenant, learner, day):
    """Today's actual Daily three mistakes, grouped as in the Mistakes book."""
    missed = await _daily_sources(db, tenant, learner, day, today_only=True)
    if not missed:
        return []
    chapters = await _chapter_sources(db, tenant, learner, day)
    reviews = []
    for key, daily in missed.items():
        source = _effective_source(daily, chapters.get(key))
        # A recall receipt requires review_day > source_day. No older review
        # can advance a cycle that started today, even on a same-skill repeat.
        entry = _entry(key, source, None, day)
        reviews.append(dict(step_index=daily["step_index"], first_on=_due(source["day"], 0),
                            **{k: entry[k] for k in ("topic", "skill", "label", "source",
                                                     "source_day", "due_on", "status", "stage")}))
    return sorted(reviews, key=lambda review: (review["step_index"], review["skill"]))


def _warmup(day, items, history):
    """Project a three-question target without a second schedule or attendance record."""
    pool, upcoming = [], []
    for entry in items:
        topic, skill = entry["topic"], entry["skill"]
        if not (topic in chapter_run.TOPICS and skill < 4 or entry["source"]=="paper"):
            continue
        # Copy before the notebook attaches past prompts and worked solutions.
        row = dict(entry)
        receipt = history.get((topic,skill))
        if row["status"]=="waiting":
            upcoming.append(row["due_on"])
        if receipt and receipt["review_day"]==day:
            # A later miss can start a new cycle today. Count the actual review
            # while showing the current schedule for this skill.
            row.update(correct=receipt["correct"], review_stage=receipt["stage"])
            stage = receipt["previous_stage"] or 0
            due = _due(receipt["previous_day"] or receipt["source_day"],stage)
        elif row["status"]=="due":
            due,stage = row["due_on"],row["stage"]
        else:
            continue
        pool.append(((due or date.max,stage,topic,skill),row))

    # Interleave on the display topic (including paper variants). Keep today's
    # completed entries in the ordering pass so the tail survives a refresh.
    pool.sort(key=lambda pair:pair[0])
    previous = None
    results, waiting = [], []
    while pool:
        index = next((i for i,(_,row) in enumerate(pool)
                      if row.get("display_topic",row["topic"]) != previous),0)
        _, row = pool.pop(index)
        previous = row.get("display_topic",row["topic"])
        (results if "correct" in row else waiting).append(row)
    done, remaining = len(results), len(waiting)
    goal = min(3, done+remaining)
    queue = waiting[:max(0,goal-done)]
    if remaining > len(queue):
        upcoming.append(day+timedelta(days=1))
    return dict(day=day, goal=goal, done=done, correct=sum(r["correct"] for r in results),
                remaining=remaining, queue=queue, results=results, next_on=min(upcoming,default=None))


async def _read(db, tenant, learner, summary=False, warmup=False, networks=False, *, today=None):
    day = today or await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day,warmup=warmup)
    items = [_entry(key,src,history.get(key),day) for key,src in sources.items()]
    counts = {name:sum(i["status"]==name for i in items) for name in ("due","waiting","kept")}
    upcoming = [i["due_on"] for i in items if i["status"]=="waiting"]
    # P0-8 presentation cap: at most CAPS["mistake"] due verifications are
    # presented today; the rest get a paced present_on date. due_on and
    # stage are never moved, so intervals and badge evidence are unchanged.
    # Extra practice stays available from the book (voluntary, uncapped).
    due_items = [i for i in items if i["status"]=="due"]
    pacing = due_queue.plan(
        [dict(kind="mistake",due_on=i["due_on"],skill=(i["topic"],i["skill"]),item=i)
         for i in due_items], day)
    for entry in pacing["today"]:
        entry["item"]["present_on"] = day
    for entry in pacing["deferred"]:
        entry["item"]["item"]["present_on"] = entry["present_on"]
    result = dict(day=day,next_on=min(upcoming,default=None),
                  due_today=len(pacing["today"]),deferred=pacing["deferred_count"],
                  deferred_from=pacing["next_on"],
                  reviewed_today=sum(r["review_day"]==day for r in history.values()),**counts)
    if warmup:
        result["warmup"] = _warmup(day, items, history)
    if networks:
        import network_run
        result["networks"] = await network_run.mistakes(db,tenant,learner,summary=summary)
    if not summary:
        items.sort(key=lambda i:(i["due_on"] or date.max,i["stage"],i["topic"],i["skill"]))
        # Only a past *review* has a worked solution here, never a pending
        # exercise or the student's original wrong entry.
        for entry in items:
            if entry["last_on"] and entry["status"]!="due":
                key = entry["topic"],entry["skill"]
                prior = history[key]
                q = item_for(tenant,learner,*key,prior["review_day"],prior["variant"])
                entry["review"] = dict(prompt=q.prompt,worked=q.explanation,
                                       **mistake_guide.public(prior["guide_code"],brief=True))
        result["items"] = items
    return result


def classify(entry, day):
    """One teacher-facing state per scheduled check. Pure; no new evidence.

    Priority keeps the queue quiet: only a failed check or one left undone
    past its due week needs the teacher. A check due this week is pending,
    a passed check waiting for its next stage is evidence, and a corrected
    mistake with no check yet is simply scheduled. During a holiday _entry
    reports waiting, so nothing here can turn overdue inside the break.
    """
    if entry.get("last_correct") is False:
        return "failed"
    monday = day - timedelta(days=day.weekday())
    if entry.get("status") == "due":
        due_on = entry.get("due_on")
        # A missing or damaged due date is due now, never overdue and
        # never a crash in the teacher queue.
        return "overdue" if type(due_on) is date and due_on < monday else "due"
    if entry.get("status") == "kept" or entry.get("last_correct") is True:
        return "passed"
    return "scheduled"


async def teacher_queue(db, tenant, state):
    """Verification states for the teacher's own class, minimal fields only.

    Reuses the same derived schedule as the student notebook; no answers,
    prompts or learner ids leave the server. Rows are keyed by the opaque
    roster view the diagnostics report already uses, and the local-slot
    visibility rule matches diagnostics exactly.
    """
    from student_accounts import account_slot
    day = await db.fetchval(TODAY_SQL)
    names = getattr(state, "local_names", {})
    slots = getattr(state, "local_slots", None)
    allowed = None if slots is None else [
        key[1] for key in slots if key[0] == tenant and key in names
    ]
    roster = await db.fetch("""
        SELECT p.learner_id FROM school_revision_profiles p
        WHERE p.tenant_id=$1 AND ($2::text[] IS NULL OR p.learner_id=ANY($2))
        ORDER BY p.learner_id""", tenant, allowed)
    rows = []
    for member in roster:
        learner = member["learner_id"]
        view = account_slot(tenant, learner) if slots is None else slots[tenant, learner]
        sources, history = await _state(db, tenant, learner, day)
        for key, source in sources.items():
            entry = _entry(key, source, history.get(key), day)
            rows.append(dict(
                view=view,
                label=entry["label"] if entry["source"] == "paper"
                      or entry["label"] == entry["topic"]
                      else entry["topic"] + " · " + entry["label"],
                state=classify(entry, day),
                stage=entry["stage"],
                due_on=entry["due_on"],
                last_on=entry["last_on"],
            ))
    order = {"failed": 0, "overdue": 1, "due": 2, "scheduled": 3, "passed": 4}
    rows.sort(key=lambda r: (order[r["state"]], r["due_on"] or date.max, r["label"]))
    return dict(day=day, holiday=_in_holiday(day), rows=rows)


def _stale():
    return HTTPException(409,"Review schedule updated. Return to Mistakes.")


def _previous(tenant, learner, topic, skill, source, prior):
    # Paper reviews use original local templates. Only the identity and the
    # correction date are needed from the receipt, never a submitted answer.
    avoid = []
    if source["source"]=="chapter":
        old = chapter_run.item_for(tenant,learner,source["unit"],source["step"],source["variant"],skill)
        avoid.append(old)
    elif source["source"]=="daily":
        old = daily_path.item_for(tenant,learner,source["day"],topic,source["variant"])
        avoid.append(old)
    if prior:
        avoid.append(item_for(tenant,learner,topic,skill,prior["review_day"],prior["variant"]))
    return avoid


async def _pending_stem(db, tenant, learner, topic, skill):
    """Check both opening and submitting, including tasks from an earlier release."""
    if skill >= 4 or topic not in chapter_run.TOPICS:
        return None
    unit = chapter_run.TOPICS.index(topic) + 1
    variant = await db.fetchval("""
        SELECT variant FROM school_quick_checks
         WHERE tenant_id=$1 AND learner_id=$2 AND unit=$3 AND step=$4
           AND answered_at IS NULL AND cancelled_at IS NULL
    """, tenant, learner, unit, skill)
    if variant is None:
        return None
    import quick_check_items
    item = quick_check_items.item_for(tenant, learner, unit, skill, variant)
    return item.stem or item.prompt


def _scheduled(tenant, learner, topic, skill, day, avoid, *, quick=True, blocked_stem=None, stage=0):
    drill = _paper(topic,skill)
    if isinstance(drill,network_papers.Drill):
        # The stored variant fixes both the scenario and option order.
        # Alternate a repeated stage-zero miss with the spare scenario.
        for slot in (stage,3):
            for variant in range(slot,256,4):
                q=item_for(tenant,learner,topic,skill,day,variant)
                if _changed(q,avoid):
                    return q,variant
        raise HTTPException(503,"No new question available. Please try again later.")
    start = daily_quick.BASE if quick and not drill else 0
    for variant in range(start, start+256):
        q = item_for(tenant,learner,topic,skill,day,variant)
        if (q.stem or q.prompt) == blocked_stem:
            continue
        if drill and ((q.stem or q.prompt)==drill.task or q.answer==drill.answer):
            continue
        if _changed(q,avoid):
            return q,variant
    raise HTTPException(503,"No new question available. Please try again later.")


def _view(entry,day,q):
    view = dict(day=day,topic=entry["topic"],skill=entry["skill"],label=entry["label"],
                stage=entry["stage"],prompt=q.prompt,stem=q.stem,unit=q.unit,
                options=list(q.options),format=q._notation)
    if entry["source"]=="paper":
        view.update(source="paper",display_topic=entry["display_topic"])
    return view


async def _challenge(db, tenant, learner, topic, skill, *, submitted_token=None):
    day = await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day)
    key = topic,skill
    source,prior = sources.get(key),history.get(key)
    if not source:
        raise _stale()
    entry = _entry(key,source,prior,day)
    if entry["status"]!="due":
        raise _stale()
    avoid = _previous(tenant,learner,topic,skill,source,prior)
    blocked = await _pending_stem(db, tenant, learner, topic, skill)
    # A tab opened before the upgrade may hold the v1 token. Match it to the
    # same source, day and skill before using the historical question. If that
    # question is now a pending teacher task, expire the tab without grading.
    modes = (True, False) if submitted_token and source["source"] != "paper" else (True,)
    for quick in modes:
        q,variant = _scheduled(tenant,learner,topic,skill,day,avoid,quick=quick,blocked_stem=blocked,stage=entry["stage"])
        token = sha256(f"{len(tenant)}:{tenant}:{len(learner)}:{learner}:{source['source']}:{source['request_id']}:{source['day']}:{day}:{topic}:{skill}:{variant}:{q.prompt}".encode()).hexdigest()
        if submitted_token is None or compare_digest(submitted_token,token):
            return dict(_view(entry,day,q),token=token),q,source,variant
    raise _stale()


def _grade(drill,q,answer):
    try:
        if isinstance(drill,network_papers.Drill):
            correct = network_papers.chosen(answer)==int(q.answer)
        else:
            correct = (paper_variants.check if drill else daily_items.check)(q,answer)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    return correct,None if correct else mistake_guide.identify(q,answer)


async def _practice(db, tenant, learner, topic, skill, nonce=None, answer=None):
    """Optional extra variants. Both operations use a fresh, read-only snapshot."""
    day = await db.fetchval(TODAY_SQL)
    sources,history = await _state(db,tenant,learner,day)
    key = topic,skill
    source,prior = sources.get(key),history.get(key)
    if not source:
        raise _stale()
    entry = _entry(key,source,prior,day)
    if entry["status"]=="due":
        raise _stale()

    avoid = _previous(tenant,learner,topic,skill,source,prior)
    blocked = await _pending_stem(db, tenant, learner, topic, skill)
    # Never use the next scheduled question in free practice, even if two
    # independent random seeds happen to draw the same small-domain item.
    if entry["due_on"]:
        reserved,_ = _scheduled(tenant,learner,topic,skill,entry["due_on"],avoid,blocked_stem=blocked,stage=entry["stage"])
        avoid.append(reserved)

    def generate(salt, *, legacy=False):
        # A scheduled variant is always an integer. Bind the practice
        # precondition to this student's cycle and Shanghai day across workers.
        prefix = "extra-v1:" if legacy or source["source"]=="paper" else "extra-v2:"
        item = item_for(tenant,learner,topic,skill,day,prefix+salt)
        binding = (tenant,learner,topic,skill,day,source["source"],source["request_id"],
                   source["day"],entry["last_on"],entry["stage"],salt,item.prompt)
        return item,salt+sha256(repr(binding).encode()).hexdigest()

    def fresh(item):
        stem = item.stem or item.prompt
        return stem != blocked and all(stem != (old.stem or old.prompt) for old in avoid)

    if nonce:
        earlier,expected = generate(nonce[:32])
        if not compare_digest(nonce,expected) and source["source"]!="paper":
            earlier,expected = generate(nonce[:32],legacy=True)
        if not compare_digest(nonce,expected) or not fresh(earlier):
            raise _stale()
        if answer is not None:
            correct,code = _grade(_paper(topic,skill),earlier,answer)
            return dict(correct=correct,worked=earlier.explanation,
                        **mistake_guide.public(code,brief=True))
        avoid.append(earlier)

    for attempt in range(128):
        q,nonce = generate(token_hex(16))
        # Multiple-choice or small integer domains can exhaust every answer.
        # A different stem is mandatory even in that case.
        if fresh(q) and (attempt>=32 or _changed(q,avoid)):
            return dict(**_view(entry,day,q),nonce=nonce,hint=q.hint)
    raise HTTPException(503,"No new question available. Please try again later.")


async def _item(db, tenant, learner, topic, skill):
    return (await _challenge(db,tenant,learner,topic,skill))[0]


def _result(topic, skill, day, q, correct, stage, code):
    result = dict(topic=topic,skill=skill,label=_label(topic,skill),day=day,
                  correct=correct,stage=stage,due_on=_due(day,stage),worked=q.explanation,
                  **mistake_guide.public(code,brief=True))
    drill = _paper(topic,skill)
    if drill:
        result.update(source="paper",display_topic=network_papers.TITLES[drill.unit-1]
                      if isinstance(drill,network_papers.Drill) else drill.topic)
    return result


async def _check(db, tenant, learner, body):
    # Use existing source locks in fixed order, so a newly recorded miss
    # and a review cannot race. Caller owns the read-committed transaction.
    for salt in (9618027,9618045):
        await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,$2))",
                         f"{len(tenant)}:{tenant}:{learner}",salt)
    topic,skill = body.topic,body.skill
    drill = _paper(topic,skill)
    if drill:
        # Use the exact owner key and salt of paper_practice._check.
        await db.execute("""SELECT pg_advisory_xact_lock(
            hashtextextended($1::text||':'||$2::text,9618049))""",tenant,learner)
    digest = sha256(body.request_id.bytes+bytes.fromhex(body.token)+body.answer.encode()).digest()
    old = await db.fetchrow("""SELECT topic,skill,source_id,source_day,variant,review_day,correct,stage,guide_code,answer_digest
          FROM school_recall_checks WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",
          tenant,learner,body.request_id)
    if old:
        if (topic,skill,digest)!=(old["topic"],old["skill"],old["answer_digest"]):
            raise _stale()
        if drill:
            sources = await _paper_sources(db,tenant,learner,old["source_day"])
            anchor = sources.get((topic,skill))
            if not anchor or (anchor["request_id"],anchor["day"])!=(old["source_id"],old["source_day"]):
                raise _stale()
        q = item_for(tenant,learner,topic,skill,old["review_day"],old["variant"])
        return _result(topic,skill,old["review_day"],q,old["correct"],old["stage"],old["guide_code"])
    view,q,source,variant = await _challenge(db,tenant,learner,topic,skill,submitted_token=body.token)
    correct,code = _grade(drill,q,body.answer)
    stage = view["stage"]+1 if correct else 0
    await db.execute("""INSERT INTO school_recall_checks
          (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,
           variant,correct,stage,answer_digest,guide_code)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)""",
          tenant,learner,body.request_id,topic,skill,source["request_id"],source["day"],
          view["day"],variant,correct,stage,digest,code)
    return _result(topic,skill,view["day"],q,correct,stage,code)


def teacher_routes(teacher,budget):
    router = APIRouter()

    @router.get("/v1/teacher/verification-queue")
    async def verification_queue(request:Request,who=Depends(teacher)):
        await budget(request,who,"teacher-verification-queue",60)
        state=request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await teacher_queue(db,who["tenant_id"],state)

    return router


def routes(student,budget):
    router = APIRouter(prefix="/v1/recall")

    async def read(request,who,fn,*args):
        await budget(request,who,"recall-read",180)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await fn(db,who["tenant_id"],who["subject_id"],*args)

    @router.get("")
    async def notebook(request:Request,warmup:bool=False,networks:bool=False,who=Depends(student)):
        return await read(request,who,_read,False,warmup,networks)

    @router.get("/summary")
    async def summary(request:Request,networks:bool=False,who=Depends(student)):
        return await read(request,who,_read,True,False,networks)

    @router.get("/item")
    async def item(request:Request,topic:str=Query(min_length=1,max_length=80),
                   skill:int=Query(ge=0,le=4),who=Depends(student)):
        return await read(request,who,_item,topic,skill)

    @router.get("/practice")
    async def practice(request:Request,topic:str=Query(min_length=1,max_length=80),
                       skill:int=Query(ge=0,le=4),last:str|None=Query(None,pattern=PRACTICE_NONCE),
                       who=Depends(student)):
        return await read(request,who,_practice,topic,skill,last)

    @router.post("/practice")
    async def practice_answer(request:Request,body:PracticeAnswer,who=Depends(student)):
        return await read(request,who,_practice,body.topic,body.skill,body.nonce,body.answer)

    @router.post("/check")
    async def check(request:Request,body:Check,who=Depends(student)):
        await budget(request,who,"recall-check",90)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="read_committed"):
            return await _check(db,who["tenant_id"],who["subject_id"],body)

    return router
