"""Daily presentation cap for due queues (P0-8).

Pure scheduling only: this decides how many already-due items are *presented*
today and which later day the rest are presented on. It never moves a due
date, resets an interval stage, or drops an item -- deferral is presentation
pacing, not a schedule change, so badge/evidence judgement is untouched.

Defaults from the ticket (pending review): mistake verifications <= 3/day,
flashcards <= 10/day, counted separately from Daily three. Teacher-assigned
or teacher follow-up items are always presented today and do not consume the
cap, so homework can never be squeezed out by a backlog. Students may opt
into an extra set (`extra=True`), which presents everything today.
"""
from datetime import date, timedelta
from sys import float_info

CAPS = {"mistake": 3, "card": 10}


def _priority(item, today):
    overdue = (today - item["due_on"]).days if item.get("due_on") else 0
    return (
        0 if overdue > 0 and item.get("high_frequency") else 1,
        0 if item.get("teacher") else 1,
        item.get("due_on") or date.max,
        (0, item["id"], "") if isinstance(item.get("id"), int) else (1, 0, str(item.get("id", ""))),
    )


def plan(items, today, caps=None, extra=False):
    """Split due items into today's presentation and a deferral plan.

    Each item is a dict with at least `kind` ("mistake"/"card"), `due_on`
    (date), and `skill` (same-skill items never share a presentation day).
    Optional: `teacher`, `high_frequency`. Returns dict with `today` (items
    in priority order), `deferred` (list of {"item", "present_on"}), and
    counts. Input items are not mutated.
    """
    if caps is not None and not isinstance(caps, dict):
        raise ValueError("Due-queue caps must be a mapping")
    caps = {**CAPS, **(caps or {})}
    # An unknown kind or a non-positive cap could never be presented, so
    # the pacing loop below would spin forever instead of failing fast.
    if any(type(cap) is not int or cap < 1 for cap in caps.values()):
        raise ValueError("Due-queue caps must be positive integers")
    if type(today) is not date:
        raise ValueError("Invalid due-queue date")
    # Validation and sorting must see the same rows, including generators.
    try:
        ordered = list(items)
    except TypeError:
        raise ValueError("Due-queue items must be mappings") from None
    if any(not isinstance(item, dict) for item in ordered):
        raise ValueError("Due-queue items must be mappings")
    try:
        unknown = any(item.get("kind") not in caps for item in ordered)
    except TypeError:  # unhashable kind, e.g. a list from malformed data
        raise ValueError("Unknown due-queue item kind") from None
    if unknown:
        raise ValueError("Unknown due-queue item kind")
    if any(item.get("due_on") is not None and type(item["due_on"]) is not date for item in ordered):
        raise ValueError("Invalid due-queue date")
    try:
        for item in ordered:
            hash(item.get("skill"))
    except TypeError:
        raise ValueError("Invalid due-queue skill") from None
    ordered.sort(key=lambda i: _priority(i, today))
    if extra:
        return dict(today=ordered, deferred=[], deferred_count=0, next_on=None)
    per_day = {}  # date -> {"counts": {kind: n}, "skills": set}
    presented, deferred = [], []
    for item in ordered:
        day = today
        while True:
            slot = per_day.setdefault(day, {"counts": {}, "skills": set()})
            skill = item.get("skill")
            capped = (not item.get("teacher")
                      and slot["counts"].get(item["kind"], 0) >= caps.get(item["kind"], 0))
            if capped or (skill is not None and skill in slot["skills"]):
                if day == date.max:
                    raise ValueError("Deferred date exceeds the calendar")
                day += timedelta(days=1)
                continue
            break
        slot["skills"].add(item.get("skill"))
        if not item.get("teacher"):
            slot["counts"][item["kind"]] = slot["counts"].get(item["kind"], 0) + 1
        if day == today:
            presented.append(item)
        else:
            deferred.append(dict(item=item, present_on=day))
    return dict(today=presented, deferred=deferred,
                deferred_count=len(deferred),
                next_on=min((d["present_on"] for d in deferred), default=None))


def deferral_copy(count, next_on=None):
    """Student-facing reassurance; never a red badge, never silent."""
    if type(count) is not int or count < 1:
        return ""
    when = f" from {next_on:%d %b}" if type(next_on) is date else " over the next few days"
    return (f"{count} more {'is' if count == 1 else 'are'} paced{when} "
            "so today stays doable — nothing is overdue-penalised.")


def backlog_median(counts):
    """Teacher guardrail: class median backlog, never a personal ranking."""
    # Compare without converting unbounded Python integers to float. A
    # midpoint computed from the gap also avoids overflowing the sum.
    try:
        values = sorted(c for c in counts if type(c) in (int, float) and 0 <= c <= float_info.max)
    except TypeError:
        return None
    if not values:
        return None
    mid = len(values) // 2
    if len(values) % 2:
        return values[mid]
    lower, upper = values[mid - 1], values[mid]
    return lower + (upper - lower) / 2
