"""Synthetic sources and an in-process transport. No school files, API keys or network."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import bank_grading
from openai_responses import ASTRA_MODEL, ProviderError
from past_assist import AssistError, QUESTIONS, grade, screen


QID = "9618_s25_41_q2"
ANSWER = "(a) 2³ = 8\n(b) two blocks"
PNG = b"\x89PNG\r\n\x1a\nsynthetic"
SOL = "gpt-6.2-sol"


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def decision(part, criterion, quote, loss="", fix=""):
    return dict(part=part, expected_literal="", observed_literal="",
                status="partial" if loss else "full", loss=loss, fix=fix,
                mark_points=[dict(criterion=criterion, quote=quote)])


def rows():
    return [
        decision("(a)", "Evaluated the exponent", "2³ = 8"),
        decision("(b)", "Found the block count", "two blocks",
                 "You missed the block size.", "Use two blocks of four bytes each."),
    ]


def reply(parts, advice="Multiply a block count by a block size."):
    draft = dict(decisions=parts, study_tip="show_work", student_feedback=advice)
    usage = dict(input_tokens=193, output_tokens=47, input_tokens_details=dict(cached_tokens=35))
    return dict(status="completed", output=[dict(type="message", role="assistant",
                content=[dict(type="output_text", text=json.dumps(draft))])], usage=usage)


class PracticeAssistTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        db = root / "demo.sqlite3"
        db.touch()
        self.root = db.with_suffix(".grading")
        self.root.mkdir()
        self.enterContext(patch.dict(os.environ, SCHOOL_CATALOG=str(db), OPENAI_GRADING_MODEL=""))
        self.addCleanup(bank_grading._manifest.cache_clear)
        self.material = dict(question_id=QID, prompt="Synthetic prompt.", rubric="Private source.",
                             printed_marks=[1, 2], parts={"(a)": 1, "(b)": 2}, max_marks=3,
                             images=[dict(sha256=sha(PNG))])
        (self.root / (QID + "-1.png")).write_bytes(PNG)
        self.pin()
        self.post = Mock(return_value=reply(rows()))

    def pin(self):
        source = json.dumps(self.material).encode()
        (self.root / (QID + ".json")).write_bytes(source)
        entries = {str(i): {} for i in range(969)}
        entries[QID] = dict(fingerprint="demo", sha256=sha(source))
        manifest = json.dumps(dict(schema=1, entries=entries)).encode()
        (self.root / "manifest.json").write_bytes(manifest)
        self.enterContext(patch.object(bank_grading, "MANIFEST_SHA256", sha(manifest)))

    def run_grade(self, qid=QID, answer=ANSWER, model=None):
        return grade(qid, answer, names=("Example Author",), model=model, transport=self.post)

    def error(self, code, **kw):
        with self.assertRaises(AssistError) as failure:
            self.run_grade(**kw)
        self.assertEqual(failure.exception.code, code)
        self.assertEqual(str(failure.exception), code)

    def test_single_request_feedback_and_private_evidence(self):
        result = self.run_grade()
        self.post.assert_called_once()
        path, request = self.post.call_args.args
        self.assertEqual(path, "/v1/responses")
        self.assertEqual(request["model"], ASTRA_MODEL)
        self.assertFalse(request["store"])
        self.assertTrue(request["text"]["format"]["strict"])
        self.assertLessEqual(request["max_output_tokens"], 4096)
        msg, picture = request["input"][0]["content"]
        self.assertEqual(json.loads(msg["text"]), dict(prompt="Synthetic prompt.", rubric="Private source.",
                         answer=ANSWER, part_limits={"(a)": 1, "(b)": 2}, max_marks=3))
        self.assertEqual(picture["type"], "input_image")
        self.assertNotIn("Example Author", json.dumps(request))
        self.assertNotIn("Private source", json.dumps(result))
        self.assertNotIn("two blocks\"", json.dumps(result))
        self.assertEqual(result["usage"], {"input": 193, "output": 47, "cached": 35})
        self.assertEqual((result["score"], result["max"]), (2, 3))
        self.assertEqual([p["part"] for p in result["parts"]], ["Q2(a)", "Q2(b)"])
        self.assertEqual(result["parts"][1], dict(part="Q2(b)", max=2, score=1,
                         credit="Found the block count", loss=rows()[1]["loss"], fix=rows()[1]["fix"]))
        self.assertIn("block count", result["advice"])

    def test_no_artificial_subparts_or_weaker_model(self):
        self.material.update(parts={}, max_marks=1, printed_marks=[1], images=[])
        self.pin()
        single = rows()[0]
        single["part"] = ""
        self.post.return_value = reply([single])
        result = self.run_grade(model=SOL)
        self.assertEqual(result["parts"][0]["part"], "Q2")
        self.assertEqual(result["score"], 1)
        self.assertEqual(self.post.call_args.args[1]["model"], SOL)
        self.post.reset_mock()
        self.error("unconfigured", model="unknown")
        self.material.update(printed_marks=[1, 1])
        self.pin()
        self.error("materials")
        self.post.assert_not_called()

    def test_lock_privacy_and_integrity_fail_before_dispatch(self):
        for qid in QUESTIONS:
            self.error("locked", qid=qid)
        for qid in (None, "../", "other"):
            self.error("invalid", qid=qid)
        for answer in (None, "", "  ", "y" * 12_001):
            self.error("invalid", answer=answer)
        for token in ("Example    Author", "Name: Sample", "CS-" + "A" * 8,
                      "sample@example.invalid", "Student ID: 55", "\u200bsecret", "我叫虚构姓名"):
            self.error("blocked", answer=ANSWER + "\n" + token)
        program = "@staticmethod\nself.name = pName\nDECLARE StudentID : STRING"
        self.assertEqual(screen(program), program)
        self.error("blocked", answer='self.name = "Example Author"')
        (self.root / (QID + "-1.png")).write_bytes(PNG + b"!")
        self.error("materials")
        self.post.assert_not_called()

    def test_credit_cannot_cross_parts_or_be_counted_twice(self):
        for change in (
            lambda d: d.pop(),
            lambda d: d[1].update(part="(a)"),
            lambda d: d[1].update(status="full"),
            lambda d: d[0].update(status="uncertain"),
            lambda d: d[1].update(loss=""),
            lambda d: d[1].update(fix="Example Author"),
            lambda d: d[1]["mark_points"][0].update(quote="2³ = 8"),
            lambda d: d[1]["mark_points"][0].update(quote="fiction"),
            lambda d: d[1]["mark_points"][0].update(criterion="No credit awarded"),
            lambda d: d[1].update(mark_points=d[1]["mark_points"] * 2, status="full", loss="", fix=""),
            lambda d: d[0].update(expected_literal="9", observed_literal="8"),
        ):
            parts = rows()
            change(parts)
            self.post.return_value = reply(parts)
            self.error("unverified")
        self.post.return_value = reply(rows(), advice="Send your answer to sample@example.invalid")
        self.error("unverified")

    def test_invalid_response_and_quota_never_retry_or_return_a_zero(self):
        self.post.side_effect = [dict(status="incomplete"), ProviderError("quota")]
        self.error("unverified")
        self.error("quota")
        self.assertEqual(self.post.call_count, 2)


if __name__ == "__main__":
    unittest.main()
