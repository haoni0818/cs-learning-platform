"""Build the public choice lessons, keeping all old item and skill IDs stable."""
from random import Random

from paper_three_a import TOPICS as FIRST
from paper_three_b import TOPICS as LAST
from network_feedback_a import FEEDBACK as LAN
from network_feedback_b import FEEDBACK as LINKS
from network_feedback_c import FEEDBACK as WEB
from scripts.guest_networks import network_topics


def paper_three():
    result = []
    seen = set()
    for n, topic in enumerate(FIRST + LAST, 13):
        cards = [dict(front=f, back=b) for f, b in topic["cards"]]
        skills = []
        for s, skill in enumerate(topic["skills"]):
            rng = Random(f"paper-3-v1:{n}:{s}")
            positions = [0, 1, 2, rng.randrange(3)]
            rng.shuffle(positions)
            items = []
            for key, entry in zip(positions, skill["items"], strict=True):
                prompt, answer, b, c, hint, why = entry
                options = [b, c]
                rng.shuffle(options)
                options.insert(key, answer)
                if len(set(options)) != 3 or prompt in seen or not all(v.strip() for v in entry):
                    raise ValueError(f"Invalid Paper 3 prompt for {n} / {s}")
                seen.add(prompt)
                items.append(dict(prompt=prompt, format="choice", options=options, key=key,
                                  answer=answer, unit="", hint=hint, explanation=why))
            skills.append(dict(name=skill["name"], items=items))
        if len(skills) != 3 or len(cards) != 4:
            raise ValueError(f"Unexpected Paper 3 dimensions at {n}")
        result.append(dict(name=topic["name"], skills=skills, cards=cards))
    if len(result) != 6:
        raise ValueError("Expected chapters 13 to 18")
    return result


def public_topics():
    topics = network_topics()
    feedback = LAN | LINKS | WEB
    seen = set()
    for n, topic in enumerate(topics, 1):
        for s, skill in enumerate(topic["skills"]):
            keys = [0, 1, 0, 1]
            Random(f"check:{n}:{s}").shuffle(keys)
            for i, item in enumerate(skill["items"]):
                tips, prompt, answer, other, why = feedback.pop((n, s, i))
                if (set(tips) != set(item["options"]) - {item["answer"]} or answer == other
                        or prompt in seen or not all(v.strip() for v in (*tips.values(), prompt, answer, other, why))):
                    raise ValueError(f"Incorrect option advice at {n}, {s}, {i}")
                seen.add(prompt)
                item["tips"] = [tips.get(v) for v in item["options"]]
                options = [other]
                options.insert(keys[i], answer)
                item["check"] = dict(prompt=prompt, options=options, key=keys[i], why=why)
    if feedback:
        raise ValueError("Unexpected option advice")
    return topics + paper_three()
