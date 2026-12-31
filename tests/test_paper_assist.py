"""Only synthetic paper materials and a mocked Responses endpoint are used."""
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

import bank_grading
from openai_responses import ProviderError
from paper_assist import AssistError, grade, preview, _part_comment
from question_bank import Catalog, publication_fingerprint
from scripts.teacher_assist import Desk


QID = "9618_w22_13_q9"
ANSWER = "(a) 2³ = 8\n(b) Four bytes"
PARTS = {"(a)": 1, "(b)": 3}
RUBRIC = "Fictional private criterion reserved for the teacher."
PNG = b"\x89PNG\r\n\x1a\nsynthetic"


class TargetedComments(unittest.TestCase):
    def test_display_benefit_is_application_specific_and_never_changes_a_mark(self):
        context = {"parts": {"(c)": 2}, "rubric": RUBRIC}
        points = [{"part": "(c)", "awarded": 1, "max": 2}]
        def comment(text):
            return _part_comment("9618_w23_12_q3", points, {"(c)": "Explain the conversion."},
                                 context, (), "", "(c) " + text)
        self.assertIn('Q3(c) 1/2', comment("Calculator display for accuracy"))
        self.assertIn('four-bit BCD group', comment("Calculator display for accuracy"))
        self.assertNotIn('four-bit', comment("Calculator display converts one digit at a time."))
        self.assertNotIn('Calculator', comment("A bank needs accuracy."))
        self.assertEqual(points[0]["awarded"], 1)


class GradingTriage(unittest.TestCase):
    def setUp(self):
        self.material = {"prompt": "Synthetic fixed-response worksheet.",
                         "rubric": "9(a) | 010011 | 1\n9(b) | -18 | 1",
                         "images": [], "parts": {"(a)": 1, "(b)": 1}, "max_marks": 2}
        self.enterContext(patch("paper_assist._materials", return_value=self.material))
        self.post = self.enterContext(patch("openai_responses.post_response", return_value={"status": "incomplete"}))

    @staticmethod
    def grade_from_preview(desk, answer):
        row, = desk.process("teacher", "preview", {"rows": [{"id": QID, "answer": answer}]})["rows"]
        result = desk.process("teacher", "grade", {"ticket": row["ticket"], "confirmed": True, "triage": True})
        return row, result

    def test_exact_cells_bypass_provider_even_when_request_budget_is_spent(self):
        desk = Desk((), max_calls=0)
        row, result = self.grade_from_preview(desk, "(a) 010 011\n(b) −18")
        self.assertIs(row["fixed"], True)
        self.assertEqual(result["mark"], 2)
        self.assertEqual(result["review"], dict.fromkeys(("(a)", "(b)"), {"status": "verified", "choices": [1]}))
        self.assertNotIn(self.material["rubric"], json.dumps(result))
        self.assertEqual(desk.calls, 0)
        self.post.assert_not_called()

    def test_unverified_suggestion_keeps_the_labeled_match_and_leaves_other_mark_undecided(self):
        desk = Desk(())
        row, result = self.grade_from_preview(desk, "(a) 010011\n(b) approximately eighteen")
        self.assertIs(row["fixed"], False)
        self.assertIsNone(result["mark"])
        self.assertEqual([p["awarded"] for p in result["points"]], [1, None])
        self.assertEqual(result["review"]["(b)"], {"status": "needs_review", "choices": [0, 1]})
        self.assertEqual(desk.calls, 1)
        self.post.assert_awaited_once()

    def test_unclear_headings_or_redactions_do_not_silently_confirm_marks(self):
        desk = Desk(("Fictional Learner",))
        for answer in ("(a) 010011\n(a) -18", "(a) 010011\nName: Fictional Learner\n(b) -18"):
            with self.subTest(answer=answer):
                row, result = self.grade_from_preview(desk, answer)
                self.assertIs(row["fixed"], False)
                self.assertEqual([p["awarded"] for p in result["points"]], [None, None])


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def decision(part, score, quote, status, reason, expected="", observed=""):
    return {"part": part, "awarded": score, "rationale": reason, "status": status,
            "correction": "" if status=="full" else "The byte count omits a row. Multiply by two rows.",
            "expected_literal": expected, "observed_literal": observed,
            "mark_points": [{"criterion": "value", "awarded": 1, "quote": quote}] if score else []}


def reply(quote="2³ = 8", mark=1, comment="Show your intermediate steps in part (b)."):
    decisions = [decision("(a)", mark, quote, "full" if mark else "incorrect", "Reviewed exponent."),
                 decision("(b)", 0, "", "incorrect", "Number of bytes does not match.")]
    return envelope(decisions, comment)


def envelope(decisions, comment):
    data = {"decisions": decisions, "study_tip": "show_work", "student_feedback": comment}
    return {"status": "completed", "usage": {"input_tokens": 87, "output_tokens": 45},
            "output": [{"type": "message", "role": "assistant", "content": [
                {"type": "output_text", "text": json.dumps(data)}]}]}


class PaperAssistTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.catalog = root / "catalog.sqlite3"
        self.enterContext(patch.dict(os.environ, SCHOOL_CATALOG=str(self.catalog), OPENAI_GRADING_MODEL=""))
        self.post = self.enterContext(patch("openai_responses.post_response", return_value=reply()))
        self.addCleanup(bank_grading._manifest.cache_clear)
        with closing(sqlite3.connect(self.catalog)) as db:
            db.executescript("""
                CREATE TABLE questions(id, topic, prompt, rubric, max_marks, task_type, paper,
                   provenance, task_types, topic_review_state, practice_ready, source_tasks);
                CREATE TABLE question_images(question_id, png);""")
            db.execute("INSERT INTO questions VALUES (?, 'Test', 'Prompt', ?, 4, 'calculate', 1, "
                       "'{}', '[]', 'test', 0, '[]')", (QID, RUBRIC))
            db.execute("INSERT INTO question_images VALUES (?,?)", (QID, PNG))
            db.commit()
        item, _ = next(Catalog(self.catalog).iter_bank_releases())
        root = self.catalog.with_suffix(".grading")
        root.mkdir()
        (root / (QID + "-1.png")).write_bytes(PNG)
        data = json.dumps({"question_id": QID, "prompt": "Prompt", "rubric": RUBRIC, "parts": PARTS,
                           "max_marks": 4, "images": [{"sha256": sha(PNG)}]}).encode()
        (root / (QID + ".json")).write_bytes(data)
        entries = {str(i): {} for i in range(969)}
        entries[QID] = {"fingerprint": publication_fingerprint(item), "sha256": sha(data)}
        manifest = json.dumps({"schema": 1, "entries": entries}).encode()
        (root / "manifest.json").write_bytes(manifest)
        self.enterContext(patch.object(bank_grading, "MANIFEST_SHA256", sha(manifest)))

    def error(self, code, *args, **kwargs):
        with self.assertRaises(AssistError) as failure:
            grade(*args, **kwargs)
        self.assertEqual(failure.exception.code, code)
        self.assertEqual(str(failure.exception), code)

    def test_preview_redacts_common_identifiers_without_rewriting_maths(self):
        names = ["Example Author"]
        for token in ("Name: A. Example", "CS-" + "A" * 8, "ＣＳ－１２３４ＡＢＣＤ", "Student ID: x123",
                      "Example Author", "我叫虚构姓名", "姓名：虚构姓名", "My name is Example",
                      "090-555-0188", "sample@example.invalid", "https://example.invalid/x"):
            with self.subTest(token=token):
                raw = token + "\n" + ANSWER
                result = preview(QID, raw, names)
                self.assertTrue(result["redacted"])
                self.assertFalse(result["blocked"])
                self.assertEqual(result["answer"].strip(), ANSWER)
                self.assertEqual(result["model"], "gpt-6.3-astra")
                self.assertEqual((result["max"], result["images"], result["parts"]), (4, 1, PARTS))
                self.error("blocked", QID, raw, names)
        self.post.assert_not_called()

    def test_unresolved_identifiers_controls_and_invalid_input_fail_closed(self):
        for raw in ("Name: Sample", "Answer\u200bwith hidden characters", "A@B plus @",
                    "\u202euntrusted", "Example  Author\n(a) 4", "candidate number is secret"):
            result = preview(QID, raw, names=["Example Author"])
            self.assertTrue(result["blocked"])
            self.assertEqual(result["answer"], "")
            self.error("blocked", QID, raw, ["Example Author"])
        for raw in ("", " ", "y" * 4001, {"answer": "x"}):
            self.error("invalid", QID, raw)
        self.post.assert_not_called()

    def test_unapproved_question_and_catalogue_mismatch(self):
        for key in ("9618_s22_11_q2", "../", None, []):
            self.error("invalid", key, ANSWER)
        with closing(sqlite3.connect(self.catalog)) as db:
            db.execute("UPDATE questions SET prompt='Unexpected replacement'")
            db.commit()
        self.error("materials", QID, ANSWER)
        self.post.assert_not_called()

    def test_only_screened_answer_and_approved_material_sent_one_call(self):
        clean = preview(QID, "Name: Synthetic\n" + ANSWER)["answer"]
        result = grade(QID, clean)
        self.post.assert_awaited_once()
        client, request = self.post.await_args.args
        self.assertFalse(client.trust_env)
        self.assertFalse(client.follow_redirects)
        self.assertIs(request["store"], False)
        self.assertEqual(request["model"], "gpt-6.3-astra")
        self.assertEqual(request["reasoning"], {"effort": "medium"})
        self.assertTrue(3000 <= request["max_output_tokens"] <= 4096)
        self.assertTrue(request["text"]["format"]["strict"])
        text, image = request["input"][0]["content"]
        self.assertEqual(json.loads(text["text"]), dict(answer=clean, prompt="Prompt", rubric=RUBRIC,
                                                       max_marks=4, part_limits=PARTS))
        self.assertEqual(image["type"], "input_image")
        self.assertNotIn("Synthetic", json.dumps(request))
        self.assertNotIn(RUBRIC, json.dumps(result))
        self.assertEqual(result["usage"], {"input": 87, "output": 45})
        self.assertEqual(result["mark"], 1)
        self.assertEqual([(p["part"], p["awarded"], p["max"]) for p in result["points"]],
                         [("(a)", 1, 1), ("(b)", 0, 3)])
        self.assertIn("2³ = 8", result["points"][0]["feedback"])
        self.assertIn("Number of bytes", result["points"][1]["feedback"])
        self.assertEqual(result["comment"],"Q9(b) 0/3 — The byte count omits a row. Multiply by two rows.")
        self.assertNotIn("Number of bytes does not match",result["comment"])
        self.assertNotIn("suggested_score", request["text"]["format"]["schema"]["properties"])

    def test_independent_decisions_reject_literal_mismatch_and_contradictory_feedback(self):
        material = {"prompt": "Convert 3 KiB and encode 5 in four bits.",
                    "rubric": "Award one mark in (a) for 3072 and one in (b) for 0101.",
                    "max_marks": 2, "images": [], "parts": {"(a)": 1, "(b)": 1}}
        self.enterContext(patch("paper_assist._materials", return_value=material))
        answer = "(a) 3072 bytes\n(b) 0110"
        a = decision("(a)", 1, "3072", "full", "The conversion matches.", "3072", "3072")
        b = decision("(b)", 0, "", "incorrect", "The last two bits are reversed.", "0101", "0110")
        self.post.return_value = envelope([a, b], "Revisit the order of the last two bits.")
        self.assertEqual(grade(QID, answer)["mark"], 1)
        bad = decision("(b)", 1, "0110", "full", "Exact match.", "0101", "0110")
        self.post.return_value = envelope([a, bad], "Great work.")
        self.error("unverified", QID, answer)
        good = decision("(b)", 1, "0101", "full", "Exact match.", "0101", "0101")
        self.post.return_value = envelope([a, good], "The binary in part (b) is wrong.")
        self.error("unverified", QID, answer.replace("0110", "0101"))
        self.post.return_value = envelope([a, a], "Good work.")
        self.error("unverified", QID, answer)
        omitted = decision("(b)", 0, "", "unanswered", "No answer submitted.")
        self.post.return_value = envelope([a, omitted], "Complete part (b).")
        self.assertEqual(grade(QID, "(a) 3072 bytes")["mark"], 1)

    def test_reject_unsupported_credits_and_hide_private_text(self):
        for invalid in (reply(quote="not in the answer"), reply(quote="Four bytes"), reply(mark=2)):
            self.post.return_value = invalid
            self.error("unverified", QID, ANSWER)
        for comment in ("Z" * 401, RUBRIC, "Example Author"):
            self.post.return_value = reply(mark=0, comment=comment)
            result = grade(QID, ANSWER, ["Example Author"])
            self.assertEqual(result["mark"], 0)
            self.assertLessEqual(len(result["comment"]), 400)
            self.assertNotIn(comment, result["comment"])

    def test_each_loss_keeps_its_label_and_unsafe_corrections_stay_private(self):
        for sensitive in ("Example Author", RUBRIC, "A" * 450):
            a = decision("(a)", 0, "", "incorrect", "Missing exponent.")
            a["correction"] = sensitive
            b = decision("(b)", 0, "", "incorrect", "Missing row.")
            self.post.return_value = envelope([b,a], "Read each label.")
            result = grade(QID, ANSWER, ["Example Author"])
            self.assertIn("Q9(a) 0/1", result["comment"])
            self.assertIn("Q9(b) 0/3 — The byte count", result["comment"])
            self.assertNotIn(sensitive, result["comment"])
            self.assertLessEqual(len(result["comment"]),400)

    def test_one_provider_attempt_and_safe_failure(self):
        self.post.side_effect = ProviderError("quota")
        with patch.dict(os.environ, OPENAI_GRADING_MODEL="gpt-6-luna"):
            self.error("quota", QID, ANSWER)
        self.post.assert_awaited_once()
        self.assertEqual(self.post.await_args.args[1]["model"], "gpt-6-luna")
        self.assertNotIn("reasoning", self.post.await_args.args[1])
        self.assertLessEqual(self.post.await_args.args[1]["max_output_tokens"], 2200)
