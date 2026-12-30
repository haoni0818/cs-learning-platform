"""Publication checks for choice feedback, G12 activities and Python isolation."""
from base64 import b64encode
from hashlib import sha256
import json
import re
import unittest

from scripts.guest_advanced import NETWORK_ROUNDS, PROGRAMMING, THEORY, public_topics
from scripts.exam_review import digest
from scripts.guest_python import runtime


class PublicAdvanced(unittest.TestCase):
    def test_feedback_and_alternative_scenarios(self):
        topics = public_topics()
        self.assertEqual(len(topics), 18)
        self.assertEqual(topics, public_topics())
        checks = set()
        for topic in topics:
            self.assertEqual(len(topic["cards"]), 4)
            self.assertEqual(len(topic["skills"]), 3)
            for skill in topic["skills"]:
                items = skill["items"]
                count = 20
                self.assertEqual(len(items), count)
                self.assertEqual(len({q["prompt"] for q in items}), count)
                self.assertEqual({q["key"] for q in items}, {0, 1, 2})
                for q in items:
                    self.assertEqual(q["answer"], q["options"][q["key"]])
                    self.assertIsNone(q["tips"][q["key"]])
                    self.assertEqual(len(set(filter(None, q["tips"]))), 2)
                    check = q["check"]
                    self.assertNotIn(check["prompt"], checks)
                    self.assertNotIn(check["prompt"], [item["prompt"] for item in items])
                    checks.add(check["prompt"])
                    self.assertEqual(len(set(check["options"])), 2)
                    self.assertIn(check["key"], (0, 1))
                    self.assertTrue(check["why"].strip())
                for start in range(0, count, 4):
                    self.assertEqual([0, 0, 1, 1], sorted(q["check"]["key"] for q in items[start:start + 4]))
                self.assertEqual(sorted(sum(q["key"] == k for q in items) for k in range(3)), [6, 7, 7])
                for i in range(4):
                    self.assertEqual({q["key"] for q in items[i::4]}, {0, 1, 2})
                for i, q in enumerate(items[4:], 4):
                    self.assertEqual(q["parallelOf"], i % 4)
                    self.assertNotEqual(q["key"], items[i - 4]["key"])
                    self.assertNotEqual(q["challengeHint"], q["hint"])
        self.assertEqual(len(checks), 1080)

    def test_shuffled_network_questions_retain_the_authored_answers_and_advice(self):
        bank = public_topics()
        for start, rounds in NETWORK_ROUNDS.items():
            topic = bank[start // 4 - 6]
            for batch, (variants, _) in enumerate(rounds, 1):
                for skill, choices in zip(topic["skills"], variants, strict=True):
                    for i, (entry, feedback) in enumerate(choices, 4 * batch):
                        item = skill["items"][i]
                        tips, prompt, answer, other, why = feedback
                        self.assertEqual(item["answer"], entry[1])
                        self.assertEqual(item["tips"], [tips.get(option) for option in item["options"]])
                        check = item["check"]
                        self.assertEqual((check["prompt"], check["why"]), (prompt, why))
                        self.assertEqual(check["options"][check["key"]], answer)
                        self.assertEqual(check["options"][1 - check["key"]], other)

    def test_shuffled_g12_options_keep_their_own_explanation_and_follow_up_key(self):
        bank = public_topics()
        for start, entries in [(9, THEORY), (15, PROGRAMMING)]:
            for (chapter, skill, index), (tips, prompt, answer, other, why) in entries.items():
                slot = chapter - 13 if start == 9 else chapter
                item = bank[start + slot]["skills"][skill]["items"][index]
                self.assertEqual(item["tips"], [tips.get(choice) for choice in item["options"]])
                check = item["check"]
                self.assertEqual((check["prompt"], check["why"]), (prompt, why))
                self.assertEqual(check["options"][check["key"]], answer)
                self.assertEqual(check["options"][1 - check["key"]], other)

    def test_appends_without_moving_the_published_questions_or_answers(self):
        topics = public_topics()
        for n in (0, 1, 7):
            for skill in topics[n]["skills"]:
                del skill["items"][4:]
        self.assertEqual(digest(topics), "92e55c6cf38840ab32c6ec8799f8857ff61bcbf993598c2217f9545bf7d29d25")
        for n in (4, 5, 8):
            for skill in topics[n]["skills"]:
                del skill["items"][4:]
        self.assertEqual(digest(topics), "9851e84b75b7975270bacefc958df669adb00e0eb17457417070ba250ee83914")
        for topic in topics[:9]:
            for skill in topic["skills"]:
                del skill["items"][4:]
        self.assertEqual(digest(topics), "a877a5ad57fc67b5e7eeb4d8639899ad28085e4a8eb580f33812fc635e452a51")
        for topic in topics[9:]:
            for skill in topic["skills"]:
                del skill["items"][16:]
        self.assertEqual(digest(topics), "0d63477f08634f1772c5600cb16bbf41bccb88023770d9cd564c85eb2809b35e")
        for topic in topics[9:15]:
            for skill in topic["skills"]:
                del skill["items"][4:]
        self.assertEqual(digest(topics), "2adbb7802d79f482de767ad21a685fb314a28b9c7d84fa48bfb3bed1a72105c0")
        for topic in topics[15:]:
            for skill in topic["skills"]:
                del skill["items"][4:]
        # Also pin the original option-specific advice and follow-up questions.
        self.assertEqual(digest(topics), "a71d0e5bac6186fa2bdaf0ab0e316458575cb74674ca46b2900a425a1d075eb0")
        # Older profiles and shared links refer to these exact answer positions.
        # The v0.94 bank clarifies three prompts. Teaching notes are
        # independent of lesson identities and may be revised separately.
        setter = topics[15]["skills"][2]["items"][0]
        self.assertIn("receives an integer value", setter["prompt"])
        self.assertEqual(setter["answer"], "0 <= value <= 10")
        self.assertIn("without changing ACC", topics[17]["skills"][2]["items"][3]["prompt"])
        for topic in topics[9:]:
            for skill in topic["skills"]:
                for item in skill["items"]:
                    del item["tips"], item["check"]
        # Pin the pre-revision exercise order independently of the new card wording.
        exercises = [{k: v for k, v in topic.items() if k != "cards"} for topic in topics]
        self.assertEqual(sha256(json.dumps(exercises).encode()).hexdigest(),
                         "7641b419ff79f5162388ece1a8699329e84cb8c08966e315086c7fd2afd16828")
        self.assertEqual(sha256(json.dumps(exercises[:15]).encode()).hexdigest(),
                         "1b34584f4d0648bec7cea682f7136085cb3f3c4663f4e2423416a74e77047e85")
        self.assertEqual(sha256(json.dumps(topics).encode()).hexdigest(),
                         "e16a412ba200fe33e24b44b09e2042c17bd21ef1f6fad789fc45279997c0c321")
        self.assertEqual(sha256(json.dumps(topics[:15]).encode()).hexdigest(),
                         "9b8f8a04f4beee629485c05eefe14a39bab9271dd98ccfe67e4e8e35883456ed")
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
