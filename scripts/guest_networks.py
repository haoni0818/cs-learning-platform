"""Public, original 9618 section 2.1 activities. No paper scans or grade records."""

from random import Random

import cards_systems
import network_items
from network_variants_a import EXTRA as FIRST
from network_variants_b import EXTRA as LAST


# Keep cards lighter than an exam calculation. Include any nonessential
# numerical assumptions in the prompt and preserve the original card slots.
_QUICK = {
    (5, 2): (
        "A signal takes 240 ms to reach a satellite ground station. A reply takes the same route. "
        "Ignoring processing time, what is the minimum round trip?",
        "480 ms. Count both the outward and return journeys, each taking 240 ms.",
    ),
    (7, 2): (
        "A subnet contains 192.168.6.64 to 192.168.6.127. Which device shares it with 192.168.6.70, "
        "the one ending in .120 or .130?",
        "The device ending in .120. Both 70 and 120 are inside the block. The next block starts at 128.",
    ),
    (7, 3): (
        "A subnet runs from 10.2.1.64 to 10.2.1.95. The first address identifies the network and the last "
        "is reserved for broadcast. Which addresses can hosts use?",
        "10.2.1.65 to 10.2.1.94. Leave the network and broadcast addresses out of the host range.",
    ),
    (8, 2): (
        "A cloud job runs 2 instances for 3 hours at $1 per instance-hour. The transfer costs $2 in total. What is the total cost?",
        "$8. The 6 instance-hours cost $6. The single transfer charge adds $2.",
    ),
}


def _case(unit, skill, index, used):
    seed = f"network-study-v1:{unit}:{skill}:{index}"
    if index < 2:
        item = network_items.item_for(unit, skill, index, seed)
        prompt, hint, worked = item.prompt, item.hint, item.worked
        options, key = item.options, item.key
    else:
        source = FIRST if unit <= 5 else LAST
        prompt, answer, b, c, hint, worked = source[unit, skill][index-2]
        options = [answer, b, c]
        Random(seed).shuffle(options)
        key = options.index(answer)
    if len(set(options)) != 3 or not all(isinstance(x, str) and x.strip() for x in (*options, prompt, hint, worked)):
        raise ValueError(f"Invalid case for network topic {unit}, skill {skill}, variant {index}")
    # Give every position a turn in each four-case set. Re-order only
    # public choices, never the source or the saved variant numbers.
    options = list(options)
    remaining = [n for n in range(3) if n not in used]
    if key in used and len(remaining) == 4-index:
        target = Random(seed+"-position").choice(remaining)
        options[key], options[target] = options[target], options[key]
        key = target
    used.add(key)
    return dict(prompt=prompt, format="choice", options=options, key=key, answer=options[key],
                unit="", hint=hint, explanation=worked)


def network_topics():
    """Reserve four skill IDs per topic, using positions 0, 1 and 2 only."""
    result = []
    cards = {row["id"]: row for row in cards_systems.CARDS if row["id"].startswith("as-02-")}
    for unit, (title, labels) in enumerate(zip(network_items.TITLES, network_items.SKILLS, strict=True), 1):
        deck = []
        for slot in range(4):
            row = cards[f"as-02-{unit:02d}-{slot+1}"]
            if row["topic"] != network_items.TOPICS[unit-1]:
                raise ValueError("Unexpected network card order")
            front, back = _QUICK.get((unit, slot), (row["front"], row["back"]))
            deck.append(dict(front=front, back=back))
        skills = []
        for skill, label in enumerate(labels):
            used = set()
            skills.append(dict(name=label, items=[_case(unit, skill, index, used) for index in range(4)]))
        result.append(dict(name=title, skills=skills, cards=deck))
    return result
