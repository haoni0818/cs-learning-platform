"""Pure test reinforcement 2026-12-31 11:55 (tests only, no product change).

paper_variants (the seeded Paper 1 transfer-question generators keyed by
paper_drills field; previously only exercised indirectly through
feedback_items), card_studio.suggest ranking/degradation edges beyond
test_card_studio, and school_assets pure helpers (mode/collect/_source/
_compact_css/lookup guards). Generated answers are recomputed
independently from the prompt text, so a generator whose prompt and
answer drift apart fails here. All inputs are synthetic; every module
imported is standard-library only.
"""
import os
import re
import unittest
from datetime import date
from unittest import mock

import card_studio
import paper_variants
import school_assets
from paper_drills import DRILLS

KEYS = sorted(paper_variants._TEMPLATES)


def _ints(text):
    return [int(n) for n in re.findall(r"-?\d+", text)]


class PaperVariantRegistry(unittest.TestCase):
    def test_templates_cover_exactly_the_drill_fields(self):
        # Keys are stable IDs for saved reviews: every drill field must
        # have a transfer generator and no generator may be orphaned.
        self.assertEqual(set(KEYS), {d.key for d in DRILLS})
        self.assertEqual(len(KEYS), 24)
        labels = [paper_variants.label(k) for k in KEYS]
        self.assertTrue(all(isinstance(x, str) and x.strip() == x and x
                            for x in labels))
        self.assertEqual(len(set(labels)), len(labels))

    def test_label_and_make_reject_unknown_or_mistyped_input(self):
        for bad in ("", "v1-retired", None, 42, b"v1-s24_13_q1-a"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                paper_variants.label(bad)
            with self.assertRaises(ValueError, msg=repr(bad)):
                paper_variants.make(bad, "seed")
        for bad_seed in (None, 42, b"seed"):
            with self.assertRaises(ValueError, msg=repr(bad_seed)):
                paper_variants.make(KEYS[0], bad_seed)

    def test_make_is_deterministic_never_repeats_original_and_varies(self):
        originals = {d.key: d.answer.replace(" ", "").casefold()
                     for d in DRILLS}
        for key in KEYS:
            answers = set()
            for seed in range(12):
                item = paper_variants.make(key, f"s{seed}")
                self.assertEqual(item, paper_variants.make(key, f"s{seed}"))
                # A transfer question must not just re-ask the original.
                self.assertNotEqual(
                    item.answer.replace(" ", "").casefold(),
                    originals[key], key)
                for field in (item.prompt, item.unit, item.hint,
                              item.explanation, item.answer):
                    self.assertTrue(field and field.strip() == field,
                                    (key, field))
                answers.add(item.answer)
            # Seeded variety: even the narrowest generator (sampling
            # resolution, 3 distinct answers in 20 seeds) varies.
            self.assertGreaterEqual(len(answers), 3, key)


class PaperVariantMath(unittest.TestCase):
    def test_number_system_answers_recompute_from_prompt(self):
        for seed in range(8):
            it = paper_variants.make("v1-s24_13_q1-a", f"s{seed}")
            self.assertEqual(int(it.answer), _ints(it.prompt)[0] * 1024)
            it = paper_variants.make("v1-w23_12_q3-b-ii", f"s{seed}")
            bits = re.search(r"stores ([01]{12}) in", it.prompt).group(1)
            self.assertEqual(it.answer, "".join(
                str(int(bits[i:i + 4], 2)) for i in (0, 4, 8)))
            it = paper_variants.make("v1-s25_12_q2-a", f"s{seed}")
            self.assertEqual(int(it.answer, 2), _ints(it.prompt)[0])
            self.assertEqual(len(it.answer), 12)
            it = paper_variants.make("v1-s21_12_q6-c-ii", f"s{seed}")
            known, target = re.findall(r"'(.+?)'", it.prompt)
            self.assertEqual(int(it.answer), ord(target))
            self.assertEqual(int(re.search(r"is (\d+) in denary", it.prompt).group(1)), ord(known))
            it = paper_variants.make("v1-w25_12_q7-c-ii", f"s{seed}")
            self.assertEqual(int(it.answer, 16), int(re.search(r"is (\d+) in denary", it.prompt).group(1)))
            it = paper_variants.make("v1-s26_11_q1-a-i", f"s{seed}")
            code = _ints(it.prompt)[0]
            self.assertEqual(int(it.answer, 16), code)
            self.assertIn(f"{code:012b}", it.prompt)
            it = paper_variants.make("v1-s25_11_q3-b-ii", f"s{seed}")
            bits = re.search(r"as ([01]{16}) in", it.prompt).group(1)
            self.assertEqual(int(it.answer), int(bits, 2))
            it = paper_variants.make("v1-w24_13_q6-b-i", f"s{seed}")
            self.assertEqual(int(it.answer), 1 << _ints(it.prompt)[0])

    def test_signed_answers_decode_independently(self):
        for seed in range(10):
            # 8-bit two's / ones' complement of a negative denary value.
            it = paper_variants.make("v1-s22_11_q1-b", f"s{seed}")
            value = _ints(it.prompt)[0]
            self.assertLess(value, 0)
            self.assertEqual(int(it.answer, 2), value % 256)
            it = paper_variants.make("v1-s23_12_q4-b", f"s{seed}")
            value = _ints(it.prompt)[0]
            self.assertEqual(int(it.answer, 2), 255 + value)
            # 12-bit register reading, positive and negative.
            it = paper_variants.make("v1-s26_13_q6-c", f"s{seed}")
            bits = re.search(r"holds ([01]{12}) in", it.prompt).group(1)
            self.assertEqual(bits[0], "0")
            self.assertEqual(int(it.answer), int(bits, 2))
            it = paper_variants.make("v1-w25_11_q1-a-iii", f"s{seed}")
            bits = re.search(r"holds ([01]{12}) in", it.prompt).group(1)
            self.assertEqual(bits[0], "1")
            self.assertEqual(int(it.answer), int(bits, 2) - 4096)
            self.assertLess(int(it.answer), 0)

    def test_size_and_audio_answers_recompute_from_prompt(self):
        for seed in range(8):
            it = paper_variants.make("v1-w23_13_q2-b", f"s{seed}")
            w, h, bits = _ints(it.prompt)
            self.assertEqual(int(it.answer), w * h * bits // 8 // 1024)
            it = paper_variants.make("v1-s24_13_q2-a", f"s{seed}")
            w, h, stride = _ints(it.prompt)
            self.assertEqual(int(it.answer), w * h * stride // 1000000)
            it = paper_variants.make("v1-s26_12_q4-a", f"s{seed}")
            khz = float(re.search(r"at ([\d.]+) kHz", it.prompt).group(1))
            self.assertEqual(int(it.answer), round(khz * 1000))
            it = paper_variants.make("v1-s26_13_q3-a", f"s{seed}")
            count, size = _ints(it.prompt)
            self.assertEqual(count * int(it.answer), size * 8)
            it = paper_variants.make("v1-w22_13_q1-b", f"s{seed}")
            minutes, rate, bits = _ints(it.prompt)
            exact = rate * 1000 * bits * minutes * 60 // 8
            self.assertEqual(exact % 1000000, 0)
            self.assertEqual(int(it.answer), exact // 1000000)

    def test_choice_items_point_at_the_correct_option(self):
        vector = {
            "make the outline thicker": "Outline width",
            "turn just the border blue": "Outline colour",
            "turn just the interior green": "Fill colour",
            "turn it clockwise without resizing it": "Rotation angle",
        }
        for seed in range(12):
            it = paper_variants.make("v1-s26_11_q5-b", f"s{seed}")
            self.assertEqual(len(it.options), 4)
            self.assertEqual(len(set(it.options)), 4)
            change = next(c for c in vector if c in it.prompt)
            self.assertEqual(it.options[int(it.answer) - 1], vector[change])
            for i, option in enumerate(it.options, 1):
                self.assertIn(f"{i}. {option}", it.prompt)
            it = paper_variants.make("v1-s25_13_q1-b", f"s{seed}")
            start = re.search(r"starts at ([\d.]+) kHz and (\d+) bits",
                              it.prompt)
            chosen = it.options[int(it.answer) - 1]
            rate, bits = re.fullmatch(
                r"([\d.]+) kHz, (\d+) bits per sample", chosen).groups()
            # Same rate, strictly more bits: resolution up, rate kept.
            self.assertEqual(float(rate), float(start.group(1)))
            self.assertGreater(int(bits), int(start.group(2)))
            self.assertEqual(len(set(it.options)), 4)

    def test_rle_and_dictionary_answers_expand_from_prompt(self):
        for key, runs in (("v1-s22_12_q1-d", 1), ("v1-s26_12_q1-d-ii", None)):
            for seed in range(10):
                it = paper_variants.make(key, f"s{seed}")
                row = re.search(r"Each letter in ([A-Z]+) is",
                                it.prompt).group(1)
                pairs = [(int(n), c) for n, c in
                         re.findall(r"(\d+)([A-Z])", it.answer)]
                self.assertEqual("".join(c * n for n, c in pairs), row)
                if runs is not None:
                    self.assertEqual(len(pairs), runs)
                else:
                    self.assertIn(len(pairs), (2, 3))
                # Adjacent runs never share a colour (else they'd merge).
                self.assertTrue(all(a[1] != b[1] for a, b in
                                    zip(pairs, pairs[1:])))
        for seed in range(10):
            it = paper_variants.make("v1-w22_12_q8-c-i", f"s{seed}")
            encoded = re.search(r"row: ([\dA-F ]+)\.", it.prompt).group(1)
            expanded = "".join(c * int(n) for n, c in
                               re.findall(r"(\d)([0-9A-F]{2})", encoded))
            self.assertEqual(it.answer, expanded)
            it = paper_variants.make("v1-w25_12_q6-b", f"s{seed}")
            menu = dict((int(k), v) for k, v in
                        re.findall(r"(\d+)=(\w+)", it.prompt))
            stream = re.search(r"Decode ([01 ]+) into", it.prompt).group(1)
            words = [menu[int(b, 2)] for b in stream.split()]
            self.assertEqual(it.answer, " ".join(words))
            self.assertEqual(len(menu), 5)


class PaperVariantCheck(unittest.TestCase):
    def test_own_answer_always_accepted_wrong_answer_rejected(self):
        for key in KEYS:
            for seed in range(6):
                it = paper_variants.make(key, f"s{seed}")
                self.assertTrue(paper_variants.check(it, it.answer),
                                (key, it.answer))
        it = paper_variants.make("v1-s24_13_q1-a", "s0")
        self.assertFalse(paper_variants.check(it, str(int(it.answer) + 1024)))

    def test_check_input_guards(self):
        it = paper_variants.make("v1-s24_13_q1-a", "s0")
        for bad in ("", "x" * 33, None, 42):
            with self.assertRaises(ValueError, msg=repr(bad)):
                paper_variants.check(it, bad)

    def test_rle_check_accepts_both_orders_rejects_mixed(self):
        self.assertEqual(paper_variants._runs("2B3R"), "2B 3R")
        self.assertEqual(paper_variants._runs("B2R3"), "2B 3R")
        self.assertEqual(paper_variants._runs("12W"), "12W")
        self.assertEqual(paper_variants._runs("W12"), "12W")
        for bad in ("2B R3", "0B", "B0", "2B,", "", "2", "BB"):
            with self.assertRaises(ValueError, msg=bad):
                paper_variants._runs(bad)
        it = paper_variants.make("v1-s26_12_q1-d-ii", "s0")
        letter_first = " ".join(f"{c}{n}" for n, c in
                                re.findall(r"(\d+)([A-Z])", it.answer))
        self.assertTrue(paper_variants.check(it, letter_first))
        self.assertTrue(paper_variants.check(it, it.answer.replace(" ", "")))
        with self.assertRaises(ValueError):
            paper_variants.check(it, "1 2B")  # split run-length digits

    def test_hex_words_and_signed_notation_tolerance(self):
        it = paper_variants.make("v1-w22_12_q8-c-i", "s0")
        pairs = [it.answer[i:i + 2] for i in range(0, len(it.answer), 2)]
        self.assertTrue(paper_variants.check(it, it.answer.lower()))
        self.assertTrue(paper_variants.check(it, " ".join(pairs)))
        self.assertTrue(paper_variants.check(it, ",".join(pairs)))
        self.assertTrue(paper_variants.check(it, "0x" + it.answer))
        # A whole pixel too many is a wrong answer, not a format error.
        self.assertFalse(paper_variants.check(it, it.answer + "00"))
        with self.assertRaises(ValueError):
            paper_variants.check(it, "ZZ")
        it = paper_variants.make("v1-w25_12_q6-b", "s0")
        self.assertTrue(paper_variants.check(it, it.answer.upper()))
        self.assertTrue(paper_variants.check(
            it, it.answer.replace(" ", ", ")))
        for bad in ("one two", "one two 3", "one two three four"):
            with self.assertRaises(ValueError, msg=bad):
                paper_variants.check(it, bad)
        it = paper_variants.make("v1-w25_11_q1-a-iii", "s0")
        self.assertTrue(it.answer.startswith("-"))
        self.assertTrue(paper_variants.check(it, "−" + it.answer[1:]))
        self.assertTrue(paper_variants.check(it, "- " + it.answer[1:]))


def _topics(n=6):
    return [{"topic": f"T{i}", "state": "new"} for i in range(n)]


class CardStudioSuggest(unittest.TestCase):
    def test_corrupt_inputs_degrade_to_no_suggestions(self):
        self.assertEqual(card_studio.suggest("x", None, 123), [])
        self.assertEqual(card_studio.suggest([], [], []), [])
        self.assertEqual(card_studio.suggest(
            [{"state": "new"}, {"topic": 7, "state": "new"}, None, "row"],
            [{"topic": "T0"}], [{"source": "card"}]), [])
        # Only state='new' topics are ever suggested.
        rows = [{"topic": "T0", "state": "published"},
                {"topic": "T1", "state": "pending"}]
        self.assertEqual(card_studio.suggest(rows, [], []), [])

    def test_pending_submission_excludes_topic_even_on_retry(self):
        progress = [{"topic": "T0", "stage": "pending"},
                    {"topic": "T0", "stage": "retry",
                     "latest": {"day": date(2026, 1, 2)}}]
        result = card_studio.suggest(_topics(), progress, [])
        self.assertNotIn("T0", [r["topic"] for r in result])
        self.assertEqual([r["topic"] for r in result], ["T1", "T2", "T3"])

    def test_rank_order_cap_and_best_reason_wins_per_topic(self):
        progress = [
            {"topic": "T4", "stage": "building",
             "latest": {"day": date(2026, 1, 2)}},
            {"topic": "T3", "stage": "history", "history": {"weak": True}},
            {"topic": "T0", "stage": "retry",
             "latest": {"day": date(2026, 1, 1)}},
        ]
        misses = [{"source": "card", "card_id": "unknown", "topic": "T1",
                   "day": date(2026, 1, 2)},
                  {"source": "daily", "topic": "T2", "day": date(2026, 1, 2)},
                  # Same topic as the retry: the better rank must win and
                  # the topic must appear only once.
                  {"source": "daily", "topic": "T0", "day": date(2026, 1, 3)}]
        result = card_studio.suggest(_topics(), progress, misses)
        self.assertEqual([r["topic"] for r in result], ["T0", "T1", "T2"])
        self.assertIn("step you missed", result[0]["reason"])

    def test_recency_breaks_ties_and_bad_days_sort_last(self):
        progress = [
            {"topic": "T1", "stage": "retry",
             "latest": {"day": date(2026, 1, 1)}},
            {"topic": "T2", "stage": "retry",
             "latest": {"day": date(2026, 2, 1)}},
            {"topic": "T3", "stage": "retry", "latest": {"day": "bad"}},
            {"topic": "T4", "stage": "retry"},
        ]
        result = card_studio.suggest(_topics(), progress, [])
        self.assertEqual([r["topic"] for r in result], ["T2", "T1", "T3"])


class SchoolAssetsPure(unittest.TestCase):
    def test_mode_is_direct_only_for_exact_env_value(self):
        for value, expected in (("direct", "direct"), ("bundle", "bundle"),
                                ("DIRECT", "bundle"), ("", "bundle")):
            with mock.patch.dict(os.environ, {"CS_SCHOOL_ASSETS": value}):
                self.assertEqual(school_assets.mode(), expected)
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(school_assets.mode(), "bundle")

    def test_collect_order_and_missing_kind_guard(self):
        html = ('<script src="/b.js" defer></script>'
                '<link rel="stylesheet" href="/a.css">'
                '<script src="/c.js"></script>'
                '<link rel="stylesheet" href="/d.css">'
                '<script src="/e.js" defer></script>')
        # Per-kind page order preserved; non-deferred scripts ignored.
        self.assertEqual(school_assets.collect(html),
                         (["/a.css", "/d.css"], ["/b.js", "/e.js"]))
        for bad in ('<link rel="stylesheet" href="/a.css">',
                    '<script src="/b.js" defer></script>', ""):
            with self.assertRaises(ValueError, msg=bad):
                school_assets.collect(bad)

    def test_source_stays_inside_its_base_directory(self):
        self.assertTrue(str(school_assets._source("/style.css"))
                        .endswith("web/style.css"))
        self.assertTrue(str(school_assets._source("/ui/notes.js"))
                        .endswith("web/school-ui/notes.js"))
        for bad in ("/../etc/passwd.css", "//etc/x.css",
                    "/ui/../../etc/x.js", "/ui/../school.js"):
            with self.assertRaises(ValueError, msg=bad):
                school_assets._source(bad)

    def test_compact_css_and_lookup_guards(self):
        keep = school_assets._compact_css
        self.assertEqual(keep(b"/* maintainer note */\na{}"), b"\na{}")
        self.assertEqual(keep(b"/*! licence */\na{}"), b"/*! licence */\na{}")
        self.assertEqual(keep(b"/* Copyright x */\na{}"),
                         b"/* Copyright x */\na{}")
        self.assertEqual(keep(b"a{} /* inline */\nb{}"),
                         b"a{} /* inline */\nb{}")
        self.assertEqual(keep(b'a{content:"/* not a comment */"}'),
                         b'a{content:"/* not a comment */"}')
        for bad in ("bundle.ABCDEF123456.js", "bundle.abcdef123456.jsx",
                    "x/bundle.abcdef123456.js", "bundle.abcdef12345.js", ""):
            self.assertIsNone(school_assets.lookup(bad), bad)


if __name__ == "__main__":
    unittest.main()
