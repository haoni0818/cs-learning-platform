"""Private Chapter 1 practice receipts, kept separate from exam marks.

The caller supplies a single read-only snapshot and its Shanghai calendar day.
The fixed chapter sets establish first tries and corrections. Mixed questions
count towards the path, never towards a second pass on a foundation skill.
"""
from collections import Counter

import as_cards
import card_path
import chapter_run
import network_items
import network_run
import recall


# Restrict the lookup to the built-in topic sets a Chapter 1 student can open.
# A shared card with the same topic text is not part of these sets.
LATEST_CARDS = """
    SELECT DISTINCT ON (card_id) card_id, stage, due_on, seq
    FROM school_card_checks
    WHERE tenant_id=$1 AND learner_id=$2 AND card_id=ANY($3::text[]) AND checked_on<=$4
    ORDER BY card_id,seq DESC
"""


def _state(row):
    if row is None:
        return "unseen"
    if not row["correct"]:
        return "pending"
    return "first" if row["attempt"] == 1 else "retry"


def _checked(skills):
    counts = Counter(skill["state"] for skill in skills)
    return dict(total=sum(counts.values()), first=counts["first"], retry=counts["retry"],
                pending=counts["pending"], unseen=counts["unseen"])


def _cards(ids, receipts, day):
    # Self-ratings can change on any repeat, even within the same day.
    overview = card_path.overview(ids, receipts, day)
    return {key: overview[key] for key in ("total", "seen", "known", "missed", "due", "next_on")}


def _review(key, sources, history, day):
    if key not in sources:
        return None
    entry = recall._entry(key, sources[key], history.get(key), day)
    return {field: entry[field] for field in ("source", "stage", "status", "due_on", "last_correct")}


def _chapter(rows, unit, step):
    index = step if unit == 7 else unit - 1
    skill = chapter_run._skill(rows, unit, step)
    return dict(kind="chapter", unit=unit, topic=chapter_run.TOPICS[index],
                skill=skill, label=chapter_run.SKILLS[index][skill])


def _next(rows, units, due, cards, day, signals):
    # Each chapter link must be the exact next playable step of that unit.
    pending = []
    for group in units:
        if group["status"] == "open":
            key = group["unit"], group["completed"]
            if key in rows and not rows[key]["correct"]:
                pending.append(key)
    if pending:
        return _chapter(rows, *max(pending, key=lambda key: rows[key]["checked_at"]))
    if due:
        _, _, topic, skill = min(due)
        unit = chapter_run.TOPICS.index(topic) + 1
        return dict(kind="recall", unit=unit, topic=topic, skill=skill,
                    label=chapter_run.SKILLS[unit-1][skill])
    unit, _ = chapter_run._recommend(rows, units, signals)
    if units[unit-1]["status"] == "open":
        return _chapter(rows, unit, units[unit-1]["completed"])
    # Use the same chapter selection as the flashcard launcher, including
    # the ordering of cards which fall due on the same date.
    if any(card["due_on"] <= day for card in cards.values()):
        kind, topic, _, _ = card_path.Deck(day, cards, []).chapter_batch(1)
        if kind == "review" and topic in chapter_run.TOPICS:
            return dict(kind="cards", unit=chapter_run.TOPICS.index(topic)+1,
                        topic=topic, skill=None, label="Review flashcards")
    return None


async def read(db, tenant, learner, day, *, signals=None):
    """Describe one learner's practice without projecting IDs or answers."""
    rows = await chapter_run._latest(db, tenant, learner)
    units = chapter_run._progress(rows)
    challenge = units[-1]
    mixed = dict(passed=challenge["completed"], total=challenge["count"],
                 unlocked=challenge["status"] != "locked", finished=challenge["status"] == "complete")
    ids = [key for topic in chapter_run.TOPICS for key in as_cards.TOPICS[topic]]
    net_ids = [key for topic in network_items.TOPICS for key in as_cards.TOPICS[topic]]
    receipts = {r["card_id"]: r for r in await db.fetch(LATEST_CARDS,tenant,learner,ids+net_ids,day)}
    cards = {key:receipts[key] for key in ids if key in receipts}
    networks = await _network_activity(db,tenant,learner,day,rows,mixed["finished"],net_ids,receipts)
    sources, history = await recall._state(db, tenant, learner, day)
    topics, due, waiting = [], [], []
    reviews = dict(due=0, waiting=0, kept=0)
    # Iterate the syllabus, never inferred keywords, daily variant IDs or
    # raw topic strings supplied by a card author.
    for unit, (topic, labels) in enumerate(zip(chapter_run.TOPICS, chapter_run.SKILLS), 1):
        skills = []
        for step, label in enumerate(labels):
            review = _review((topic, step), sources, history, day)
            skills.append(dict(step=step, label=label, state=_state(rows.get((unit, step))), review=review))
            if review:
                status = review["status"]
                reviews[status] += 1
                if status == "due":
                    due.append((review["due_on"], review["stage"], topic, step))
                elif status == "waiting":
                    waiting.append(review["due_on"])
        topics.append(dict(unit=unit, topic=topic, skills=skills, checked=_checked(skills),
                           cards=_cards(as_cards.TOPICS[topic], cards, day)))
    reviews["next_on"] = min(waiting, default=None)
    return dict(checked=_checked(s for t in topics for s in t["skills"]),
                cards=_cards(ids, cards, day), reviews=reviews, topics=topics,
                mixed=mixed, networks=networks, next=_next(rows, units, due, cards, day, signals))


async def _network_activity(db,tenant,learner,day,first,first_finished,ids,receipts):
    rows = await network_run._latest(db,tenant,learner)
    j = network_run.journey(rows,day)
    chosen = network_run.preferred(first,rows,first_finished=first_finished,second_finished=j["finished"])
    topics = []
    for unit,(topic,labels) in enumerate(zip(network_items.TOPICS,network_items.SKILLS),1):
        skills = [dict(step=i,label=label,state=_state(rows.get((unit,i)))) for i,label in enumerate(labels)]
        topics.append(dict(unit=unit,topic=topic,title=network_items.TITLES[unit-1],skills=skills,
                           checked=_checked(skills),cards=_cards(as_cards.TOPICS[topic],receipts,day)))
    mixed = dict(passed=j["progress"][-1],total=9,unlocked=sum(j["progress"][:-1])==27,finished=j["finished"])
    return dict(active=chosen,checked=_checked(s for t in topics for s in t["skills"]),
                cards=_cards(ids,receipts,day),topics=topics,mixed=mixed,
                next={k:j[k] for k in ("unit","title","step","skill","count","resumed")})
