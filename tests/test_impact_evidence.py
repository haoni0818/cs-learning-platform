"""Synthetic, in-memory comparisons using the actual checkpoint and subpart rules."""
from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import patch

import impact_evidence
import learning_links
import part_evidence
import part_marks
import peer_checkpoint
from study_growth import LOCAL


TOPIC = "Arrays"
OLD, SIBLING, SECOND, MIXED, NEW, OTHER = (f"9618_s24_11_q{n}" for n in range(1, 7))
MIDNIGHT = datetime(2026, 12, 10, 16, tzinfo=timezone.utc)  # 11 December in Shanghai
START = dict(topic=TOPIC, question_id=NEW, started_at=MIDNIGHT + timedelta(hours=11))
TARGET = START["started_at"] + timedelta(hours=1)
BEFORE = MIDNIGHT - timedelta(days=3)
LATEST = MIDNIGHT - timedelta(seconds=1)


def answer(q=OLD, at=BEFORE, score=7, parts=None, private=False):
    return q, at, score, parts, private


class ProgressEvidence(unittest.TestCase):
    def setUp(self):
        ids = (OLD, SIBLING, SECOND, MIXED, NEW)
        self.bank = {q: dict(max_marks=10, fingerprint="synthetic") for q in (*ids, OTHER)}
        scope = {(TOPIC, q): "整题 · synthetic" for q in ids}
        scope[TOPIC, MIXED] = "(a)、(b) · synthetic"
        self.enterContext(patch.multiple(learning_links, LINKS={TOPIC: ids},
                                         FAMILY={SIBLING: OLD}, FOCUS=scope))
        self.enterContext(patch.multiple(part_marks, FOCUS=scope,
                                         limits=lambda *args: {"(a)": 5, "(b)": 5}))

    def check(self, *history, archived=(), target_score=8, target_private=False):
        attempts, private, rows = {}, set(), []
        records = [*history, answer(NEW, TARGET, target_score, private=target_private)]
        for key, (q, at, score, raw, personal) in enumerate(sorted(records, key=lambda a: a[1]), 1):
            rows.append(dict(id=key, question_id=q, created_at=at, practice_only=personal))
            if personal:
                private.add(key)
            current = attempts.setdefault(q, dict(first_at=at, first_id=key, days=[]))
            current.update(latest_id=key, created_at=at)
            if score is not None:
                current["days"].append((at.astimezone(LOCAL).date(), at, key, score, "teacher", raw))
        marks = part_evidence.Evidence(self.bank, attempts, (), ())
        first = peer_checkpoint._first(attempts)
        context = self.bank, attempts, marks, set(archived), first
        row = peer_checkpoint.outcome(START, TARGET, *context)
        return impact_evidence.improved(START, MIDNIGHT.astimezone(LOCAL).date(), row["evidence"],
                                        *context, private, submissions=rows[::-1])

    def test_ordered_change_not_just_a_pass(self):
        self.assertTrue(self.check(answer()))
        self.assertTrue(self.check(answer(score=0)))
        self.assertFalse(self.check())
        self.assertFalse(self.check(answer(score=8)))
        self.assertFalse(self.check(answer(), target_score=7))
        self.assertFalse(self.check(answer(), target_score=None))
        self.assertFalse(self.check(answer(), archived=[OLD]))
        self.assertFalse(self.check(answer(), archived=[NEW]))

    def test_window_exactly_28_prior_shanghai_days(self):
        cutoff = MIDNIGHT - timedelta(days=28)
        self.assertTrue(self.check(answer(at=cutoff)))
        self.assertFalse(self.check(answer(at=cutoff - timedelta(microseconds=1))))
        self.assertTrue(self.check(answer(at=LATEST)))
        for at in (MIDNIGHT, START["started_at"], TARGET):
            with self.subTest(at=at):
                self.assertFalse(self.check(answer(), answer(SECOND, at)))
        self.assertTrue(self.check(answer(), answer(SECOND, TARGET + timedelta(seconds=1))))

    def test_newest_eligible_school_submission_must_itself_be_a_fresh_loss(self):
        self.assertFalse(self.check(answer(), answer(SECOND, LATEST, 8)))
        self.assertFalse(self.check(answer(), answer(SECOND, LATEST, None)))
        self.assertFalse(self.check(answer(), answer(SECOND, BEFORE)))
        self.assertFalse(self.check(answer(), answer(OLD, LATEST)))
        self.assertFalse(self.check(answer(), answer(SIBLING, LATEST)))
        self.assertTrue(self.check(answer(score=9), answer(SECOND, LATEST)))
        self.assertTrue(self.check(answer(), answer(OTHER, LATEST, 10)))

    def test_ungraded_intermediate_submission_can_be_missing_from_score_timeline(self):
        # The latest OLD here is after the checkpoint, the earlier retake
        # before it is ungraded. Both facts are needed to rule out progress.
        self.assertFalse(self.check(answer(), answer(SECOND, BEFORE + timedelta(hours=1)),
                                    answer(OLD, LATEST, None), answer(OLD, TARGET + timedelta(hours=2))))

    def test_private_attempts_are_not_compared(self):
        self.assertFalse(self.check(answer(private=True)))
        self.assertFalse(self.check(answer(), target_private=True))
        self.assertTrue(self.check(answer(), answer(SECOND, LATEST, 10, private=True)))
        self.assertFalse(self.check(answer(private=True), answer(SIBLING, LATEST)))

    def test_mixed_sheet_requires_complete_scope_and_each_part_at_threshold(self):
        self.assertTrue(self.check(answer(MIXED, LATEST, 8, '{"(a)":5,"(b)":3}')))
        self.assertFalse(self.check(answer(MIXED, LATEST, 8, '{"(a)":4,"(b)":4}')))
        for raw in (None, '{"(a)":3}', '{"(a)":3,"(b)":3}'):
            with self.subTest(raw=raw):
                self.assertFalse(self.check(answer(), answer(MIXED, LATEST, 7, raw)))
