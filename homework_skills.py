"""Reviewed follow-ups from feedback practice to a Daily three generator slot.

A saved feedback key selects one skill. An unrecognised key or a skill without
a suitable second question leaves the ordinary daily selection unchanged.
"""

import daily_items
import feedback_items
import network_items


# Chapter 1 uses a short calculation on fresh data. Map the operation, even
# when the source puts a number conversion inside a character-set question.
# The daily planner also excludes the original stem before pinning a seed.
_NUMBERS, _SIGNED, _TEXT, _IMAGES, _SOUND, _RLE = daily_items.TOPICS
_INFORMATION = {
    # Binary and metric units, unsigned place values, hexadecimal and BCD
    "prefix": (_NUMBERS, 0),
    "v1-s24_13_q1-a": (_NUMBERS, 0),
    "binary": (_NUMBERS, 1),
    "unsigned": (_NUMBERS, 1),
    "v1-s25_12_q2-a": (_NUMBERS, 1),
    "v1-s25_11_q3-b-ii": (_NUMBERS, 1),
    "tohex": (_NUMBERS, 2),
    "readhex": (_NUMBERS, 2),
    "v1-w22_13_q9-a-i": (_NUMBERS, 2),
    "v1-w25_12_q7-c-ii": (_NUMBERS, 2),
    "v1-s26_11_q1-a-i": (_NUMBERS, 2),
    "bcd": (_NUMBERS, 3),
    "v1-w23_12_q3-b-ii": (_NUMBERS, 3),
    # The four signed slots have different tasks and error diagnoses.
    "v1-s23_12_q4-b": (_SIGNED, 0),
    "v1-s22_11_q1-b": (_SIGNED, 1),
    "signed": (_SIGNED, 2),
    "range": (_SIGNED, 2),
    "v1-s26_13_q6-c": (_SIGNED, 2),
    "v1-w25_11_q1-a-iii": (_SIGNED, 2),
    "overflow-cause": (_SIGNED, 3),
    "v1-s21_12_q6-c-ii": (_TEXT, 1),  # consecutive code offsets
    # Colour limits, image sizes and recovering depth from a file size
    "depth": (_IMAGES, 0),
    "v1-w24_13_q6-b-i": (_IMAGES, 0),
    "frames": (_IMAGES, 2),
    "reduce": (_IMAGES, 2),
    "v1-w23_13_q2-b": (_IMAGES, 2),
    "v1-s24_13_q2-a": (_IMAGES, 2),
    "colour-bits": (_IMAGES, 3),
    # Keep sample rate (samples/time) distinct from resolution (bits/sample).
    "precision": (_SOUND, 0),
    "v1-s25_13_q1-b": (_SOUND, 0),
    "v1-s26_13_q3-a": (_SOUND, 0),
    "frequency": (_SOUND, 1),
    "rate": (_SOUND, 1),
    "v1-s26_12_q4-a": (_SOUND, 1),
    "audio-size": (_SOUND, 2),
    "v1-w22_13_q1-b": (_SOUND, 2),
    "encode": (_RLE, 0),
    "short-runs": (_RLE, 0),
    "v1-s26_12_q1-d-ii": (_RLE, 0),
    "v1-w22_12_q8-c-i": (_RLE, 0),
    "v1-s22_12_q1-d": (_RLE, 1),
}

# Chapter 2 uses a new scenario. None in the third position admits either
# case for that pair. For most skills the two cases test different things.
# Unit 7 already has a different daily generator for subnet calculations.
_COMMUNICATION = {
    "net1-1-w21_11_q8-a": (1, 0, None),
    "net1-1-s23_12_q1-a": (1, 1, None),
    "net1-2-s21_11_q4-a": (2, 1, None),
    "net1-2-s23_13_q2-c": (2, 2, 0),  # thin client
    "net1-3-s24_11_q8-a": (3, 0, 0),  # shared bus
    "net1-3-w21_12_q3-b-i": (3, 1, 0),  # central switch
    "net1-4-s22_12_q9-a": (4, 2, None),
    "net1-4-w22_12_q10-b-i": (4, 0, 0),
    "net1-5-w25_13_q4-a": (5, 1, 0),  # benefit of mobility
    "net1-5-w22_13_q7-b": (5, 2, 1),  # satellite delay
    "net1-6-w22_11_q8-full-question": (6, 0, None),
    "net1-6-s24_13_q5-c-i": (6, 2, None),
    "net1-8-s22_13_q8-b": (8, 0, None),
    "net1-8-w25_12_q8-a-i": (8, 1, 0),  # elasticity
    "net1-9-s21_11_q4-d": (9, 0, None),
    "net1-9-w25_11_q7-c": (9, 1, 0),  # host name in a URL
    "mobile": (1, 2, 0),
    "busybus": (3, 0, 0),
    "star": (3, 1, 0),
    "connectors": (4, 0, 0),
    "wnic": (4, 1, 1),  # client adapter, not the access point
    "link": (5, 0, 0),
    "collisions": (6, 2, 1),
    "control": (8, 0, 0),
    "shared": (8, 0, 1),
    # These checks use a network_items case directly. Select its counterpart
    # only where changing the scenario still exercises the same distinction.
    "lan": (1, 0, 1),
    "wan": (1, 0, 0),
    "peers": (2, 1, 0),
    "thick": (2, 2, 0),
    "router": (4, 2, 0),
    "copper": (5, 0, 1),
    "recovery": (6, 2, 1),
    "private": (8, 0, 1),
}


def target(check_key: str) -> tuple[str, int | tuple[int, int, int | None]] | None:
    """Return a generator target only for an existing, reviewed feedback key."""
    try:
        entry = feedback_items._get(check_key)
    except ValueError:
        return None
    identity = entry.drill.key if entry.drill else entry.skill
    if entry.chapter == 1:
        return _INFORMATION.get(identity)
    slot = _COMMUNICATION.get(identity)
    if entry.chapter == 2 and slot:
        return network_items.TOPICS[slot[0] - 1], slot
    return None
