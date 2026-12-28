"""Only public question text, invented answers, a synthetic guide and a fake provider."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import class_assist as marking
from openai_responses import ProviderError, validate_payload
from paper_assist import AssistError
from scripts import teacher_assist as helper


def reply(decisions, comment="Use the unit in your last line."):
    data = {"decisions": {f"p{i}": {"credit": credit, "quote": quote, "reason": reason}
                          for i, (credit, quote, reason) in enumerate(decisions, 1)},
            "comment": comment}
    return {"status": "completed", "usage": {"input_tokens": 31, "output_tokens": 12},
            "output": [{"role": "assistant", "type": "message",
                        "content": [{"type": "output_text", "text": json.dumps(data)}]}]}


METHOD = (True, "7168 / 1024", "Divides bytes by the correct conversion factor.")
MISSING = (False, "", "No size in KiB is stated.")


class TeacherDeskTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tool = marking.FINGERPRINTS.with_suffix(".cjs")
        cls.materials = json.loads(subprocess.check_output(["node", str(tool), "--tasks"]))

    def setUp(self):
        self.transport = self.enterContext(patch("class_assist.SyntheticTransport")).return_value
        self.guides = {key: "Synthetic guide for " + key for key in marking.LIBRARY}
        self.names = ("Example Learner", "A123456789ext")
        self.desk = helper.Desk(self.names, whole_class=True, guides=self.guides, max_calls=1)
        self.enterContext(patch.dict(helper.os.environ, OPENAI_GRADING_MODEL=""))

    def row(self, key="kib1", text="7168 / 1024", qid=None):
        return {"id": qid or (key if key in marking.LIBRARY else "q1"),
                "answer": text, "material": self.materials[key]}

    def preview(self, *rows, desk=None):
        return (desk or self.desk).process("t", "preview", {"rows": list(rows)})["rows"][0]

    def send(self, preview):
        return self.desk.process("t", "grade", {"ticket": preview["ticket"], "confirmed": True})

    def test_public_fingerprints_and_criteria_match_the_current_bank(self):
        self.assertEqual(set(self.materials), set(marking.LIBRARY) | set(marking.WEEKLY))
        for key, material in self.materials.items():
            with self.subTest(key=key):
                pre = self.preview(self.row(key))
                self.assertEqual(sum(pre["parts"].values()), material["marks"])
                self.assertEqual(self.desk.tickets[pre["ticket"]].task.key, key)
                self.assertFalse({"teacher_guide", "material", "question"} & pre.keys())
        self.transport.assert_not_called()

    def test_reject_changed_questions_private_metadata_and_wrong_grade(self):
        for edit in ({"course": "g12"}, {"question": "Edited"}, {"marks": 1},
                     {"guide": "A different guide"}, {"mark": 1}):
            row = self.row()
            row["material"] = {**row["material"], **edit}
            with self.assertRaises(AssistError):
                self.preview(row)
        for rows in ([dict(self.row(), profile="unneeded")], [self.row("book", qid="log")],
                     [self.row("book"), self.row("keep1")], [self.row(), self.row("links1", qid="q2")],
                     [self.row(qid="q9")], [self.row("book", "z" * 6001)], [self.row(text="z" * 4001)]):
            with self.assertRaises(AssistError):
                self.preview(*rows)
        with self.assertRaisesRegex(AssistError, "materials"):
            self.preview(self.row("book"), desk=helper.Desk(self.names, whole_class=True))
        restricted = helper.Desk(self.names, guides=self.guides)
        self.assertTrue(self.preview(self.row(), desk=restricted)["ticket"])
        for key in ("keep1", "book"):
            with self.assertRaisesRegex(AssistError, "materials"):
                self.preview(self.row(key), desk=restricted)
        self.transport.assert_not_called()

    def test_sends_only_the_approved_redaction_and_returns_a_verified_partial_score(self):
        pre = self.preview(self.row(text="Example Learner CS-ABCDEFGH A123456789ext\n7168 / 1024"))
        self.assertTrue(pre["redacted"])
        self.assertEqual(pre["answer"].strip(), "7168 / 1024")
        self.transport.assert_not_called()
        self.transport.return_value = reply([METHOD, MISSING])
        result = self.send(pre)
        endpoint, payload = self.transport.call_args.args
        self.assertEqual(endpoint, "/v1/responses")
        validate_payload(payload)
        self.assertFalse(payload["store"])
        self.assertEqual(payload["model"], "gpt-6.3-astra")
        self.assertEqual(payload["reasoning"], {"effort": "medium"})
        self.assertEqual(payload["max_output_tokens"], 3000)
        sent = json.loads(payload["input"][0]["content"])
        self.assertEqual(set(sent), {"answer", "question", "teacher_guide", "criteria"})
        self.assertEqual(sent["answer"], pre["answer"])
        self.assertEqual(result["mark"], 1)
        self.assertEqual([p["awarded"] for p in result["points"]], [1, 0])
        self.assertIn("7168 / 1024", result["points"][0]["feedback"])
        self.assertIn("No size", result["points"][1]["feedback"])
        self.assertEqual(result["usage"], {"input": 31, "output": 12})
        with self.assertRaisesRegex(AssistError, "expired"):
            self.send(pre)
        with self.assertRaisesRegex(AssistError, "rate_limited"):
            self.send(self.preview(self.row()))
        self.transport.assert_called_once()

    def test_explicit_override_keeps_the_small_model_budget_and_no_astra_options(self):
        with patch.dict(helper.os.environ, OPENAI_GRADING_MODEL=" gpt-4.1-mini "):
            pre = self.preview(self.row())
            self.assertEqual(pre["model"], "gpt-4.1-mini")
            self.transport.return_value = reply([METHOD, MISSING])
            self.assertEqual(self.send(pre)["mark"], 1)
            payload = self.transport.call_args.args[1]
            validate_payload(payload)
            self.assertEqual(payload["max_output_tokens"], 600)
            self.assertNotIn("reasoning", payload)

    def test_private_guide_is_pinned_and_only_the_one_section_can_leave(self):
        raw = "Award each point separately." + "".join(f"\n## Task {i}" for i in range(1, 7))
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "guide.md"
            path.write_text(raw, encoding="utf-8")
            with self.assertRaisesRegex(AssistError, "materials"):
                marking.library_guides(path)
            with patch.object(marking, "LIBRARY_DIGEST", sha256(raw.encode()).hexdigest()):
                self.desk.guides = marking.library_guides(path)
        pre = self.preview(self.row("book", "class Book:\n    pass\n" + "# " + "x" * 4200))
        self.transport.return_value = reply([(False, "", "The method is absent.")] * 5, "Example Learner")
        suggestion = self.send(pre)
        sent = json.loads(self.transport.call_args.args[1]["input"][0]["content"])
        self.assertEqual(sent["teacher_guide"], "Award each point separately.\n\nTask 1")
        self.assertEqual(suggestion["mark"], 0)
        self.assertNotIn("Example Learner", suggestion["comment"])

    def test_decimal_kilobytes_cannot_get_credit_as_kibibytes(self):
        self.desk = helper.Desk(self.names)
        for divisor, result in [("Divide by 1000", "7.168"), ("7168 / 1,000", "7"), ("7168 ÷ 10³", "7.168")]:
            self.transport.return_value = reply([(True, divisor, "Uses division."),
                                                 (True, result, "Exact size.")])
            answer = f"{divisor}. The result is 7.168 KiB."
            suggested = self.send(self.preview(self.row(text=answer)))
            self.assertEqual(suggested["mark"], 0)
            self.assertIn("binary conversion", suggested["comment"])
        for divisor in ("1024", "2^10", "2¹⁰"):
            answer = f"Divide by 1000 gives 7.168 kB. For KiB I divide by {divisor} to get 7.0 KiB."
            self.transport.return_value = reply([(True, f"divide by {divisor}", "Correct method."),
                                                 (True, "7.0 KiB", "Exact size.")])
            self.assertEqual(self.send(self.preview(self.row(text=answer)))["mark"], 2)

    def test_unverified_credits_and_failures_cannot_be_retried(self):
        for point in ((True, "", "Correct."), (True, "168", "Correct."), (True, "7 KiB", "Correct."),
                      (True, METHOD[1], "No credit awarded."), (True, METHOD[1], "Example Learner")):
            with self.subTest(point=point):
                self.desk = helper.Desk(self.names)
                self.transport.return_value = reply([point, MISSING])
                with self.assertRaisesRegex(AssistError, "unverified"):
                    self.send(self.preview(self.row()))
        self.transport.reset_mock()
        self.transport.side_effect = ProviderError("quota")
        pre = self.preview(self.row())
        with self.assertRaisesRegex(AssistError, "quota"):
            self.send(pre)
        with self.assertRaisesRegex(AssistError, "expired"):
            self.send(pre)
        self.transport.assert_called_once()

    def test_protected_terms_and_local_assets(self):
        terms = [f"Student example {i}" for i in range(9)]
        with patch.object(helper, "_windows_secret") as load:
            for sample in (terms[:8], [terms[0]] * 9, terms + [None]):
                load.return_value = json.dumps(sample)
                with self.assertRaises(ValueError):
                    helper.name_filter("fixture")
            load.return_value = json.dumps(terms)
            self.assertEqual(helper.name_filter("fixture"), (tuple(terms), True))
            load.return_value = json.dumps({"students": dict.fromkeys(terms[:7])})
            self.assertEqual(helper.name_filter("fixture"), (tuple(terms[:7]), False))
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "config"
            path.write_text(json.dumps({"project": helper.PROJECT, "key": "AIza" + "a" * 35}))
            files = helper.assets(path)
        self.assertEqual(set(files), {"/teacher.html", "/cloud.js"})
        self.assertNotIn(b"/*CLASS_WEEKS*/null", files["/cloud.js"][1])
        self.assertIn(b"connect-src 'self' https:", files["/teacher.html"][1])
