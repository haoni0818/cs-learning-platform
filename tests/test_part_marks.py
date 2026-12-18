"""Synthetic subpart contracts plus an optional audit of the signed 9618 release."""
import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch

import bank_grading
from learning_links import FOCUS
from part_marks import _verified, labels, limits, normalize, validated


QID = "9618_s26_21_q7"
FINGERPRINT = "a" * 64
CAPS = {"(a)(i)": 2, "(a)(ii)": 1, "(b)": 3}
CATALOG = os.getenv("SCHOOL_TEST_CATALOG")


class LimitsTest(unittest.TestCase):
    def setUp(self):
        _verified.cache_clear()
        self.addCleanup(_verified.cache_clear)
        self.enterContext(patch.dict(os.environ, SCHOOL_CATALOG="synthetic.sqlite3"))
        self.loader = self.enterContext(patch.object(bank_grading, "grading_context"))
        self.loader.return_value = dict(parts=dict(CAPS), max_marks=6)

    def test_only_verified_limits_are_cached_and_copied(self):
        self.loader.side_effect = [ValueError("missing release"), self.loader.return_value]
        self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        caps = limits(QID, FINGERPRINT, 6)
        self.assertEqual(caps, CAPS)
        caps.clear()
        self.assertEqual(limits(QID, FINGERPRINT, 6), CAPS)
        self.assertEqual(self.loader.call_count, 2)
        self.loader.assert_called_with(
            dict(question_id=QID, fingerprint=FINGERPRINT, max_marks=6), with_images=False)

    def test_publication_and_source_isolation(self):
        self.assertEqual(limits(QID, FINGERPRINT, 6), CAPS)
        self.loader.side_effect = ValueError("different release")
        with patch.dict(os.environ, SCHOOL_CATALOG="second.sqlite3"):
            self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        with patch.object(bank_grading, "MANIFEST_SHA256", "0" * 64):
            self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        for changed in (("9618_s26_21_q8", FINGERPRINT, 6), (QID, "b" * 64, 6),
                        (QID, FINGERPRINT, 7)):
            self.assertEqual(limits(*changed), {})
        self.assertEqual(limits(QID, FINGERPRINT, 6), CAPS)
        self.assertEqual(self.loader.call_count, 6)

    def test_reject_missing_source_and_malformed_requests_before_cache(self):
        self.assertEqual(limits(QID, FINGERPRINT, 6), CAPS)
        with patch.dict(os.environ, SCHOOL_CATALOG=""):
            self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        for args in (("bad", FINGERPRINT, 6), (QID, [], 6), (QID, "", 6),
                     (QID, FINGERPRINT, 6.0), (QID, FINGERPRINT, True), (QID, FINGERPRINT, 0)):
            self.assertEqual(limits(*args), {})
        self.loader.assert_called_once()

    def test_reject_empty_overlapping_incomplete_or_invalid_allocations(self):
        for parts in (None, [], {}, {"(a)": 1}, {"(a)": 0, "(b)": 6},
                      {"(a)": True, "(b)": 5}, {"(a)": 6.0}, {"(a)": -1, "(b)": 7},
                      {"(a)": 2, "(a)(i)": 4}, {"(a)": 3, "(c)": 3},
                      {"(a)(i)": 2, "(a)(iii)": 4}, {"(a)(iiii)": 6}, {"Q7(a)": 6}):
            with self.subTest(parts=parts):
                self.loader.return_value = dict(max_marks=6, parts=parts)
                self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        self.loader.return_value = dict(max_marks=5, parts=CAPS)
        self.assertEqual(limits(QID, FINGERPRINT, 6), {})
        self.assertEqual(_verified.cache_info().currsize, 0)


class IdentityTest(unittest.TestCase):
    def test_normalize_explicit_labels(self):
        for part in ("Q7(a)(i)", "7ai", "a(i)", "7(a)(i)", "(a)(i)", " Q7 (A) (I) ",
                     "第2组 Q7(a)(i)", "第2组7(a)(i)"):
            with self.subTest(part=part):
                self.assertEqual(normalize(part, QID), "(a)(i)")
        self.assertEqual(normalize("第2组 Q3(a)(ii)", "9618_s24_22_q3"), "(a)(ii)")
        self.assertEqual(normalize("1ai", "9618_s25_11_q1"), "(a)(i)")
        self.assertEqual(normalize("Q12(h)", "9618_s23_33_q12"), "(h)")
        self.assertEqual(normalize("(a)", QID), "(a)")
        self.assertEqual(normalize("b", QID), "(b)")

    def test_no_implicit_group_question_parent_or_free_text(self):
        for part in (None, 7, [], "", "整题", "7", "Q7", "Q7(i)", "(ii)", "div", "7aiiii",
                     "第7组 (a)", "第7组 Q2(a)", "Q17(a)", "1ai", "Q07(a)", "Q7(a)(i)-term",
                     "(a) explanation", "Q7(a)(i)(ii)", "(a)(i)–(iii)", "a\n", " " * 40 + "a"):
            with self.subTest(part=part):
                self.assertIsNone(normalize(part, QID))
        for qid in ("q7", "9618_s25_11_q7suffix", "../9618_s25_11_q7", None):
            self.assertIsNone(normalize("(a)", qid))

    def test_exact_scope_and_partial_criterion(self):
        self.assertEqual(labels("Circular queue", QID), ("(b)(i)", "(b)(ii)", "(b)(iii)", "(c)"))
        self.assertEqual(labels("Circular queue", "9618_w21_21_q3"),
                         ("(a)(i)", "(a)(ii)", "(a)(iii)", "(b)(i)", "(b)(ii)", "(c)"))
        self.assertEqual(labels("Linked list", "9618_s26_23_q6"),
                         ("(b)", "(c)(i)", "(c)(ii)", "(d)"))
        # Only one of the three marks for 5(c) concerns identifier names.
        self.assertEqual(labels("Meaningful identifiers", "9618_w22_23_q5"), ())
        self.assertEqual(labels("unknown", QID), ())
        self.assertEqual(labels("Circular queue", "unknown"), ())

    def test_expand_ranges_without_inventing_children(self):
        cases = {"(a)–(c)": ("(a)", "(b)", "(c)"),
                 "(a)、(b)(ii)–(iv)": ("(a)", "(b)(ii)", "(b)(iii)", "(b)(iv)"),
                 "整题": (), "(a)(ii)–(i)": (), "(a)、(a)(i)": (), "(a)、(a)": (),
                 "(a)–(ii)": (), "(b)、未编号": ()}
        for scope, expected in cases.items():
            with self.subTest(scope=scope), patch.dict(FOCUS, {("test", QID): scope + " · 练习"}):
                self.assertEqual(labels("test", QID), expected)

    def test_scores_must_be_complete_integer_and_reconciled(self):
        scores = {"(b)": 2, "(a)(ii)": 0, "(a)(i)": 2}
        result = validated(scores, CAPS, 4)
        self.assertEqual(result, scores)
        self.assertIsNot(result, scores)
        zeros = dict.fromkeys(CAPS, 0)
        self.assertEqual(validated(zeros, CAPS, 0), zeros)
        for invalid, total in (({"(a)(i)": 2, "(b)": 2}, 4), (scores | {"(c)": 0}, 4),
                               ({"(a)": 2, "(b)": 2}, 4), (scores | {"(b)": -1}, 1),
                               (scores | {"(b)": 4}, 6), (scores | {"(a)(ii)": False}, 4),
                               (scores | {"(b)": 2.0}, 4), (scores, 3), (scores, 4.0),
                               (zeros, False), (None, 0), ([], 0)):
            self.assertEqual(validated(invalid, CAPS, total), {})
        self.assertEqual(validated(scores, CAPS | {"(b)": 0}, 4), {})


@unittest.skipUnless(CATALOG, "Requires the local signed 9618 release")
class SignedReleaseTest(unittest.TestCase):
    def test_all_signed_allocations_and_scopes(self):
        if str(CATALOG).startswith(("//", "\\\\")):
            raise ValueError("Use a local catalog")
        catalog = Path(CATALOG).resolve(strict=True)
        root = catalog.with_suffix(".grading")
        entries = bank_grading._manifest(root / "manifest.json", bank_grading.MANIFEST_SHA256)
        self.enterContext(patch.dict(os.environ, SCHOOL_CATALOG=str(catalog)))
        _verified.cache_clear()
        self.addCleanup(_verified.cache_clear)
        verified = {}
        for qid, proof in entries.items():
            body = json.loads(bank_grading._read(root / (qid + ".json"), proof["sha256"], 100_000))
            caps = limits(qid, proof["fingerprint"], body["max_marks"])
            self.assertEqual(caps, body["parts"], qid)
            self.assertEqual(validated(caps, caps, body["max_marks"]), caps, qid)
            for key in caps:
                self.assertEqual(normalize("Q" + qid.rsplit("_q", 1)[1] + key, qid), key)
            verified[qid] = caps
        self.assertEqual(len(verified), 970)
        self.assertEqual(sum(map(bool, verified.values())), 844)
        self.assertEqual(sum(map(len, verified.values())), 3176)
        for (topic, qid), note in FOCUS.items():
            with self.subTest(topic=topic, qid=qid):
                scope = labels(topic, qid)
                if note.startswith("整题 · ") or (topic, qid) == ("Meaningful identifiers", "9618_w22_23_q5"):
                    self.assertEqual(scope, ())
                else:
                    self.assertTrue(scope)
                    self.assertTrue(set(scope) <= verified[qid].keys())
