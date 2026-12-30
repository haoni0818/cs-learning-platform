"""The class release checks question sources, never student or teacher records.

A fingerprint detects changed material. It does not determine whether an item
is good. Record the printed references after comparing the actual layouts.
"""
from hashlib import sha256
import json
from pathlib import Path
import re

from scripts import build_vercel, p3_round_pack, paper_card_pack
import exam_points

ROOT = Path(__file__).resolve().parents[1]
REVIEWS = ROOT / 'scripts/exam_reviews.json'
# Include the shared renderer because it supplies the final printed prompts.
# Check the generated public banks by value so reordering object keys is harmless.
SOURCES = {
    'printed questions': ('exam-layout', 'p3-practice'),
    'warm-ups': ('week-one', 'warmup', 'transfer'),
    'studio': ('studio-bits', 'studio-media', 'studio-remix'),
    'corrections': ('repair-bits', 'repair-media', 'beat-cases', 'exam-cases'),
    'media labs': ('lab-lessons',),
    'topic review': ('recap-g11', 'recap-g12'),
    'AS hardware and processors': ('as-hardware-bank', 'as-processor-bank'),
    'AS chapters 5–12': ('g11-theory', 'g11-algorithms', 'g11-extension'),
    'Chapter 2–20 exam points': ('exam-points',),
    'short answers': ('g12-recall-assembly', 'g12-recall-logic', 'g12-recall-oop'),
    'weekly': ('weekly-bank', 'weekly-variants', 'weekly-examples'),
    'programming': ('oop-tasks', 'p4-algorithms', 'weekly-python', 'weekly-code-bank'),
}


PAPER_PART = re.compile(r'9618/(?:[1-4][1-3]/(?:M/J|O/N)|0[1-4]/SP)/[0-9]{2} Q[1-9][0-9]*(?:\([a-z]+\))*')


def digest(value):
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
    return sha256(encoded).hexdigest()


def fingerprints():
    data = {'daily': digest(build_vercel.bank()), 'choice': digest(build_vercel.public_topics()),
            'Paper 3 pack': digest(p3_round_pack.manifest()),
            # Both the edited fields and the worked-example split affect what
            # a learner sees before flipping a verified card.
            'Paper 3 flashcard revisions': digest([
                json.loads(paper_card_pack.EXAM.read_text('utf-8')),
                (ROOT / 'deploy/vercel/paper-card-pack.js').read_text('utf-8')])}
    for group, names in SOURCES.items():
        data[group] = digest({name: (ROOT / 'deploy/vercel' / (name + '.js')).read_text('utf-8')
                              for name in names})
    data["Chapter 2–20 exam points"] = digest([data["Chapter 2–20 exam points"],
                                              json.loads(exam_points.SOURCE.read_text("utf-8"))])
    return data


def verify(actual=None, records=None):
    if actual is None:
        actual = fingerprints()
    if records is None:
        records = json.loads(REVIEWS.read_text('utf-8'))
    invalid = set(actual) ^ set(records)
    for group in actual.keys() & records.keys():
        record = records[group]
        references = record.get('layout_references')
        if (actual[group] != record.get('sha256') or not isinstance(references, list) or not references
                or not all(isinstance(ref, str) and PAPER_PART.fullmatch(ref) for ref in references)):
            invalid.add(group)
    if invalid:
        raise ValueError('Review changed question layouts against the printed papers before publishing. '
                         'See docs/EXAM_STYLE.md. Check ' + ', '.join(sorted(invalid)))


if __name__ == '__main__':
    # Inspection only. A build must never approve its own material.
    print(json.dumps(fingerprints(), indent=2))
