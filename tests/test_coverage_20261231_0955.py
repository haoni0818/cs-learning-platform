"""Pure test reinforcement 2026-12-31 09:55 (tests only, no product change).

student_memory_exchange.validate/read_batch boundary behaviour beyond the
existing projection tests (withdrawal envelope, UUIDv4/revision/marks/date
edges, batch size and line-size limits, malformed lines), plus cross-module
invariants for the links_* practice maps that learning_links merges at
import time. All inputs are synthetic; both areas import with the standard
library only, so these run locally and in CI alike.
"""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid1, uuid4

import links_programming
import links_software
import links_systems
import student_memory_exchange as exchange

SHANGHAI = timezone(timedelta(hours=8))


def marks_event(**overrides):
    event = dict(
        version=exchange.VERSION, record_id=str(uuid4()), learner_id=str(uuid4()),
        revision=1, operation="upsert", kind="reviewed_marks",
        review="teacher_confirmed", observed_on="2026-12-30", quality="complete",
        assistance="unknown", question_id="9618_s22_13_q1", question_part="(a)",
        awarded_marks=1, max_marks=3,
    )
    return {**event, **overrides}


def topic_event(**overrides):
    event = marks_event(kind="topic_judgement", topic_ref="9618/4.1",
                        judgement="developing")
    for field in ("question_id", "question_part", "awarded_marks", "max_marks"):
        del event[field]
    return {**event, **overrides}


class ValidateEnvelope(unittest.TestCase):
    def test_withdrawal_is_envelope_only(self):
        event = {k: marks_event()[k] for k in exchange.BASE}
        event["operation"] = "withdraw"
        exchange.validate(event)  # must not raise
        with self.assertRaisesRegex(exchange.EvidenceError, "only envelope"):
            exchange.validate({**event, "kind": "reviewed_marks"})

    def test_unknown_operation_and_kind_are_rejected(self):
        with self.assertRaisesRegex(exchange.EvidenceError, "Unsupported operation"):
            exchange.validate(marks_event(operation="delete"))
        with self.assertRaisesRegex(exchange.EvidenceError, "Unsupported evidence kind"):
            exchange.validate(marks_event(kind="note"))
        with self.assertRaisesRegex(exchange.EvidenceError, "Invalid event envelope"):
            exchange.validate(["not", "a", "dict"])
        with self.assertRaisesRegex(exchange.EvidenceError, "Invalid event envelope"):
            exchange.validate({k: v for k, v in marks_event().items()
                               if k != "learner_id"})

    def test_extra_or_missing_payload_fields_are_rejected(self):
        with self.assertRaisesRegex(exchange.EvidenceError, "marks fields"):
            exchange.validate(marks_event(feedback="synthetic"))
        event = marks_event()
        del event["max_marks"]
        with self.assertRaisesRegex(exchange.EvidenceError, "marks fields"):
            exchange.validate(event)
        with self.assertRaisesRegex(exchange.EvidenceError, "topic fields"):
            exchange.validate(topic_event(awarded_marks=1))

    def test_ids_must_be_canonical_uuid4(self):
        for bad in (str(uuid1()), str(uuid4()).upper(), str(uuid4()).replace("-", ""),
                    42, None):
            with self.subTest(bad=bad), self.assertRaisesRegex(
                    exchange.EvidenceError, "UUIDv4"):
                exchange.validate(marks_event(record_id=bad))

    def test_revision_bounds_and_type(self):
        exchange.validate(marks_event(revision=2**31 - 1))
        for bad in (2**31, True, 1.0, "1", None):
            with self.subTest(bad=bad), self.assertRaisesRegex(
                    exchange.EvidenceError, "Invalid revision"):
                exchange.validate(marks_event(revision=bad))


class ValidateMarksAndTopic(unittest.TestCase):
    def test_marks_bounds(self):
        exchange.validate(marks_event(awarded_marks=0, max_marks=1))
        exchange.validate(marks_event(awarded_marks=200, max_marks=200))
        for awarded, maximum in ((201, 201), (4, 3), (-1, 3), (0, 0),
                                 (True, 3), (1.5, 3), (1, "3")):
            with self.subTest(awarded=awarded, maximum=maximum), \
                    self.assertRaisesRegex(exchange.EvidenceError, "Invalid marks"):
                exchange.validate(marks_event(awarded_marks=awarded,
                                              max_marks=maximum))

    def test_question_part_shape(self):
        for good in ("", "(a)", "(a)(i)", "(z)(iiiii)"):
            exchange.validate(marks_event(question_part=good))
        for bad in ("a", "(A)", "(ab)", "(a)(iiiiii)", "(a) ", " (a)", "(1)"):
            with self.subTest(bad=bad), self.assertRaisesRegex(
                    exchange.EvidenceError, "Invalid question part"):
                exchange.validate(marks_event(question_part=bad))

    def test_topic_ref_shape(self):
        for good in ("9618/1", "9618/20", "9618/4.1", "9618/4.10", "9618/4.1.2"):
            exchange.validate(topic_event(topic_ref=good))
        for bad in ("9618/0", "9618/21", "9618/04", "9618/4.0", "9618/4.1.2.3",
                    "9618/", "4.1", "9618/4.", 4.1):
            with self.subTest(bad=bad), self.assertRaisesRegex(
                    exchange.EvidenceError, "Invalid 9618 syllabus topic"):
                exchange.validate(topic_event(topic_ref=bad))

    def test_secure_judgement_needs_independent_non_insufficient_evidence(self):
        exchange.validate(topic_event(
            judgement="secure", assistance="independently_checked",
            quality="partial"))
        for patch in ({"assistance": "assisted"}, {"assistance": "unknown"},
                      {"quality": "insufficient"}):
            with self.subTest(patch=patch), self.assertRaisesRegex(
                    exchange.EvidenceError, "Secure judgement"):
                exchange.validate(topic_event(
                    **{"judgement": "secure",
                       "assistance": "independently_checked", **patch}))

    def test_observation_date_bounds(self):
        exchange.validate(marks_event(observed_on="2000-01-01"))
        today = datetime.now(SHANGHAI).date()
        # One day of timezone grace, no more.
        exchange.validate(marks_event(
            observed_on=(today + timedelta(days=1)).isoformat()))
        for bad in ("1999-12-31", (today + timedelta(days=2)).isoformat(),
                    "2026-12-3", "2026/12/30", "2026-12-30T00:00:00", 20261230,
                    None):
            with self.subTest(bad=bad), self.assertRaisesRegex(
                    exchange.EvidenceError, "observation date|in the future"):
                exchange.validate(marks_event(observed_on=bad))

    def test_projection_requires_literal_true_and_known_labels(self):
        base = dict(record_id=str(uuid4()), learner_id=str(uuid4()), revision=1,
                    observed_on="2026-12-30", topic_ref="9618/4.1",
                    status="Developing", evidence_quality="Partial",
                    teacher_confirmed=True)
        exchange.project_tracker(**base)
        for patch in ({"teacher_confirmed": 1}, {"teacher_confirmed": "yes"},
                      {"status": "developing"}, {"evidence_quality": "partial"}):
            with self.subTest(patch=patch), self.assertRaises(
                    exchange.EvidenceError):
                exchange.project_tracker(**{**base, **patch})
        with self.assertRaisesRegex(exchange.EvidenceError, "examiner object"):
            exchange.project_examiner(
                ["not-a-dict"], record_id=str(uuid4()), learner_id=str(uuid4()),
                revision=1, observed_on="2026-12-30", quality="complete",
                teacher_awarded_marks=1, teacher_confirmed=True)


class ReadBatch(unittest.TestCase):
    def _batch(self, payload: bytes):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.jsonl"
            path.write_bytes(payload)
            return exchange.read_batch(path)

    def test_empty_and_blank_lines_are_rejected(self):
        with self.assertRaisesRegex(exchange.EvidenceError, "Empty batch"):
            self._batch(b"")
        with self.assertRaisesRegex(exchange.EvidenceError, "Line 1"):
            self._batch(b"\n")
        line = json.dumps(marks_event()).encode()
        with self.assertRaisesRegex(exchange.EvidenceError, "Line 2"):
            self._batch(line + b"\n\n")

    def test_no_trailing_newline_and_crlf_are_accepted(self):
        event = marks_event()
        line = json.dumps(event).encode()
        self.assertEqual(self._batch(line), [event])
        self.assertEqual(self._batch(line + b"\r\n"), [event])

    def test_non_object_and_non_utf8_lines_name_the_line(self):
        for payload in (b"[1, 2]\n", b"42\n", b'"text"\n', b"\xff\xfe\n"):
            with self.subTest(payload=payload), self.assertRaisesRegex(
                    exchange.EvidenceError, "Line 1"):
                self._batch(payload)

    def test_line_size_limit_is_inclusive(self):
        line = json.dumps(marks_event())
        padded = line + " " * (exchange.MAX_LINE_BYTES - len(line) - 1) + "\n"
        self.assertEqual(len(padded.encode()), exchange.MAX_LINE_BYTES)
        self.assertEqual(len(self._batch(padded.encode())), 1)
        overlong = line + " " * (exchange.MAX_LINE_BYTES - len(line)) + "\n"
        with self.assertRaisesRegex(exchange.EvidenceError,
                                    "Line 1 exceeds size limit"):
            self._batch(overlong.encode())

    def test_batch_record_limit(self):
        def withdraw():
            event = {k: marks_event()[k] for k in exchange.BASE}
            event["operation"] = "withdraw"
            return json.dumps(event)
        ok = "\n".join(withdraw() for _ in range(exchange.MAX_BATCH)) + "\n"
        self.assertEqual(len(self._batch(ok.encode())), exchange.MAX_BATCH)
        with self.assertRaisesRegex(exchange.EvidenceError, "record limit"):
            self._batch((ok + withdraw() + "\n").encode())


class LinksCrossModule(unittest.TestCase):
    MODULES = (links_systems, links_software, links_programming)

    def test_topic_names_and_chapters_do_not_overlap(self):
        # learning_links._extend raises on overlap at import; pin the
        # partition so a clash is caught here with the offending name.
        seen_topics, seen_chapters = {}, {}
        for module in self.MODULES:
            self.assertEqual(set(module.TARGETS), set(module.CHAPTERS))
            for topic, chapter in module.CHAPTERS.items():
                self.assertNotIn(topic, seen_topics)
                seen_topics[topic] = module.__name__
                seen_chapters.setdefault(chapter, set()).add(module.__name__)
        for chapter, owners in seen_chapters.items():
            self.assertEqual(len(owners), 1, f"chapter {chapter}: {owners}")

    def test_paper_digit_matches_chapter_band(self):
        # Chapters 2-8 are Paper 1 material, 11-12 Paper 2; a mistyped
        # variant digit would recommend a question from the wrong paper.
        for module in self.MODULES:
            for topic, entries in module.TARGETS.items():
                expected = "1" if module.CHAPTERS[topic] <= 8 else "2"
                for qid, _focus in entries:
                    with self.subTest(topic=topic, qid=qid):
                        self.assertEqual(qid.split("_")[2][0], expected)

    def test_no_duplicate_target_or_focus_within_a_topic(self):
        for module in self.MODULES:
            for topic, entries in module.TARGETS.items():
                with self.subTest(module=module.__name__, topic=topic):
                    self.assertTrue(entries)
                    self.assertEqual(len(entries), len(set(entries)))
                    self.assertEqual(
                        len(entries), len({focus for _qid, focus in entries}))
                    for _qid, focus in entries:
                        self.assertEqual(focus.count(" · "), 1)
                        self.assertTrue(all(part.strip()
                                            for part in focus.split(" · ")))

    def test_family_heads_are_targets_and_members_are_unique(self):
        for module in self.MODULES:
            selected = {qid for entries in module.TARGETS.values()
                        for qid, _focus in entries}
            members = [qid for group in module.FAMILIES for qid in group]
            with self.subTest(module=module.__name__):
                self.assertEqual(len(members), len(set(members)))
                for group in module.FAMILIES:
                    self.assertGreaterEqual(len(group), 2)
                    # Only the representative is recommended, so it must be
                    # reachable as a target in this module.
                    self.assertIn(group[0], selected)


if __name__ == "__main__":
    unittest.main()
