"""Offline contract tests for student-visible marks. All answers and records are synthetic."""
import base64
from copy import deepcopy
import json
import os
import unittest
from unittest.mock import patch

from graded_feedback import StudentAssessor, grading_material
from openai_responses import ProviderError, SensitiveText, validate_payload
from rubric_assessor import RubricAssessor
from student_feedback import student_attempt, TIPS


PAPER = {
    "question_id": "fixture", "prompt": "Describe a queue and compare it to a stack.",
    "rubric": "PRIVATE rubric: credit the processing order and contrast the removal operation.",
    "max_marks": 3, "answer": "(a) First in, first out.\n(b) The newest item leaves first.",
    "parts": {"(a)": 1, "(b)": 2},
}
NOTE = "第 (a) 小题顺序正确。第 (b) 小题请说明两者分别从哪一端删除元素。"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2AZ8AAAAASUVORK5CYII="
)


def credit(part="(a)", awarded=1, quote="First in, first out", criterion="PRIVATE order"):
    return dict(part=part, awarded=awarded, quote=quote, criterion=criterion)


def draft(**changes):
    return {
        "suggested_score": 1, "evidence": "PRIVATE examiner assessment", "mark_points": [credit()],
        "student_feedback": NOTE, "study_tip": "add_detail", **changes,
    }


def response(value):
    raw = value if isinstance(value, str) else json.dumps(value)
    return {"status": "completed", "output": [
        {"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": raw}]}
    ]}


def project(released, **changes):
    row = dict(id="attempt", question_id="fixture", created_at="synthetic", answer=PAPER["answer"],
               practice_only=True, ai_grading_consent=True, current_grant=True, state="complete",
               validation_code="ok", max_marks=3, score=3, feedback="PRIVATE unpublished note",
               revision=None, study_tip="add_detail", private_only=False, legacy_invalid=False,
               evidence="PRIVATE", tries=1, released_ai=released)
    return student_attempt({**row, **changes})


class StudentMarks(unittest.TestCase):
    def setUp(self):
        self.assessor = StudentAssessor("fixture-model", lambda *_: self.fail("No transport allowed"))

    def parse(self, value, paper=PAPER):
        return self.assessor.parse_response(paper, response(value))

    def rejected(self, envelope):
        result = self.assessor.parse_response(PAPER, envelope)
        self.assertIsNone(result["suggested_score"])
        self.assertNotIn("learner", result)
        self.assertNotEqual(result["validation_code"], "ok")

    def test_strict_v2_payload_excludes_identity_and_does_not_change_v1(self):
        body = self.assessor.payload(dict(PAPER, learner="SECRET", history=["SECRET"], score=2))
        self.assertNotIn("SECRET", json.dumps(body))
        self.assertFalse(body["store"])
        self.assertEqual(len(body["input"]), 1)
        message, = body["input"]
        data = json.loads(message["content"])
        self.assertEqual(set(data), {"answer", "prompt", "rubric", "max_marks", "part_limits"})
        self.assertEqual(data["part_limits"], PAPER["parts"])
        fmt = body["text"]["format"]
        self.assertIs(fmt["strict"], True)
        self.assertEqual(fmt["name"], "practice_marks_v2")
        schema = fmt["schema"]
        entry = schema["properties"]["mark_points"]["items"]
        for obj in (schema, entry):
            self.assertIs(obj["additionalProperties"], False)
            self.assertCountEqual(obj["required"], obj["properties"])
        self.assertIn("student_feedback", schema["required"])
        self.assertIn("part", entry["required"])
        legacy = RubricAssessor("fixture", lambda *_: None).payload(PAPER)["text"]["format"]["schema"]
        self.assertNotIn("student_feedback", legacy["properties"])
        self.assertNotIn("part", legacy["properties"]["mark_points"]["items"]["properties"])

    def test_v1_answer_remains_parseable_without_publishing_historical_drafts(self):
        old = draft()
        del old["student_feedback"], old["mark_points"][0]["part"]
        plain = {k: v for k, v in PAPER.items() if k != "parts"}
        parsed = self.parse(old, plain)
        self.assertEqual(parsed["suggested_score"], 1)
        self.assertEqual(parsed["learner"]["feedback"], TIPS["add_detail"])
        self.assertNotIn("PRIVATE", str(parsed["learner"]))
        prior = project(None, practice_only=False, suggested_score=1, assessor="openai_responses_rubric_v1")
        self.assertIsNone(prior["ai_score"])
        self.assertNotIn("PRIVATE", str(prior))
        check = project(None, ai_grading_consent=False, self_feedback="Earlier practice tip")
        self.assertEqual((check["phase"], check["self_feedback"]), ("practice", "Earlier practice tip"))

    def test_incomplete_refused_truncated_and_unexpected_output_cannot_release_marks(self):
        raw = json.dumps(draft())
        refused = response(draft())
        refused["output"][0]["content"].append({"type": "refusal", "refusal": "declined"})
        for envelope in (
            {**response(draft()), "status": "incomplete"}, refused, response(raw[:-1]),
            response(raw + " trailing text"), response('{"suggested_score":1,' + raw[1:]),
            response(draft(extra="PRIVATE")), response(draft(mark_points=[dict(credit(), extra=True)])),
            response(draft(study_tip="arbitrary advice")), response(draft(suggested_score=None, mark_points=[])),
        ):
            with self.subTest(case=envelope.get("status")):
                self.rejected(envelope)

    def test_earned_and_missing_parts_are_separate_from_private_evidence(self):
        learner = self.parse(draft())["learner"]
        self.assertEqual(learner["feedback"], NOTE)
        self.assertEqual([(p["part"], p["awarded"]) for p in learner["points"]], [("(a)", 1), ("(b)", 0)])
        self.assertTrue(learner["points"][1]["feedback"].strip())
        self.assertNotIn("PRIVATE", json.dumps(learner))
        zero = self.parse(draft(suggested_score=0, mark_points=[]))["learner"]
        public = project(json.dumps(zero))
        self.assertEqual((public["phase"], public["ai_score"]), ("assessed", 0))
        self.assertEqual([p["awarded"] for p in public["ai_points"]], [0, 0])
        self.assertIsNone(public["score"])
        self.assertIsNone(public["feedback"])

    def test_part_aliases_group_credits_and_repair_only_a_verifiable_sum(self):
        data = draft(mark_points=[credit("Q3 (B)", 1, "newest item", "item"),
                                  credit("b", 1, "leaves first", "order")])
        result = self.parse(data)
        self.assertEqual(result["suggested_score"], 2)
        self.assertIn("point_sum", result["repairs"])
        self.assertEqual([(p["part"],p["awarded"]) for p in result["learner"]["points"]],
                         [("(a)", 0), ("(b)", 2)])
        self.assertIn("newest item", result["learner"]["points"][1]["feedback"])

    def test_subpart_caps_apply_to_the_group_and_do_not_invent_missing_labels(self):
        nested = dict(PAPER, parts={"(a)(i)": 1, "(a)(ii)": 1, "(b)": 1})
        credit_pair = [credit("Q1 (a) (i)"), credit("(a)(ii)", quote="The newest item")]
        result = self.parse(draft(suggested_score=2, mark_points=credit_pair), nested)
        self.assertEqual([(p["part"], p["awarded"]) for p in result["learner"]["points"]],
                         [("(a)(i)", 1), ("(a)(ii)", 1), ("(b)", 0)])
        # A partial mark table is enough to cap siblings but not to infer all missing parts.
        parent = dict(PAPER, parts={"(a)": 1})
        over = self.parse(draft(suggested_score=2, mark_points=credit_pair), parent)
        self.assertNotIn("learner", over)
        self.assertEqual(over["validation_code"], "invalid_points")
        partial = self.parse(draft(), parent)
        self.assertEqual([p["part"] for p in partial["learner"]["points"]], ["(a)"])

    def test_learner_citations_use_the_actual_answer_and_bound_long_excerpts(self):
        long_quote = "A" * 100 + "OMITTED"
        record = dict(PAPER, answer="First in，first out\n"+long_quote)
        result = self.parse(draft(suggested_score=2, mark_points=[
            credit(), credit("(b)", quote=long_quote, criterion="second")
        ]), record)
        first, second = result["learner"]["points"]
        self.assertIn("First in，first out", first["feedback"])
        self.assertIn("A" * 100, second["feedback"])
        self.assertNotIn("OMITTED", second["feedback"])
        self.assertIn(long_quote, result["evidence"])

    def test_limits_wrong_parts_duplicate_criteria_and_fabricated_quotes(self):
        for points in (
            [credit(awarded=2)], [credit(awarded=True)], [credit(awarded=-1)], [credit(awarded=1.5)],
            [credit("(c)")], [credit("",2)], [credit("(a)(i)",2)], [credit("invalid label")],
            [credit("(b)"), credit("B",criterion="private   ORDER.")],
            [credit(quote="last item")], [credit(quote=PAPER["rubric"])], [credit(quote="first IN")],
            [credit(quote="First ... out")], [credit(quote="")], [credit(quote="x"*1001)],
            [credit(), credit("(b)",3)], [],
        ):
            with self.subTest(points=points):
                self.rejected(response(draft(mark_points=points)))
        for score in (True, -1, 4, 0.25, None):
            self.rejected(response(draft(suggested_score=score)))

    def test_unsafe_feedback_falls_back_without_destroying_valid_credit(self):
        for note in ("", "a"*1201, "tag@example.invalid", "https://example.invalid", "<b>hint</b>",
                     "得分 2 分", "2/3 marks", "system prompt", "\x00", PAPER["rubric"].upper()):
            with self.subTest(note=note[:20]):
                learner = self.parse(draft(student_feedback=note))["learner"]
                self.assertEqual(learner["score"], 1)
                self.assertEqual(learner["feedback"], TIPS["add_detail"])
        short = dict(PAPER, rubric="local area network")
        learner = self.parse(draft(student_feedback=short["rubric"]), short)["learner"]
        self.assertNotEqual(learner["feedback"], short["rubric"])

    def test_student_projection_strips_extra_fields_and_rejects_corrupt_totals(self):
        learner = self.parse(draft())["learner"]
        learner["points"][0]["criterion"] = "PRIVATE"
        learner["points"][0]["quote"] = "PRIVATE"
        learner["evidence"] = "PRIVATE"
        public = project(learner)
        self.assertEqual(public["ai_score"], 1)
        self.assertNotIn("PRIVATE", str(public))
        for raw in ("{", {}, dict(learner, score=True), dict(learner, score=3),
                    dict(learner, score=4), dict(learner, points=None),
                    dict(learner, points=[{"part":"(a)", "feedback":"x", "awarded":True}])):
            self.assertIsNone(project(raw)["ai_score"])
        self.assertIsNone(project(learner, ai_grading_consent=False)["ai_score"])
        published = project(learner, practice_only=False, revision=1, feedback="Published by teacher")
        self.assertEqual((published["phase"],published["score"],published["ai_score"]), ("published",3,None))
        revoked = project(None, current_grant=False)
        self.assertIsNone(revoked["ai_score"])
        self.assertIn("AI marking is disabled", revoked["status_message"])

    def test_material_resolver_only_receives_paper_metadata(self):
        record = dict(PAPER, question_id="9618_s25_12_q1", fingerprint="snapshot", learner="SECRET")
        with patch.dict(os.environ, {"SCHOOL_CATALOG":""}), self.assertRaises(ValueError):
            grading_material(record)
        with patch.dict(os.environ, {"SCHOOL_CATALOG":"mock-only"}), patch("bank_grading.grading_context") as lookup:
            lookup.return_value = {k: PAPER[k] for k in ("prompt","rubric","max_marks","parts")}
            with self.assertRaises(SensitiveText):
                grading_material(dict(record, answer="test@example.invalid"))
            lookup.assert_not_called()
            material = grading_material(record)
            self.assertEqual(material["answer"], PAPER["answer"])
            self.assertNotIn("learner", material)
            self.assertEqual(set(lookup.call_args.args[0]), {"question_id","fingerprint","prompt","rubric","max_marks"})
            lookup.return_value = dict(lookup.return_value, max_marks=4)
            with self.assertRaises(ValueError):
                grading_material(record)

    def test_large_questions_and_inline_images_obey_transport_limits(self):
        for marks in (1, 34, 35, 40, 75):
            with self.subTest(marks=marks):
                body = self.assessor.payload({**PAPER,"max_marks":marks,"parts":{}})
                validate_payload(body)
        payload = self.assessor.payload(dict(PAPER,images=[PNG]))
        text, figure = payload["input"][0]["content"]
        self.assertEqual(text["type"], "input_text")
        self.assertEqual(figure["type"], "input_image")
        self.assertEqual(base64.b64decode(figure["image_url"].split(",")[1]), PNG)
        for uri in ("https://example.invalid/a.png", "file:///private.png", "data:image/png;base64,bm90cG5n",
                    "data:image/svg+xml;base64,AAAA", "data:image/png;base64,###", "x"*2100001):
            with self.subTest(uri=uri[:30]), self.assertRaises(ProviderError):
                validate_payload({**payload, "input":[{"role":"user","content":[text,dict(figure,image_url=uri)]}]})
        with self.assertRaises(ProviderError):
            self.assessor.payload(dict(PAPER, images=[PNG]*17))
        for change in ("schema", "extra", "assistant", "strict"):
            request = deepcopy(payload)
            if change == "schema":
                request.pop("text")
            elif change == "extra":
                request["input"][0]["content"][1]["file_id"]="untrusted"
            elif change == "assistant":
                request["input"][0]["role"]="assistant"
            else:
                request["text"]["format"]["strict"]=False
            with self.subTest(change=change), self.assertRaises(ProviderError):
                validate_payload(request)
