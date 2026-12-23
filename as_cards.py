"""All authored review cards. A published ID must always denote the same prompt."""
from collections import defaultdict

from starter_cards import CARDS as FIRST
from cards_systems import CARDS as SYSTEMS
from cards_software import CARDS as SOFTWARE
from cards_programming import CARDS as PROGRAMMING
from cards_paper3 import CARDS as PAPER3


CARDS = FIRST + SYSTEMS + SOFTWARE + PROGRAMMING + PAPER3
BY_ID = {card["id"]:card for card in CARDS}
_grouped = defaultdict(list)
for card in CARDS:
    _grouped[card["topic"]].append(card["id"])
TOPICS = {topic:tuple(ids) for topic,ids in _grouped.items()}

if len(BY_ID)!=len(CARDS) or len(CARDS)!=768 or len(TOPICS)!=164:
    raise RuntimeError("Incomplete card catalogue or duplicate card IDs")
