import json,tempfile,unittest
from pathlib import Path
from rubric_assessor import RubricAssessor, STUDY_TIPS
from platform_core import init,submit,process_one,teacher_view,student_view
from assessment_eval import evaluate,load_cases
ROOT=Path(__file__).resolve().parents[1]
REC={'prompt':'Explain a difference between a LAN and a WAN.','rubric':'Award one mark for each correct geographical comparison point.','answer':'LAN covers a school.','max_marks':2,'accepted':'[]'}
def response(score=1,points=None):
 if points is None:points=[{'criterion':'LAN small area','awarded':1,'quote':'covers a school'}]
 return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':json.dumps({'suggested_score':score,'evidence':'Draft feedback.','mark_points':points})}]}]}
class RubricTests(unittest.TestCase):
 def test_partial_and_schema(self):
  def fake(endpoint,payload):
   self.assertEqual(endpoint,'/v1/responses');self.assertFalse(payload['store']);self.assertTrue(payload['text']['format']['strict']);self.assertEqual(set(json.loads(payload['input'][0]['content'])),{'prompt','rubric','max_marks','answer'});self.assertIn('untrusted',payload['instructions']);return response()
  r=RubricAssessor('test-model',fake).assess({**REC,'learner':'PRIVATE','score':2});self.assertEqual(r['suggested_score'],1);self.assertIn('covers a school',r['evidence']);self.assertEqual(r['next_action'],'teacher_review')
 def test_unsupported_score_and_fabricated_quote_abstain(self):
  for output in [response(2,[]),response(3),response(True),response(1,[{'criterion':'x','awarded':1,'quote':'fabricated'}]),response(2,[{'criterion':'same','awarded':1,'quote':'LAN'},{'criterion':'SAME','awarded':1,'quote':'LAN'}])]:
   self.assertIsNone(RubricAssessor('test',lambda *a:output).assess(REC)['suggested_score'])
 def test_zero_abstain_refusal_incomplete(self):
  for output,expected in [(response(0,[]),0),(response(None,[]),None),({'status':'incomplete'},None),({'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'refusal','refusal':'declined'}]}]},None)]:
   self.assertEqual(RubricAssessor('test',lambda *a:output).assess(REC)['suggested_score'],expected)
 def test_worker_suggestion_does_not_publish(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'x.db';init(p,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');aid=submit(p,'student-a','demo-n1',REC['answer']);self.assertTrue(process_one(p,RubricAssessor('test',lambda *a:response())));row=teacher_view(p)[0];self.assertEqual(row['id'],aid);self.assertEqual(json.loads(row['result'])['suggested_score'],1);self.assertIsNone(row['score']);self.assertIsNone(student_view(p,'student-a')['attempts'][0]['score'])
 def test_evaluation_runs_with_no_real_api(self):
  cases=load_cases(ROOT/'examples/grading_eval.jsonl',ROOT/'demo_questions.json');r=evaluate(RubricAssessor('test',lambda *a:response(None,[])),cases);self.assertEqual(r['overall']['abstained'],14)


class ValidatedDraftTests(unittest.TestCase):
    def setUp(self):
        self.assessor = RubricAssessor("test", lambda *args: self.fail("Unexpected provider call"))

    def parse(self, **changes):
        data = response()
        part = data["output"][0]["content"][0]
        draft = json.loads(part["text"])
        draft.update(changes)
        part["text"] = json.dumps(draft)
        return self.assessor.parse_response(REC, data)

    def test_snapshot_compatibility_and_single_call_schema(self):
        calls = []
        def generate(endpoint, payload):
            calls.append(endpoint)
            schema = payload["text"]["format"]["schema"]
            self.assertIn("study_tip", schema["required"])
            self.assertEqual(schema["properties"]["study_tip"]["enum"], list(STUDY_TIPS))
            awarded = schema["properties"]["mark_points"]["items"]["properties"]["awarded"]
            self.assertEqual(awarded["minimum"], 1)
            return response()
        result = RubricAssessor("test", generate).assess(REC)
        self.assertEqual(calls, ["/v1/responses"])
        self.assertEqual(result["validation_code"], "ok")
        self.assertEqual(result["suggested_score"], 1)
        self.assertNotIn("study_tip", result)

    def test_study_tip_is_an_allowlisted_code(self):
        for tip in STUDY_TIPS:
            result = self.parse(study_tip=tip)
            self.assertEqual(result["study_tip"], tip)
            self.assertEqual(result["validation_code"], "ok")
        for bad in (None, True, "", "see hidden solution", ["check_terms"]):
            result = self.parse(study_tip=bad)
            self.assertEqual(result["validation_code"], "invalid_response")
            self.assertIsNone(result["suggested_score"])
            self.assertNotIn("study_tip", result)
        self.assertEqual(self.parse(validation_code="ok")["validation_code"], "invalid_response")
        result = self.parse(suggested_score=None, mark_points=[], study_tip="try_variant")
        self.assertEqual(result["validation_code"], "abstained")
        self.assertEqual(result["study_tip"], "ask_teacher")

    def test_unawarded_description_never_contributes_credit(self):
        earned = {"criterion":"LAN area", "awarded":1, "quote":"school"}
        missed = {"criterion":"missing WAN comparison", "awarded":0, "quote":""}
        result = self.parse(mark_points=[earned, missed])
        self.assertEqual(result["suggested_score"], 1)
        self.assertNotIn(missed["criterion"], result["evidence"])
        self.assertEqual(self.parse(suggested_score=0, mark_points=[missed])["suggested_score"], 0)
        self.assertEqual(self.parse(mark_points=[missed])["validation_code"], "score_mismatch")

    def test_each_mark_rejection_keeps_only_a_fixed_reason_and_approved_learning_action(self):
        earned = {"criterion":"LAN area", "awarded":1, "quote":"school"}
        checks = [
            ({"suggested_score":True}, "invalid_score"),
            ({"suggested_score":3}, "invalid_score"),
            ({"suggested_score":2,"mark_points":[]}, "score_mismatch"),
            ({"evidence":"\x00"}, "invalid_evidence"),
            ({"mark_points":[dict(earned, awarded=False)]}, "invalid_points"),
            ({"mark_points":[dict(earned, awarded=-1)]}, "invalid_points"),
            ({"mark_points":[dict(earned, quote="School")]}, "invalid_quote"),
            ({"mark_points":[earned, dict(earned, criterion="lan   AREA")]}, "duplicate_criterion"),
        ]
        for changes, code in checks:
            with self.subTest(code=code):
                result = self.parse(**changes, study_tip="add_detail")
                self.assertIsNone(result["suggested_score"])
                self.assertEqual(result["validation_code"], code)
                self.assertEqual(result["study_tip"], "add_detail")
                self.assertNotIn("Draft feedback", result["evidence"])
        for data, code in [
            ({"status":"incomplete"}, "incomplete"),
            ({"status":"completed", "output":[{"type":"message", "role":"assistant",
              "content":[{"type":"refusal"}]}]}, "refused"),
            ({"status":"completed", "output":[]}, "invalid_response"),
        ]:
            self.assertEqual(self.assessor.parse_response(REC, data)["validation_code"], code)

    def test_layout_repairs_store_original_quote_and_recompute_only_from_verified_marks(self):
        record = dict(REC, answer='LAN covers\n  a “school”。')
        data = response(" 2.0 ", [{"criterion":"LAN area","awarded":1.0,"quote":'covers a "school".'}])
        part = data["output"][0]["content"][0]
        part["text"] = "\x60\x60\x60json\n"+part["text"]+"\n\x60\x60\x60"
        result = self.assessor.parse_response(record, data)
        self.assertEqual(result["suggested_score"], 1)
        self.assertEqual(result["repairs"], ["integer_format","json_fence","point_sum","quote_layout"])
        self.assertIn('covers\n  a “school”。',result["evidence"])
        self.assertEqual(result["next_action"], "teacher_review")
        self.assertEqual(self.parse(suggested_score=2,study_tip="try_variant")["study_tip"],"label_parts")
        self.assertEqual(self.parse(study_tip=" ADD-DETAIL ")["study_tip"],"add_detail")
        self.assertEqual(self.parse(suggested_score=0,mark_points=[])["suggested_score"],0)
        data = response(1,[dict(criterion="area",awarded=1,quote="LAN, WAN")])
        repaired = self.assessor.parse_response(dict(REC,answer="LAN，WAN"),data)
        self.assertIn("LAN，WAN",repaired["evidence"])

    def test_repair_does_not_invent_evidence_or_round_scores(self):
        point = {"criterion":"part A","awarded":"1","quote":"school."}
        for raw in ("1 / 2", "1.5", "1e0", 0.1, False, -2, 3):
            self.assertEqual(self.parse(suggested_score=raw)["validation_code"],"invalid_score")
        for quote in ("SCHOOL", "not a school", "LAN ... school", "LAN covers school", "LANcovers", 1.0):
            self.assertEqual(self.parse(mark_points=[dict(point,quote=quote)])["validation_code"],"invalid_quote")
        for answer,quote in (("x <= 1","x < 1"),("1.23","123"),("A-B","A B"),("a\tb a\nb","a b"),
                             ("WLAN","LAN."),("1, 000","1,000")):
            data = response(1,[dict(point,quote=quote)])
            self.assertEqual(self.assessor.parse_response(dict(REC,answer=answer),data)["validation_code"],"invalid_quote")
        self.assertEqual(self.parse(mark_points=[point,dict(point,criterion="PART  Ａ。")])["validation_code"],"duplicate_criterion")
        self.assertEqual(self.parse(mark_points=[point,dict(point,criterion="more",awarded=2)])["validation_code"],"invalid_points")
        data = response()
        part = data["output"][0]["content"][0]
        part["text"] = '{"suggested_score": 1,'+part["text"][1:]
        self.assertEqual(self.assessor.parse_response(REC,data)["validation_code"],"invalid_response")


class StudentGuidanceTests(unittest.TestCase):
    def test_no_grade_or_free_form_evidence_before_publication(self):
        from student_feedback import student_attempt, TIPS
        row = dict(id=1,question_id='x',answer='text',created_at='',state='manual',
                   score=1,feedback='PRIVATE',revision=None,max_marks=2,validation_code='invalid_quote',
                   ai_grading_consent=True,study_tip='show_work',legacy_invalid=False,private_only=False)
        public = student_attempt(row)
        self.assertIn(TIPS['show_work'],public['study_tip'])
        self.assertIn("revise your answer",public['study_tip'])
        self.assertIsNone(public['score'])
        self.assertNotIn("PRIVATE",str(public))
        for value in ("PRIVATE",["PRIVATE"],"try_variant",None):
            public = student_attempt(dict(row,study_tip=value))
            self.assertNotIn("PRIVATE",str(public))
            self.assertIn("Ask the tutor",public['study_tip'])
        private = student_attempt(dict(row,private_only=True))
        self.assertNotIn("tutor",private['study_tip'])
        self.assertEqual(student_attempt(dict(row,ai_grading_consent=False))["phase"],"teacher")
        self.assertEqual(student_attempt(dict(row,revision=1))['score'],1)


class WorkerDraftTests(unittest.IsolatedAsyncioTestCase):
    async def test_repair_uses_one_dispatch_and_releases_only_validated_marks(self):
        from production_grading import process_one, CLAIM, READ_APPROVED, DISPATCH, FINISH
        from types import SimpleNamespace
        from unittest.mock import AsyncMock
        for mode in ('repair','fabricated','sensitive','denied','revoked'):
            db = SimpleNamespace(fetchrow=AsyncMock(),fetchval=AsyncMock(),execute=AsyncMock())
            record = dict(REC,grant_version=1,question_id='synthetic',fingerprint='fixture')
            if mode == 'sensitive':
                record['answer']='test@example.org'
            db.fetchrow.side_effect=[dict(state='claimed',attempt_id='test',tries=1),None if mode=='denied' else record]
            db.fetchval.side_effect=[None if mode=='revoked' else 1,1]
            output = response(2) if mode!='fabricated' else response(1,[dict(criterion='LAN',awarded=1,quote='fabricated')])
            transport = AsyncMock(return_value=output)
            await process_one(db,None,transport=transport,model='test')
            self.assertEqual([c.args[0] for c in db.fetchrow.await_args_list],[CLAIM,READ_APPROVED])
            if mode in ('repair','fabricated'):
                transport.assert_awaited_once()
                self.assertEqual([c.args[0] for c in db.fetchval.await_args_list],[DISPATCH,FINISH])
                _,_,_,state,encoded,_ = db.fetchval.await_args_list[-1].args
                self.assertEqual(state,'complete' if mode=='repair' else 'manual')
                result=json.loads(encoded)
                self.assertEqual(result['suggested_score'],1 if mode=='repair' else None)
                self.assertEqual(result['next_action'],'show_feedback' if mode=='repair' else 'teacher_review')
                self.assertEqual(result.get('learner',{}).get('score'),1 if mode=='repair' else None)
                db.execute.assert_not_awaited()
            else:
                transport.assert_not_awaited()
                db.execute.assert_awaited_once()
