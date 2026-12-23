"""Publication checks for choice feedback, G12 activities and Python isolation."""
from base64 import b64encode
from hashlib import sha256
import json
import re
import unittest

from scripts.guest_advanced import public_topics
from scripts.guest_python import runtime


class PublicAdvanced(unittest.TestCase):
    def test_feedback_and_alternative_scenarios(self):
        topics = public_topics()
        self.assertEqual(len(topics), 18)
        self.assertEqual(topics, public_topics())
        checks = set()
        for i, topic in enumerate(topics):
            self.assertEqual(len(topic["cards"]), 4)
            self.assertEqual(len(topic["skills"]), 3)
            for skill in topic["skills"]:
                items = skill["items"]
                self.assertEqual(len({q["prompt"] for q in items}), 4)
                self.assertEqual({q["key"] for q in items}, {0, 1, 2})
                for q in items:
                    self.assertEqual(q["answer"], q["options"][q["key"]])
                    if i >= 9:
                        continue
                    self.assertIsNone(q["tips"][q["key"]])
                    self.assertEqual(len(set(filter(None, q["tips"]))), 2)
                    check = q["check"]
                    self.assertNotIn(check["prompt"], checks)
                    self.assertNotIn(check["prompt"], [item["prompt"] for item in items])
                    checks.add(check["prompt"])
                    self.assertEqual(len(set(check["options"])), 2)
                    self.assertIn(check["key"], (0, 1))
        self.assertEqual(len(checks), 108)

    def test_programming_appends_without_moving_the_published_questions_or_answers(self):
        topics = public_topics()
        # Older profiles and shared links refer to these exact answer positions.
        self.assertEqual(sha256(json.dumps(topics[:15]).encode()).hexdigest(),
                         "aeaf03d5b640d073f126bd56c73be5bbb628ba23f69cf31683bedfdbde6028eb")
        self.assertEqual([t["name"] for t in topics[15:]],
                         ["Python OOP", "Declarative programming", "Assembly language"])
        questions = [q["prompt"] for t in topics for s in t["skills"] for q in s["items"]]
        self.assertEqual(len(set(questions)), 18 * 3 * 4)
        self.assertEqual(len({c["front"] for t in topics[15:] for c in t["cards"]}), 12)

    def test_worker_script_is_pinned_and_separate_from_the_account_client(self):
        frame = runtime()["python-runner.html"].decode()
        script, = re.findall(r"<script>(.*?)</script>", frame, re.S)
        self.assertIn("sha256-" + b64encode(sha256(script.encode()).digest()).decode(), frame)
        self.assertIn("connect-src 'none'", frame)
        self.assertIn("default-src 'none'", frame)
        self.assertNotRegex(frame, "unsafe-inline|['\"]unsafe-eval|ClassCloud|googleapis|localStorage|sessionStorage")
