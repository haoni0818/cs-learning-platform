"""Build the public choice lessons, keeping all old item and skill IDs stable."""
from random import Random

from paper_three_a import TOPICS as FIRST
from paper_three_b import TOPICS as LAST
from network_feedback_a import FEEDBACK as LAN
from network_feedback_b import FEEDBACK as LINKS
from network_feedback_c import FEEDBACK as WEB
from paper_three_feedback_a import FEEDBACK as PAPER_3_FIRST
from paper_three_feedback_b import FEEDBACK as PAPER_3_LAST
from g12_programming_feedback import FEEDBACK as PROGRAMMING
from scripts.guest_networks import network_topics


def _choice_topics(source, seed, start):
    result = []
    seen = set()
    for n, topic in enumerate(source, start):
        cards = [dict(front=f, back=b) for f, b in topic["cards"]]
        skills = []
        for s, skill in enumerate(topic["skills"]):
            rng = Random(f"{seed}:{n}:{s}")
            positions = [0, 1, 2, rng.randrange(3)]
            rng.shuffle(positions)
            items = []
            for key, entry in zip(positions, skill["items"], strict=True):
                prompt, answer, b, c, hint, why = entry
                options = [b, c]
                rng.shuffle(options)
                options.insert(key, answer)
                if len(set(options)) != 3 or prompt in seen or not all(v.strip() for v in entry):
                    raise ValueError(f"Invalid choice prompt for {topic['name']} / {s}")
                seen.add(prompt)
                items.append(dict(prompt=prompt, format="choice", options=options, key=key,
                                  answer=answer, unit="", hint=hint, explanation=why))
            skills.append(dict(name=skill["name"], items=items))
        if (len(skills) != 3 or len(cards) != 4
                or any(not c["front"].strip() or not c["back"].strip() for c in cards)):
            raise ValueError(f"Unexpected choice topic dimensions for {topic['name']}")
        result.append(dict(name=topic["name"], skills=skills, cards=cards))
    return result


def paper_three():
    result = _choice_topics(FIRST + LAST, "paper-3-v1", 13)
    if len(result) != 6:
        raise ValueError("Expected chapters 13 to 18")
    return result


def programming():
    from g12_review_topics import TOPICS

    result = _choice_topics(TOPICS, "g12-programming-v1", 0)
    if [t["name"] for t in result] != ["Python OOP", "Declarative programming", "Assembly language"]:
        raise ValueError("Programming topic order must match the homework skill IDs")
    return result


def _attach_checks(topics, records, first, seed, seen):
    # Match by the actual distractor text, never its position after the
    # lesson is shuffled. A check is optional and has no practice ID.
    feedback = records.copy()
    for n, topic in enumerate(topics, first):
        for s, skill in enumerate(topic["skills"]):
            keys = [0, 1, 0, 1]
            Random(f"{seed}:{n}:{s}").shuffle(keys)
            for i, item in enumerate(skill["items"]):
                row = feedback.pop((n, s, i), None)
                if not row:
                    raise ValueError(f"Missing option advice for {topic['name']} / {s} / {i}")
                tips, prompt, answer, other, why = row
                if (set(tips) != set(item["options"]) - {item["answer"]} or answer == other
                        or len(set(tips.values())) != 2
                        or prompt in seen or not all(v.strip() for v in (*tips.values(), prompt, answer, other, why))):
                    raise ValueError(f"Incorrect option advice for {topic['name']} / {s} / {i}")
                seen.add(prompt)
                item["tips"] = [tips.get(v) for v in item["options"]]
                options = [other]
                options.insert(keys[i], answer)
                item["check"] = dict(prompt=prompt, options=options, key=keys[i], why=why)
    if feedback:
        raise ValueError("Unexpected option advice")


def public_topics():
    network, theory, code = network_topics(), paper_three(), programming()
    topics = network + theory + code
    seen = {q["prompt"] for t in topics for s in t["skills"] for q in s["items"]}
    _attach_checks(network, LAN | LINKS | WEB, 1, "check", seen)
    _attach_checks(theory, PAPER_3_FIRST | PAPER_3_LAST, 13, "theory-check", seen)
    _attach_checks(code, PROGRAMMING, 0, "code-check", seen)
    return topics
