"""Chapter 2 cases for daily homework review. Keep v1 slots stable for replay."""

from random import Random

import network_items


# Unit 7 already has a daily IPv4 generator and existing receipts.
_UNITS = {topic: unit for unit, topic in enumerate(network_items.TOPICS, 1) if unit != 7}
TOPICS = tuple(_UNITS)


def scope(topic: str, seed: str) -> tuple[int, int, int]:
    """Resolve a seed to one of the three skills and its two distinct cases."""
    if not isinstance(topic, str) or topic not in _UNITS or not isinstance(seed, str):
        raise ValueError("Choose a supported network topic and supply a text seed.")
    unit = _UNITS[topic]
    rng = Random(f"9618-daily-network-v1:{unit}:{seed}")
    skill, case = divmod(rng.randrange(6), 2)
    return unit, skill, case


def make(topic: str, seed: str):
    from daily_items import Item

    problem = network_items.item_for(*scope(topic, seed), seed)
    choices = "\n".join(f"{i}. {option}" for i, option in enumerate(problem.options, 1))
    return Item(f"{problem.prompt}\n{choices}", "", problem.hint, problem.worked,
                str(problem.key + 1), "choice", problem.prompt, problem.options)
