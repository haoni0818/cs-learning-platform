"""Short teacher follow-ups, using the Chapter 1 skill indices and answer formats.

Only the variant index belongs on the assignment. Regenerate its question on
read and its explanation after submission. Keep v1 stable for saved receipts.
"""
import asyncio
from collections import defaultdict
from random import Random

from fastapi import HTTPException

import chapter_run
import daily_items
import daily_path
import daily_quick
import recall


def _topic(unit, step):
    if not (type(unit) is int and 1 <= unit <= 6 and type(step) is int and 0 <= step < 4):
        raise ValueError("Invalid Chapter 1 skill.")
    return chapter_run.TOPICS[unit-1]


def item_for(tenant, learner, unit, step, variant):
    """Dedicated seed space so assignment indices never select future chapter steps."""
    topic = _topic(unit, step)
    seed = f"9618-follow-up-v1:{len(tenant)}:{tenant}:{len(learner)}:{learner}:{unit}:{step}:{variant}"
    return daily_quick.BUILDERS[topic](Random(seed), step)


def question(tenant, learner, unit, step, variant):
    item = item_for(tenant, learner, unit, step, variant)
    return dict(prompt=item.prompt, format=item._notation, unit=item.unit, options=list(item.options))


def grade(tenant, learner, unit, step, variant, answer):
    item = item_for(tenant, learner, unit, step, variant)
    try:
        correct = daily_items.check(item, answer)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return dict(correct=correct, worked=item.explanation)


# Use the original variant, never the submitted answer. Include earlier
# versions shown before a correction and the matching mixed challenge step.
_CHAPTER = """
    SELECT DISTINCT ON (learner_id,unit,step,variant,correct)
           learner_id,unit,step,variant,correct,request_id,attempt,
           (checked_at AT TIME ZONE 'Asia/Shanghai')::date AS day
    FROM school_chapter_checks
    WHERE tenant_id=$1 AND learner_id=ANY($2::text[])
      AND (unit=$3 OR (unit=7 AND step=$4))
    ORDER BY learner_id,unit,step,variant,correct,attempt DESC
"""
_DAILY = """
    SELECT DISTINCT ON (c.learner_id,c.day,c.variant,c.correct)
           c.learner_id,c.day,c.variant,c.correct,c.request_id
    FROM school_daily_checks c JOIN school_daily_paths p USING (tenant_id,learner_id,day)
    WHERE c.tenant_id=$1 AND c.learner_id=ANY($2::text[])
      AND p.topics[c.step_index+1]=$3 AND c.day<=$4
    ORDER BY c.learner_id,c.day DESC,c.variant DESC,c.correct,c.attempt DESC
"""
_RECALL = """
    SELECT learner_id,source_id,source_day,review_day,variant,stage,correct
    FROM school_recall_checks
    WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND topic=$3 AND skill=$4
      AND review_day<=$5
    ORDER BY learner_id,review_day DESC
"""
_ISSUED = """
    SELECT learner_id,variant,answered_at IS NULL AND cancelled_at IS NULL AS pending
    FROM school_quick_checks
    WHERE tenant_id=$1 AND learner_id=ANY($2::text[]) AND unit=$3 AND step=$4
    ORDER BY learner_id,created_at DESC
"""


def _choose(owner, unit, step, seen, recent):
    # Never repeat a stem. Prefer an entirely new answer. In a small answer
    # space (e.g. RLE sizes) an older answer is fine after trying alternatives.
    stems = {q.stem or q.prompt for q in seen}
    answers = {q.answer for q in seen}
    fallback = None
    for variant in range(512):
        q = item_for(*owner, unit, step, variant)
        if (q.stem or q.prompt) in stems or q.answer in recent:
            continue
        if q.answer not in answers:
            return variant
        if fallback is None:
            fallback = variant
        if variant >= 48:
            break
    return fallback


def _select(tenant, learner, unit, step, day, history):
    owner = tenant, learner
    topic = _topic(unit, step)
    latest = {}
    for row in history["chapter"]:
        key = row["unit"], row["step"]
        if key not in latest or row["attempt"] > latest[key]["attempt"]:
            latest[key] = row
    base = latest.get((unit, step))
    if not base or not base["correct"] or base["attempt"] < 2:
        return None
    # The challenge uses the hardest step of a completed unit, not its index.
    mixed = all((unit, i) in latest for i in range(4)) and chapter_run._skill(latest, 7, unit-1) == step
    seen = []
    recent = {chapter_run.item_for(*owner, unit, step, base["variant"]).answer}
    misses = {}
    for row in history["chapter"]:
        if row["unit"] == 7:
            if not mixed:
                continue
        elif row["step"] != step:
            continue
        seen.append(chapter_run.item_for(*owner, row["unit"], row["step"], row["variant"], step))
        if not row["correct"] and row["day"] <= day:
            if row["unit"] not in misses or row["attempt"] > misses[row["unit"]]["attempt"]:
                misses[row["unit"]] = row

    # Mirror recall._sources for this one skill. Mixed wins chapter ties,
    # chapter wins daily ties, and the newest daily variant wins within a day.
    source = None
    if misses:
        source = dict(max(misses.values(), key=lambda r: (r["day"], r["unit"])), source="chapter")
    for row in history["daily"]:
        seed = daily_path.item_seed(*owner, row["day"], topic, row["variant"])
        if daily_items.skill_for(topic, seed) != step:
            continue
        seen.append(daily_path.item_for(*owner, row["day"], topic, row["variant"]))
        if not row["correct"] and (not source or row["day"] > source["day"]):
            source = dict(row, source="daily")

    blocked = None
    for kind in ("recall", "issued"):
        for index, row in enumerate(history[kind]):
            item = (recall.item_for(*owner, topic, step, row["review_day"], row["variant"])
                    if kind == "recall" else item_for(*owner, unit, step, row["variant"]))
            seen.append(item)
            if kind == "issued" and row.get("pending"):
                blocked = item.stem or item.prompt
            if not index:
                recent.add(item.answer)
    if source:
        prior = history["recall"][0] if history["recall"] else None
        due = recall._entry((topic, step), source, prior, day)["due_on"]
        if due:
            avoid = recall._previous(*owner, topic, step, source, prior)
            # Overdue reviews are generated for today, not their missed date.
            scheduled = (*owner, topic, step, max(day, due), avoid)
            reserved, _ = recall._scheduled(*scheduled, blocked_stem=blocked)
            seen.append(reserved)
            recent.add(reserved.answer)
            if due <= day:
                # A review already open in a pre-upgrade tab still has a valid
                # token today. Keep its stem out of new assignments as well.
                previous, _ = recall._scheduled(*scheduled, quick=False, blocked_stem=blocked)
                seen.append(previous)
    return _choose(owner, unit, step, seen, recent)


async def select_variants(db, tenant, learners, unit, step):
    """Select one variant per learner in the caller's read-committed write transaction.

    None signals no eligible fresh item. Refuse a partial assignment at the call site.
    """
    topic = _topic(unit, step)
    ids = sorted(set(learners))
    if not ids:
        return {}
    if not db.is_in_transaction():
        raise RuntimeError("Follow-up selection requires a transaction.")
    # Take the same locks as recall._check, in a consistent order per batch.
    owners = [f"{len(tenant)}:{tenant}:{learner}" for learner in ids]
    for salt in (9618027, 9618045):
        await db.execute("""SELECT pg_advisory_xact_lock(hashtextextended(owner,$2))
                            FROM unnest($1::text[]) AS owners(owner)""", owners, salt)
    day = await db.fetchval(recall.TODAY_SQL)
    histories = {learner: defaultdict(list) for learner in ids}
    for key, sql, args in (
        ("chapter", _CHAPTER, (unit, unit-1)),
        ("daily", _DAILY, (topic, day)),
        ("recall", _RECALL, (topic, step, day)),
        ("issued", _ISSUED, (unit, step)),
    ):
        for row in await db.fetch(sql, tenant, ids, *args):
            histories[row["learner_id"]][key].append(row)
    return await asyncio.to_thread(
        lambda: {learner: _select(tenant, learner, unit, step, day, rows)
                 for learner, rows in histories.items()})
