"""Permanent AS cards used by daily practice and existing progress reports.

Paper 3 drafts stay in cards_paper3.py. The teacher publishes a separate
selection for G12, without changing these IDs or the AS progress total.
"""
from collections import defaultdict

from starter_cards import CARDS as FIRST
from cards_systems import CARDS as SYSTEMS
from cards_software import CARDS as SOFTWARE
from cards_programming import CARDS as PROGRAMMING


CARDS = FIRST + SYSTEMS + SOFTWARE + PROGRAMMING
BY_ID = {card["id"]:card for card in CARDS}
_grouped = defaultdict(list)
for card in CARDS:
    _grouped[card["topic"]].append(card["id"])
TOPICS = {topic:tuple(ids) for topic,ids in _grouped.items()}

if len(BY_ID)!=len(CARDS) or len(CARDS)!=388 or len(TOPICS)!=97:
    raise RuntimeError("Incomplete AS card catalogue or duplicate card IDs")
