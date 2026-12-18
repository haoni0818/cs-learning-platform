"""A conservative comparison for the author's anonymous progress milestone."""
from datetime import timedelta

import learning_links
import skill_progress
from study_growth import LOCAL
from study_map import family


def improved(start, checked_on, point, bank, attempts, marks, archived, first, private, *, submissions):
    """Compare a passed checkpoint to the immediately preceding school submission.

    The caller has already resolved the exact card receipt and checkpoint outcome.
    Each input belongs to a single reader. The unfiltered submission metadata must
    cover the full comparison interval, including pending and revoked grades.
    A score-only timeline could skip those and resurrect an older low mark.
    """
    topic, q = start["topic"], start["question_id"]
    current = first.get(family(q))
    if (not point or not point["passed"] or not point["first"] or point["question_id"] != q
            or not current or current[2] != q or current[1] in private or family(q) in archived):
        return False
    when, aid, _ = current
    if when <= start["started_at"] or checked_on > start["started_at"].astimezone(LOCAL).date():
        return False

    linked = set(learning_links.LINKS[topic])
    earliest = checked_on - timedelta(days=28)
    previous = None
    tied = seen = False
    for row in submissions:
        key, stem, at = row["id"], row["question_id"], row["created_at"]
        if stem not in linked or row["practice_only"] or key in private or at > when:
            continue
        if key == aid:
            seen = stem == q and at == when
            continue
        day = at.astimezone(LOCAL).date()
        if day >= checked_on:
            # Receipts have a Shanghai day only. Even an intervening answer
            # earlier on that day cannot reliably be ordered before the card.
            return False
        if day < earliest:
            continue
        if previous is None or at > previous[0]:
            previous = (at, key, stem)
            tied = False
        elif at == previous[0]:
            tied = True
    if not seen or tied or previous is None:
        return False

    at, key, stem = previous
    prior = family(stem)
    if (prior == family(q) or prior in archived or first.get(prior) != previous
            or stem not in bank or stem not in attempts or not skill_progress._eligible(topic, stem, bank)):
        return False
    # Compare the same whole question or designated subparts used for a
    # checkpoint. A missing mark or incomplete allocation cannot prove a miss.
    for event, result in skill_progress._evidence(topic, stem, bank, attempts, marks, key):
        if event == (at, key):
            return not result["passed"]
    return False
