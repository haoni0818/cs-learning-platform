import json
import unittest

import httpx

from openai_responses import (ProviderError, SensitiveText, ensure_deidentified, post_response,
                              response_text, validate_payload)
from production_tutor import build_messages, current_history
from rubric_assessor import RubricAssessor


def tutor_payload():
    return build_messages({"prompt":"Explain RAM.","max_marks":2},{},[],"Give a hint.","test-model")


class ResponsesTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_the_local_astra_marker_can_supply_medium_effort_and_get_a_longer_timeout(self):
        from class_assist import Task, _payload
        task = Task("kib1", "Question", "Synthetic guide", ("Method", "Result"))
        grade = _payload(task, "Answer", "gpt-6.3-astra")
        tutor = {**tutor_payload(), "model": "gpt-6.3-astra"}
        seen = []

        async def inspect_request(request):
            seen.append((json.loads(request.content).get("reasoning"), request.extensions["timeout"]["read"]))
            return httpx.Response(200, json={"status": "completed"})

        async with httpx.AsyncClient(transport=httpx.MockTransport(inspect_request)) as client:
            for request in (grade, tutor):
                await post_response(client, request, key="synthetic-key")
        self.assertEqual(seen, [({"effort": "medium"}, 90), (None, 20)])
        other = {**grade["text"]["format"], "name": "practice_marks_v2"}
        for change in ({"model": "gpt-4.1-mini"}, {"reasoning": {"effort": "high"}},
                       {"reasoning": {"effort": "medium", "summary": "auto"}},
                       {"text": {"format": other}}, {"max_output_tokens": 2999},
                       {"max_output_tokens": 4097}, {"input": grade["input"] * 2}):
            with self.assertRaises(ProviderError):
                validate_payload({**grade, **change})
        with self.assertRaises(ProviderError):
            validate_payload({**tutor, "reasoning": grade["reasoning"], "max_output_tokens": 3000})

    async def test_effort_is_controlled_by_the_server_for_known_models(self):
        seen = []
        async def inspect_request(request):
            seen.append(json.loads(request.content).get("reasoning"))
            return httpx.Response(200, json={"status":"completed"})

        grade = RubricAssessor("gpt-6-luna", post_response).payload({
            "prompt":"Convert 10 from binary to denary.", "rubric":"Award 1 for 2.",
            "max_marks":1, "answer":"2"})
        tutor = {**tutor_payload(), "model":"gpt-6-luna"}
        async with httpx.AsyncClient(transport=httpx.MockTransport(inspect_request)) as client:
            for request in (tutor, grade, {**tutor, "model":"gpt-6.2-sol"}, tutor_payload()):
                await post_response(client,request,key="synthetic-key")
                self.assertNotIn("reasoning",request)
            with self.assertRaises(ProviderError):
                await post_response(client,{**tutor, "reasoning":{"effort":"high"}},key="synthetic-key")
        self.assertEqual(seen,[{"effort":"none"},{"effort":"low"},{"effort":"low"},None])

    async def test_fixed_destination_no_redirect_and_no_leaked_error(self):
        seen = []
        async def server(request):
            seen.append(str(request.url))
            self.assertEqual(request.headers["authorization"],"Bearer synthetic-key")
            self.assertIs(json.loads(request.content)["store"],False)
            return httpx.Response(307, headers={"Location":"https://example.test/redirect"},
                                  json={"private":"private-provider-detail"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(server),follow_redirects=True) as client:
            with self.assertRaises(ProviderError) as ex:
                await post_response(client,tutor_payload(),key="synthetic-key")
        self.assertEqual(seen,["https://api.openai.com/v1/responses"])
        self.assertNotIn("private-provider-detail",str(ex.exception))
        self.assertFalse(ex.exception.retryable)

    async def test_rate_limit_quota_refusal_and_oversize(self):
        for status,headers,payload,code,retryable in (
            (429,{"Retry-After":"3"},{"error":{"code":"rate_limit_exceeded"}},"rate_limited",True),
            (429,{},{"error":{"code":"insufficient_quota"}},"quota",False),
            (500,{},{},"unavailable",True),
            (401,{},{},"unconfigured",False),
            (200,{},{"status":"completed","text":"x"*140000},"invalid_response",False),
        ):
            async def answer(req):
                return httpx.Response(status,headers=headers,json=payload)
            async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
                with self.assertRaises(ProviderError) as ex:
                    await post_response(client,tutor_payload(),key="synthetic-key")
            self.assertEqual((ex.exception.code,ex.exception.retryable),(code,retryable))
            if headers:
                self.assertEqual(ex.exception.retry_after,3)
        for result in ({"status":"incomplete"},{"status":"completed","output":[]},
                       {"status":"completed","output":[{"type":"message","role":"assistant",
                        "content":[{"type":"refusal","refusal":"declined"}]}]}):
            with self.assertRaises(ProviderError):
                response_text(result)

    def test_student_projection_consent_and_whole_evidence(self):
        row={"prompt":"Explain RAM.","max_marks":2,"score":1,"question_id":"local-id",
             "answer":"I think values are lost.","feedback":"private-feedback","rubric":"secret-rubric",
             "tenant_id":"private-tenant","subject_id":"private-learner"}
        marks={"quality":"complete","assistance":"unknown","max_marks":2,"awarded_marks":1,
               "question_part":"(a)","source":"private-name","feedback":"private-note"}
        evidence={"reviewed_marks":[marks],"topic_judgements":[{"judgement":"developing","topic_ref":"9618/1",
                  "assistance":"unknown","quality":"partial","note":"private-note"}]}
        history=[{"question":"earlier consented question","reply":"earlier filtered reply"}]
        p=build_messages(row,evidence,history,"Why?","test-model")
        raw=json.dumps(p)
        for withheld in ("private-", "secret-rubric", row["answer"], row["question_id"]):
            self.assertNotIn(withheld,raw)
        self.assertIn("earlier consented question",raw)
        self.assertIn("awarded_marks",raw)
        self.assertIn("9618/1",raw)
        self.assertIn(row["answer"],json.dumps(build_messages(row,evidence,[],"Why?","test-model",include_answer=True)))
        with self.assertRaises(SensitiveText):
            build_messages({**row,"answer":"Contact me at me@example.org."},evidence,[],"Why?","test-model",include_answer=True)
        self.assertEqual(current_history([{"question":"old","reply":"private old text","evidence_digest":b"old"}],b"new"),[])

    def test_declines_common_identifiers_and_provider_state(self):
        for text in ("alice@example.org","我叫某某","我的学号是123","My name is Example Person",
                     "Call (555) 123-4567","my link is https://example.net","１３８００１３８０００",
                     "c9d94c13-f67e-4bba-9813-51a35ae44aab","a\u200bb@example.net"):
            with self.subTest(text=text),self.assertRaises(SensitiveText):
                ensure_deidentified(text)
        for extra in ({"store":True},{"previous_response_id":"rsp"},{"metadata":{"name":"local"}},
                      {"input":[{"role":"user","content":[{"type":"input_file","file_id":"external"}]}]}):
            with self.assertRaises(ProviderError):
                validate_payload({**tutor_payload(),**extra})
