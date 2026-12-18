"""Two Chapter 2 topics can need different parts of the same fresh question."""
from datetime import date, timedelta
import json
import unittest
from unittest.mock import patch

import learning_links
import part_evidence
import part_marks
import skill_progress
import student_path


LAN, CLIENT = "局域网与广域网", "网络架构与客户端"
FIRST, SHARED = "9618_w21_11_q8", "9618_s23_12_q1"
FREE, LATER = "9618_s25_12_q6", "9618_w24_13_q9"
BASE, SECOND = "9618_s21_11_q4", "9618_s23_13_q2"
TODAY = date(2026, 12, 2)

# Release subpart maxima, with no prompts or marks from a learner.
CAPS = {
    FIRST: {"(a)": 3, "(b)": 2, "(c)": 4},
    SHARED: {"(a)": 2, "(b)": 2, "(c)": 2, "(d)": 3, "(e)": 2},
    FREE: {"(a)": 2, "(b)": 4, "(c)": 6, "(d)": 4, "(e)": 3},
    LATER: {"(a)": 2, "(b)": 4, "(c)": 4, "(d)(i)": 2, "(d)(ii)": 2},
    BASE: {"(a)": 2, "(b)": 4, "(c)(i)": 2, "(c)(ii)": 3, "(d)": 3},
    SECOND: {"(a)": 2, "(b)(i)": 2, "(b)(ii)": 2, "(c)": 2, "(d)": 4, "(e)": 3},
}


class ReservedTargets(unittest.TestCase):
    def setUp(self):
        self.bank = {q: dict(chapter=2, max_marks=sum(c.values()), fingerprint="fixture")
                     for q, c in CAPS.items()}
        self.enterContext(patch.object(part_marks, "limits", lambda q, *_: CAPS[q]))
        self.links = {t: learning_links.LINKS[t] for t in (LAN, CLIENT)}
        self.enterContext(patch.object(learning_links, "LINKS", self.links))
        self.attempts = {}
        self.grade(FIRST, 1)
        self.grade(BASE, 0)

    def grade(self, q, days_ago, *, fail=False):
        day = TODAY - timedelta(days=days_ago)
        scores = dict(CAPS[q])
        if fail:
            scores["(a)"] = 0
        self.attempts[q] = dict(first_at=day, first_id=q, created_at=day, latest_id=q,
                                graded_id=q, days=[(day, day, q, sum(scores.values()),
                                                     "teacher", json.dumps(scores))])

    def evaluate(self, day=TODAY, archive=()):
        self.marks = part_evidence.Evidence(self.bank, self.attempts, [], [])
        self.rows = skill_progress.evaluate(day, self.bank, self.attempts, self.marks, archive)
        return {r["topic"]: r for r in self.rows}

    def test_disjoint_parts_still_share_one_fresh_submission(self):
        rows = self.evaluate()
        self.assertEqual(skill_progress.reserved(self.rows), {SECOND, SHARED})
        self.assertEqual(rows[CLIENT]["options"], [SECOND, SHARED])
        self.assertIsNone(rows[CLIENT]["target"])
        self.assertEqual(rows[LAN]["options"], [FREE, LATER, SHARED])
        self.assertEqual(rows[LAN]["target"], dict(question_id=FREE,
                          focus=learning_links.FOCUS[LAN, FREE]))
        q = student_path._Queue(self.bank, self.attempts, TODAY, self.marks)
        q.verify(self.rows)
        self.assertEqual([item["question_id"] for item in q.items], [FREE])
        summary = skill_progress.summary(self.rows)
        self.assertEqual((summary["building"], summary["ready"], summary["exhausted"]), (2, 1, 0))
        # The second topic may appear before or after the due one in the catalogue.
        with patch.object(learning_links, "LINKS", dict(reversed(list(self.links.items())))):
            self.assertEqual(self.evaluate(), rows)

    def test_shared_family_alias_is_deferred_too(self):
        self.links[LAN] = (FIRST, FREE, LATER)
        with patch.dict(learning_links.FAMILY, {FREE: SECOND}):
            row = self.evaluate()[LAN]
            self.assertEqual(row["options"], [LATER, FREE])
            self.assertEqual(row["target"]["question_id"], LATER)

    def test_no_free_alternative_keeps_due_check_and_does_not_reuse_archive(self):
        row = self.evaluate(archive=[FREE, LATER])[LAN]
        self.assertTrue(row["due"])
        self.assertEqual(row["options"], [SHARED])
        self.assertEqual(row["target"]["question_id"], SHARED)
        self.assertEqual(skill_progress.summary(self.rows)["ready"], 1)
        exhausted = self.evaluate(archive=[FREE, LATER, SHARED])[LAN]
        self.assertEqual(exhausted["options"], [])
        self.assertIsNone(exhausted["target"])
        self.assertEqual(skill_progress.summary(self.rows)["exhausted"], 1)

    def test_unchanged_priority_once_both_topics_are_due(self):
        row = self.evaluate(day=TODAY + timedelta(days=1))[LAN]
        self.assertFalse(skill_progress.reserved(self.rows))
        self.assertEqual(row["options"], [SHARED, FREE, LATER])
        self.assertEqual(row["target"]["question_id"], SHARED)
        self.assertEqual(skill_progress.summary(self.rows)["ready"], 2)

    def test_retention_check_protects_one_future_family_for_seven_days(self):
        self.grade(BASE, 1)
        self.grade(SECOND, 0)
        rows = self.evaluate(day=TODAY + timedelta(days=6))
        self.assertEqual(rows[CLIENT]["stage"], "verified")
        self.assertEqual(skill_progress.reserved(self.rows), {SHARED})
        self.assertEqual(rows[LAN]["target"]["question_id"], FREE)
        rows = self.evaluate(day=TODAY + timedelta(days=7))
        self.assertEqual(rows[CLIENT]["target"]["question_id"], SHARED)
        self.assertEqual(rows[LAN]["target"]["question_id"], SHARED)

    def test_retry_and_pending_do_not_get_replaced_with_a_fresh_check(self):
        self.grade(FIRST, 1, fail=True)
        retry = self.evaluate()[LAN]
        self.assertEqual((retry["stage"], retry["target"]["question_id"]), ("retry", FIRST))
        self.attempts[FIRST].update(graded_id=None, days=[])
        pending = self.evaluate()[LAN]
        self.assertEqual((pending["stage"], pending["target"]), ("pending", None))
