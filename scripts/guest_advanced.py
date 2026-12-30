"""Build the public choice lessons, keeping all old item and skill IDs stable."""
from random import Random

from paper_three_a import TOPICS as FIRST
from paper_three_b import TOPICS as LAST
from network_feedback_a import FEEDBACK as LAN
from network_feedback_b import FEEDBACK as LINKS
from network_feedback_c import FEEDBACK as WEB
from paper_three_feedback_a import FEEDBACK as PAPER_3_FIRST
from paper_three_feedback_b import FEEDBACK as PAPER_3_LAST
from g12_programming_feedback import FEEDBACK as ORIGINAL_PROGRAMMING
import g12_variants_oop
import g12_variants_logic
import g12_variants_assembly
import theory13
import theory14
import theory15
import theory16
import theory17
import theory18
import theory_checks_13_15
import theory_checks_16_18
import programming_checks
import lan_review_examples
import client_review_examples
import topology_review_examples
import hardware_review_examples
import media_review_examples
import ethernet_review_examples
import ip_review_examples
import cloud_review_examples
import web_review_examples
from scripts.guest_networks import network_topics

PARALLELS = tuple(((m.VARIANTS, m.HINTS), *m.ROUNDS)
                  for m in (g12_variants_oop, g12_variants_logic, g12_variants_assembly))


def _choice_rounds(start, examples, count):
    # Authors group examples by operation. Each consecutive block of four
    # contains one more example per operation in the original order.
    ids = range(start, start + 3)
    if set(ids) != set(examples):
        raise ValueError(f"Unexpected skill group starting at {start}")
    rounds = [([], []) for _ in range(count)]
    for skill in ids:
        if len(examples[skill]) != 4:
            raise ValueError(f"Expected four operations for skill {skill}")
        for entries, hints in rounds:
            entries.append([])
            hints.append([])
        for group in examples[skill]:
            for (entries, hints), row in zip(rounds, group, strict=True):
                prompt, answer, b, c, hint, why, alt, tip_b, tip_c, check, right, wrong, reason = row
                advice = ({b: tip_b, c: tip_c}, check, right, wrong, reason)
                entries[-1].append(((prompt, answer, b, c, hint, why), advice))
                hints[-1].append(alt)
    return rounds


THEORY_ROUNDS = tuple(_choice_rounds(60 + 4 * n, m.EXAMPLES, 3) for n, m in enumerate(
    (theory13, theory14, theory15, theory16, theory17, theory18)))


def _append_checks(rounds, examples, first_id):
    # A fourth parallel leaves room for a hinted attempt before three
    # independent reviews. Do not reseed or replace published questions.
    expected = {first_id + 4 * n + j for n in range(len(rounds)) for j in range(3)}
    if set(examples) != expected:
        raise ValueError(f"Unexpected follow-up skills starting at {first_id}")
    result = []
    for n, prior in enumerate(rounds):
        start = first_id + 4 * n
        group = {s: [(row,) for row in examples[s]] for s in range(start, start + 3)}
        result.append((*prior, *_choice_rounds(start, group, 1)))
    return tuple(result)


THEORY_ROUNDS = _append_checks(THEORY_ROUNDS, theory_checks_13_15.EXAMPLES | theory_checks_16_18.EXAMPLES, 60)
PARALLELS = _append_checks(PARALLELS, programming_checks.EXAMPLES, 84)

# Each original now has four alternatives testing the same operation.
NETWORK_ROUNDS = {
    start: _choice_rounds(start, module.EXAMPLES, 4)
    for start, module in ((24, lan_review_examples), (28, client_review_examples),
                          (32, topology_review_examples), (36, hardware_review_examples),
                          (40, media_review_examples), (44, ethernet_review_examples),
                          (48, ip_review_examples), (52, cloud_review_examples),
                          (56, web_review_examples))
}


def _extra_feedback(parallels, start):
    return {
        (topic, skill, i): feedback
        for topic, rounds in enumerate(parallels, start)
        for batch, (variants, _) in enumerate(rounds, 1)
        for skill, rows in enumerate(variants)
        for i, (_, feedback) in enumerate(rows, 4 * batch)
    }


PROGRAMMING = ORIGINAL_PROGRAMMING | _extra_feedback(PARALLELS, 0)
THEORY = PAPER_3_FIRST | PAPER_3_LAST | _extra_feedback(THEORY_ROUNDS, 13)


def _choice(entry, key, rng, seen):
    prompt, answer, b, c, hint, why = entry
    options = [b, c]
    rng.shuffle(options)
    options.insert(key, answer)
    if len(set(options)) != 3 or prompt in seen or not all(v.strip() for v in entry):
        raise ValueError(f"Invalid choice prompt: {prompt}")
    seen.add(prompt)
    return dict(prompt=prompt, format="choice", options=options, key=key,
                answer=answer, unit="", hint=hint, explanation=why)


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
            items = [_choice(entry, key, rng, seen)
                     for key, entry in zip(positions, skill["items"], strict=True)]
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
    return _extend(result, THEORY_ROUNDS, "theory")


def programming():
    from g12_review_topics import TOPICS

    result = _choice_topics(TOPICS, "g12-programming-v1", 0)
    if [t["name"] for t in result] != ["Python OOP", "Declarative programming", "Assembly language"]:
        raise ValueError("Programming topic order must match the homework skill IDs")
    return _extend(result, PARALLELS, "programming")


def _extend(result, parallels, seed):
    # Generate the published four first. Their order, options and feedback keys
    # are persisted in profiles and shared links. A parallel tests the same
    # operation with new inputs and a different correct answer position.
    seen = {item["prompt"] for t in result for skill in t["skills"] for item in skill["items"]}
    for n, (topic, rounds) in enumerate(zip(result, parallels, strict=True)):
        if len(rounds) != 4:
            raise ValueError("Each operation needs four parallel examples")
        for batch, (variants, alternatives) in enumerate(rounds, 1):
            for s, (skill, rows, hints) in enumerate(zip(topic["skills"], variants, alternatives, strict=True)):
                rng = Random(f"{seed}-parallel:{n}:{s}:{batch}")
                # Each operation uses all three positions. Keep the final
                # distribution balanced, with no adjacent copies of a key.
                offset = (1 if (n+s)%2 else -1) * batch
                for i, (original, (entry, _), hint) in enumerate(zip(skill["items"][:4], rows, hints, strict=True)):
                    item = _choice(entry, (original["key"] + offset) % 3, rng, seen)
                    if not hint.strip() or hint.strip() == item["hint"].strip():
                        raise ValueError(f"Invalid challenge hint for {skill['name']} / {i}")
                    skill["items"].append(dict(item, parallelOf=i, challengeHint=hint))
    return result


def _attach_checks(topics, records, first, seed, seen):
    # Match by the actual distractor text, never its position after the
    # lesson is shuffled. A check is optional and has no practice ID.
    feedback = records.copy()
    for n, topic in enumerate(topics, first):
        for s, skill in enumerate(topic["skills"]):
            keys = [0, 1, 0, 1]
            Random(f"{seed}:{n}:{s}").shuffle(keys)
            for batch in range(1, len(skill["items"]) // 4):
                extra = [0, 1, 0, 1]
                Random(f"{seed}:parallel:{n}:{s}:{batch}").shuffle(extra)
                keys.extend(extra)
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
    advice = LAN | LINKS | WEB
    for start, rounds in NETWORK_ROUNDS.items():
        slot = start // 4 - 6
        _extend([network[slot]], (rounds,), f"communication-{start}")
        advice.update(_extra_feedback((rounds,), slot + 1))
    topics = network + theory + code
    seen = {q["prompt"] for t in topics for s in t["skills"] for q in s["items"]}
    if len(seen) != sum(len(s["items"]) for t in topics for s in t["skills"]):
        raise ValueError("Duplicate choice question")
    _attach_checks(network, advice, 1, "check", seen)
    _attach_checks(theory, THEORY, 13, "theory-check", seen)
    _attach_checks(code, PROGRAMMING, 0, "code-check", seen)
    return topics
