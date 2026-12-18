"""Offline contract and adverse response fixtures. No personal data."""
import os
from unittest import TestCase
from unittest.mock import patch

from graded_feedback import StudentAssessor
from grading_recheck import PartRecheck, eligible
from marking_policy import SCHOOL_RULES, guidance

def example(**kw):
    return dict({"answer":"(a) invalid\n(b) [blank]","prompt":"Compare states.","rubric":"Two criteria.",
                 "question_id":"9618_s20_12_q2","parts":{"(a)":1,"(b)":1},"max_marks":2},**kw)

def point(part,quote,criterion="status"):
    return {"part":part, "criterion":criterion, "awarded":1, "quote":quote}

def draft(*points):
    return dict(suggested_score=len(points),evidence="private",mark_points=list(points),study_tip="add_detail",student_feedback="检查状态。")

class MarkingPolicy(TestCase):
    def setUp(self):
        self.grader = StudentAssessor("fixture",lambda:None)

    def test_parts_no_leaks_between_schemas(self):
        def point_fields(rec):
            schema = self.grader.payload(rec)["text"]["format"]["schema"]["properties"]
            self.assertEqual(schema["suggested_score"]["maximum"],rec["max_marks"])
            return schema["mark_points"]["items"]["properties"]
        first = point_fields(example())
        other = point_fields(example(parts={}))
        self.assertEqual(other["part"]["enum"],[""])
        self.assertEqual(first["part"]["enum"],["(a)","(b)"])
        self.assertEqual(first["awarded"]["maximum"],1)
        self.assertNotIn("enum",point_fields(example(parts={"(a)":1}))["part"])

    def test_cross_part_placeholder_substring_and_denied_marks(self):
        for bad in [point("(b)","invalid"),point("(b)","[blank]"),point("(b)","(b)"),
                    point("(a)","valid"),point("(a)","invalid","MP1: no valid comparison")]:
            v=self.grader.validate_draft(example(),draft(bad),set())
            self.assertNotIn("learner",v)
        r=self.grader.validate_draft(example(),draft(point("(a)","invalid","Correct invalid test")),set())
        self.assertEqual(r['learner']['score'],1)

    def test_nested_out_of_order(self):
        data=example(parts={"(a)(i)":1,"(b)":1},answer="Q1 (b) Counter ← 10\n(a)(i) Red")
        for quote in ["Red","1"]:
            self.assertNotIn("learner",self.grader.validate_draft(data,draft(point("(b)",quote)),set()))
        valid=draft(point("(b)","10"),point("(a)(i)","Red"))
        self.assertEqual(self.grader.validate_draft(data,valid,set())["learner"]["score"],2)

    def test_only_published_conventions(self):
        for k,v in SCHOOL_RULES.items():
            with patch.dict(os.environ,SCHOOL_MARKING_POLICY="ms"):
                self.assertNotIn(v,guidance(example(question_id=k)))
            with patch.dict(os.environ,SCHOOL_MARKING_POLICY="school"):
                self.assertIn(v,guidance(example(question_id=k)))
                self.assertNotIn(v,guidance(example(answer=k)))

    def test_recheck_preserves_original_input(self):
        rec=example()
        retry=PartRecheck("fixture",lambda:None)
        p=retry.payload(rec)
        self.assertEqual(p['input'], self.grader.payload(rec)['input'])
        self.assertFalse(p['store'])
        one=dict(criterion="explicit test",quote="invalid")
        def check(a,b,ready=True):
            value=dict(assessable=ready,credits={"(a)":a,"(b)":b},evidence="private",study_tip="add_detail",student_feedback="核对记录。")
            return retry.validate_draft(rec,value,set())
        self.assertEqual(check([one],[])['learner']['score'],1)
        self.assertEqual(check([],[])['learner']['score'],0)
        for invalid in (check([],[],False),check([one],[],False),check([one,one],[]),check([],[one]),check([dict(one,awarded=5)],[])):
            self.assertNotIn('learner',invalid)

    @patch.dict(os.environ,SCHOOL_GRADING_RECHECK='1')
    def test_only_explicit_output_limit(self):
        response=dict(status="incomplete",output=[],incomplete_details=dict(reason="max_output_tokens"))
        result={"validation_code":"incomplete"}
        self.assertTrue(eligible(example(),response,result))
        for reason in ("content_filter",None,"unknown"):
            self.assertFalse(eligible(example(),dict(response,incomplete_details=dict(reason=reason)),result))
        self.assertFalse(eligible(example(question_id="demo"),response,result))
