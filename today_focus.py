"""One student's current topic, read inside the existing practice-plan snapshot.

The compact view does not select post bodies, emit peer identifiers, invent
marks for mixed questions, or maintain any mastery counter of its own.
"""
import asyncio
from datetime import date

from as_cards import TOPICS
import card_path
import community
import exam_badges
import learning_links
import study_growth


def priorities(items, progress, deck):
    """Explicit work first; separate genuine grade signals from self-reports."""
    order={}
    def offer(topic,rank,reason):
        if topic in TOPICS and topic in learning_links.LINKS and (
                topic not in order or rank<order[topic][0]):
            order[topic]=(rank,reason)
    for item in items:
        if item["kind"] in ("assigned","set"):
            offer(item["topic"],0 if item["kind"]=="assigned" else 1,item["kind"])
    for row in progress:
        if row["stage"]=="retry":
            offer(row["topic"],2,"retry")
    for row in sorted((p for p in progress if p["due"] and p["target"]),key=lambda p:p["next_on"] or date.max):
        offer(row["topic"],3,"due")
    for row in progress:
        if row["stage"]=="history" and row["history"]["weak"]:
            offer(row["topic"],4,"history")
    for key in deck.due:
        if key in deck.names:offer(deck.names[key],5,"cards")
    for q in items:
        if q["kind"] not in ("assigned","set"):
            offer(q["topic"],6 if q["kind"] in ("history","retry","daily") else 7,q["kind"])
    for topic,stats in deck.builtins.items():
        if 0<stats["seen"]<stats["total"]:
            offer(topic,8,"resume")
    for row in progress:
        if row["stage"]=="pending":
            offer(row["topic"],9,"pending")
    for t in TOPICS:
        offer(t,10,"chapter")
    return dict((t,order[t][1]) for t in sorted(order,key=lambda k:order[k][0]))


def _stats(deck,ids):
    return dict(**card_path.overview(ids,deck.state,deck.today),
        checked_today=sum(1 for key in ids if key in deck.state and
                          deck.state[key]["checked_on"]==deck.today))


def _focus(day,requested,bank,attempts,marks,archive,progress,items,deck):
    choices=priorities(items,progress,deck)
    recommended=next(iter(choices))
    t=requested or recommended
    row=exam_badges._view(day,bank,attempts,marks,archive,evidence=progress,only=t)["topics"][0]
    result={k:row[k] for k in ("topic","chapter","stage","level","action","target","next_on","due",
                               "latest","history","capacity","missing_parts")}
    # Keep a teacher's assigned paper separate from any automatic medal target.
    # A task may not be eligible for a medal or may already have been attempted.
    task=next((q for q in items if q["topic"]==t and q["kind"] in ("assigned","set")),None)
    result["task"]={k:task[k] for k in ("kind","question_id","focus")} if task else None
    return dict(**result,day=day,reason=choices[t],recommended=recommended,
                suggestions=list(choices)[:3],cards=_stats(deck,TOPICS[t]),
                peers=_stats(deck,deck.peers.get(t,())))


async def read(db,who,day,requested,bank,attempts,marks,archive,progress,queue,*,daily_log=False):
    tenant,learner=who["tenant_id"],who["subject_id"]
    state={row["card_id"]:row for row in await db.fetch(study_growth.LAST_SQL,tenant,learner)}
    shared=await db.fetch(card_path.SHARED,tenant,learner,community.CARD_LIMIT,day)
    deck=card_path.Deck(day,state,shared)
    # Derive weekly counters from this exact same deck. The route cannot disagree
    # with itself as a new Shanghai day starts or a peer card is withdrawn.
    due=dict(due_new=sum(k not in state for k in deck.names),due_review=len(deck.due))
    week=await study_growth._week(db,tenant,learner,today=day,due=due,daily_log=daily_log)
    focus=await asyncio.to_thread(_focus,day,requested,bank,attempts,marks,archive,progress,queue.items,deck)
    return dict(week=week,focus=focus)
