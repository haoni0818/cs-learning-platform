"""Pure boundary coverage 2026-12-31 03:25 (no product-code change).

Modules: assessment_eval.metrics/evaluate/load_cases edges not covered by
test_assessment_eval or the 00:25 patrol, exam_points._read synthetic-bank
validation (only the real bank was exercised before), and
learning_progress._summary filtering/tie/rounding edges. Synthetic inputs
only; no real bank, student, or question content.
"""
import json
import tempfile
import unittest
from pathlib import Path

import assessment_eval
import exam_points
from learning_progress import _summary


def _case(cid="c1", gold=1, group="g", source="synthetic", max_marks=2):
    return {"id": cid, "group": group, "gold_source": source,
            "gold_score": gold,
            "record": {"answer": "a", "prompt": "p", "rubric": "r",
                       "max_marks": max_marks, "accepted": "[]"}}


class _Assessor:
    def __init__(self, result):
        self.result = result

    def assess(self, record):
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


def _ok(score):
    return {"suggested_score": score, "evidence": "e",
            "next_action": "teacher_review"}


class AssessmentMetrics(unittest.TestCase):
    def test_empty_rows_report_none_not_zero_rates(self):
        m = assessment_eval.metrics([])
        self.assertEqual((m["n"], m["scored"], m["abstained"], m["errors"]),
                         (0, 0, 0, 0))
        for key in ("coverage", "exact_when_scored", "exact_all_cases",
                    "mean_absolute_mark_error"):
            self.assertIsNone(m[key], key)
        self.assertEqual((m["overmarked"], m["undermarked"]), (0, 0))

    def test_mixed_rows_exact_fractions(self):
        rows = [
            {"status": "scored", "mark": 2, "gold_score": 2},
            {"status": "scored", "mark": 3, "gold_score": 1},
            {"status": "scored", "mark": 0, "gold_score": 1},
            {"status": "abstained", "mark": None, "gold_score": 1},
            {"status": "error", "mark": None, "gold_score": 1},
        ]
        m = assessment_eval.metrics(rows)
        self.assertEqual((m["n"], m["scored"], m["abstained"], m["errors"]),
                         (5, 3, 1, 1))
        self.assertEqual(m["coverage"], 3 / 5)
        self.assertEqual(m["exact_when_scored"], 1 / 3)
        self.assertEqual(m["exact_all_cases"], 1 / 5)
        self.assertEqual(m["mean_absolute_mark_error"], 1.0)
        self.assertEqual((m["overmarked"], m["undermarked"]), (1, 1))

    def test_all_abstained_has_no_exact_when_scored(self):
        rows = [{"status": "abstained", "mark": None, "gold_score": 0}]
        m = assessment_eval.metrics(rows)
        self.assertEqual(m["coverage"], 0.0)
        self.assertIsNone(m["exact_when_scored"])
        self.assertEqual(m["exact_all_cases"], 0.0)


class AssessmentEvaluate(unittest.TestCase):
    def test_abstain_is_not_an_error(self):
        r = assessment_eval.evaluate(_Assessor(_ok(None)), [_case()])
        self.assertEqual(r["cases"][0]["status"], "abstained")
        self.assertIsNone(r["cases"][0]["mark"])
        self.assertEqual(r["overall"]["errors"], 0)

    def test_invalid_score_shapes_are_errors(self):
        for score in (1.0, -1, 3, "1", [1]):
            with self.subTest(score=score):
                r = assessment_eval.evaluate(_Assessor(_ok(score)), [_case()])
                self.assertEqual(r["cases"][0]["status"], "error")
                self.assertIsNone(r["cases"][0]["mark"])

    def test_score_at_max_marks_boundary_scores(self):
        r = assessment_eval.evaluate(_Assessor(_ok(2)), [_case()])
        self.assertEqual(r["cases"][0]["status"], "scored")
        self.assertEqual(r["overall"]["overmarked"], 1)

    def test_blank_evidence_or_wrong_next_action_is_error(self):
        for result in ({**_ok(1), "evidence": "  "},
                       {**_ok(1), "evidence": None},
                       {**_ok(1), "next_action": "publish"},
                       {"evidence": "e", "next_action": "teacher_review"},
                       "not-a-dict", None):
            with self.subTest(result=result):
                r = assessment_eval.evaluate(_Assessor(result), [_case()])
                self.assertEqual(r["cases"][0]["status"], "error")

    def test_assessor_exception_is_error_without_echoing_message(self):
        r = assessment_eval.evaluate(
            _Assessor(RuntimeError("provider-secret-detail")), [_case()])
        self.assertEqual(r["cases"][0]["status"], "error")
        self.assertNotIn("provider-secret-detail", json.dumps(r))

    def test_assessor_cannot_mutate_the_case_record(self):
        case = _case()

        class Mutator:
            def assess(self, record):
                record["max_marks"] = 99
                record["gold_score"] = 99
                return _ok(1)

        assessment_eval.evaluate(Mutator(), [case])
        self.assertEqual(case["record"]["max_marks"], 2)
        self.assertNotIn("gold_score", case["record"])

    def test_groups_and_gold_sources_sorted_with_own_metrics(self):
        cases = [_case("c1", group="zeta", source="teacher_reviewed"),
                 _case("c2", group="alpha"), _case("c3", group="zeta")]
        r = assessment_eval.evaluate(_Assessor(_ok(1)), cases)
        self.assertEqual(list(r["groups"]), ["alpha", "zeta"])
        self.assertEqual(list(r["gold_sources"]),
                         ["synthetic", "teacher_reviewed"])
        self.assertEqual(r["groups"]["zeta"]["n"], 2)
        self.assertEqual(r["assessor"], "_Assessor")
        self.assertIn("Not an estimate", r["note"])


class AssessmentLoadCases(unittest.TestCase):
    def _load(self, tmp, cases_text, questions=None):
        if questions is None:
            questions = [{"id": "q1", "prompt": "p", "rubric": "r",
                          "max_marks": 2, "accepted_exact": ["x"]}]
        c, q = Path(tmp) / "c.jsonl", Path(tmp) / "q.json"
        c.write_text(cases_text, encoding="utf8")
        q.write_text(json.dumps(questions), encoding="utf8")
        return assessment_eval.load_cases(c, q)

    def _line(self, **over):
        base = {"id": "c1", "question_id": "q1", "answer": "a",
                "gold_source": "synthetic", "gold_score": 1, "group": "g"}
        return json.dumps({**base, **over})

    def test_blank_lines_skipped_and_accepted_exact_propagated(self):
        with tempfile.TemporaryDirectory() as tmp:
            cases = self._load(tmp, "\n  \n" + self._line() + "\n\n")
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["record"],
                         {"answer": "a", "prompt": "p", "rubric": "r",
                          "max_marks": 2, "accepted": '["x"]'})

    def test_empty_or_blank_only_file_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            for text in ("", "\n\n  \n"):
                with self.subTest(text=text), self.assertRaises(ValueError):
                    self._load(tmp, text)

    def test_duplicate_case_id_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                self._load(tmp, self._line() + "\n" + self._line())

    def test_gold_boundaries(self):
        with tempfile.TemporaryDirectory() as tmp:
            for gold in (0, 2):
                self.assertEqual(
                    len(self._load(tmp, self._line(gold_score=gold))), 1)
            for gold in (-1, 3, True, 1.0, "1", None):
                with self.subTest(gold=gold), self.assertRaises(ValueError):
                    self._load(tmp, self._line(gold_score=gold))

    def test_case_field_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            for over in ({"id": ""}, {"id": 1}, {"question_id": "nope"},
                         {"answer": None}, {"answer": 1}, {"group": ""},
                         {"group": None}, {"gold_source": "teacher"},
                         {"gold_source": None}):
                with self.subTest(over=over), self.assertRaises(ValueError):
                    self._load(tmp, self._line(**over))

    def test_question_prompt_rubric_must_be_strings(self):
        with tempfile.TemporaryDirectory() as tmp:
            for field in ("prompt", "rubric"):
                q = [{"id": "q1", "prompt": "p", "rubric": "r",
                      "max_marks": 2, field: None}]
                with self.subTest(field=field), self.assertRaises(ValueError):
                    self._load(tmp, self._line(), q)


def _exam_row(label="(a)"):
    cases = [[f"q{i}", f"a{i}", f"b{i}", f"c{i}", "d", "e"]
             for i in range(3)]
    return [label, "front", "back", cases]


def _bank(topics=None, links=None, conditional=None):
    return {"topics": topics if topics is not None
            else [[2, "t", [_exam_row("(a)"), _exam_row("(b)")]]],
            "links": links if links is not None
            else {"9618_s25_12_q1": [4, {"(a)": [272, 2], "(b)": [273, 2]}]},
            "conditional": conditional if conditional is not None else {}}


class ExamPointsRead(unittest.TestCase):
    def _read(self, tmp, bank):
        p = Path(tmp) / "bank.json"
        p.write_text(bank if isinstance(bank, str) else json.dumps(bank),
                     encoding="utf8")
        return exam_points._read(p)

    def test_minimal_bank_skill_ids_and_variants(self):
        with tempfile.TemporaryDirectory() as tmp:
            points, references, questions = self._read(tmp, _bank())
        self.assertEqual(sorted(points), [272, 273])
        self.assertEqual(points[272].chapter, 2)
        self.assertEqual(points[272].label, "(a)")
        self.assertEqual(len(points[272].variants), 3)
        self.assertEqual(references,
                         (("9618_s25_12_q1", "(a)", 272, 2),
                          ("9618_s25_12_q1", "(b)", 273, 2)))
        self.assertEqual(len(questions[("9618_s25_12_q1", "(a)")]), 3)

    def test_variant_indices_select_subset_in_given_order(self):
        bank = _bank(links={"9618_s25_12_q1": [2, {"(a)": [272, 2, [2, 0]]}]})
        with tempfile.TemporaryDirectory() as tmp:
            _, _, questions = self._read(tmp, bank)
        chosen = questions[("9618_s25_12_q1", "(a)")]
        self.assertEqual([v[0] for v in chosen], ["q2", "q0"])

    def test_duplicate_json_key_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                self._read(tmp, '{"topics": [], "topics": [],'
                                ' "links": {}, "conditional": {}}')

    def test_topic_shape_boundaries(self):
        with tempfile.TemporaryDirectory() as tmp:
            for topics in ([[1, "t", [_exam_row(), _exam_row()]]],
                           [[21, "t", [_exam_row(), _exam_row()]]],
                           [[True, "t", [_exam_row(), _exam_row()]]],
                           [[2, "t", [_exam_row()]]],
                           [[2, "t", [_exam_row()] * 5]]):
                with self.subTest(topics=topics), \
                        self.assertRaises(ValueError):
                    self._read(tmp, _bank(topics=topics))

    def test_case_shape_guards(self):
        def bank_with(cases):
            row = ["(a)", "front", "back", cases]
            return _bank(topics=[[2, "t", [row, _exam_row("(b)")]]])

        good = _exam_row()[3]
        variants = [good[:2],                       # only two cases
                    [good[0], good[0], good[2]],    # duplicate case head
                    [[*c[:5]] for c in good],       # short case
                    [[c[0], "x", "x", "y", "d", "e"] for c in good],
                    [[c[0], " ", "b", "c", "d", "e"] for c in good],
                    [[c[0], 1, "b", "c", "d", "e"] for c in good]]
        with tempfile.TemporaryDirectory() as tmp:
            for cases in variants:
                with self.subTest(cases=cases), self.assertRaises(ValueError):
                    self._read(tmp, bank_with(cases))

    def test_link_guards(self):
        bad_links = [
            {"9618_x25_12_q1": [4, {"(a)": [272, 4]}]},       # bad session
            {"9618_s25_12_q0": [4, {"(a)": [272, 4]}]},       # q0
            {"9618_s25_12_q1": [0, {"(a)": [272, 1]}]},       # maximum 0
            {"9618_s25_12_q1": [76, {"(a)": [272, 1]}]},      # maximum 76
            {"9618_s25_12_q1": [True, {"(a)": [272, 1]}]},    # bool maximum
            {"9618_s25_12_q1": [4, {}]},                      # no parts
            {"9618_s25_12_q1": [4, {"(a)": [999, 4]}]},       # unknown skill
            {"9618_s25_12_q1": [4, {"(a)": [272, 0]}]},       # cap 0
            {"9618_s25_12_q1": [4, {"a": [272, 4]}]},         # bad part label
            {"9618_s25_12_q1": [3, {"(a)": [272, 2], "(b)": [273, 2]}]},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            for links in bad_links:
                with self.subTest(links=links), self.assertRaises(ValueError):
                    self._read(tmp, _bank(links=links))

    def test_empty_label_only_for_single_full_mark_part(self):
        with tempfile.TemporaryDirectory() as tmp:
            points, references, _ = self._read(
                tmp, _bank(links={"9618_s25_12_q1": [4, {"": [272, 4]}]}))
            self.assertEqual(references[0][1], None)
            for links in ({"9618_s25_12_q1": [4, {"": [272, 3]}]},
                          {"9618_s25_12_q1": [4, {"": [272, 2],
                                                  "(b)": [273, 2]}]}):
                with self.subTest(links=links), self.assertRaises(ValueError):
                    self._read(tmp, _bank(links=links))

    def test_variant_index_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            for indices in ([], [0, 0], [3], [-1], [True], "0", [0, 1, 2, 0]):
                links = {"9618_s25_12_q1": [2, {"(a)": [272, 2, indices]}]}
                with self.subTest(indices=indices), \
                        self.assertRaises(ValueError):
                    self._read(tmp, _bank(links=links))
            links = {"9618_s25_12_q1": [2, {"(a)": [272, 2, [0], [1]]}]}
            with self.assertRaises(ValueError):
                self._read(tmp, _bank(links=links))

    def test_conditional_guards(self):
        links = {"9618_s25_12_q1": [4, {"(a)": [272, 2]}]}
        bad = [
            {"9618_s25_12_q1": [5, {"(b)": [[273, 2]]}]},   # maximum differs
            {"9618_s25_12_q1": [4, {"(a)": [[273, 2]]}]},   # overlaps direct
            {"9618_s25_12_q1": [4, {"(b)": []}]},           # no candidates
            {"9618_s25_12_q1": [4, {"(b)": [[273, 2], [273, 2]]}]},
            {"9618_s25_12_q1": [4, {"(b)": [[273, 2], [272, 1]]}]},
            {"9618_s25_12_q1": [4, {"(b)": [[999, 2]]}]},   # unknown skill
            {"9618_s25_12_q1": [4, {"(b)": [[273, 3]]}]},   # total exceeds
        ]
        with tempfile.TemporaryDirectory() as tmp:
            for conditional in bad:
                with self.subTest(conditional=conditional), \
                        self.assertRaises(ValueError):
                    self._read(tmp, _bank(links=links,
                                          conditional=conditional))

    def test_conditional_valid_alternatives_accepted(self):
        bank = _bank(links={"9618_s25_12_q1": [4, {"(a)": [272, 2]}]},
                     conditional={"9618_s25_12_q1":
                                  [4, {"(b)": [[273, 2], [272, 2]]}]})
        with tempfile.TemporaryDirectory() as tmp:
            points, references, _ = self._read(tmp, bank)
        self.assertEqual(sorted(points), [272, 273])
        self.assertEqual(len(references), 1)  # conditional adds no reference

    def test_public_variants_unknown_question_is_empty(self):
        self.assertEqual(exam_points.variants("9618_s25_12_q99", "(a)"), ())
        self.assertEqual(exam_points.variants("nope", None), ())


def _rec(qid, score, max_marks=10, chapter=2, source="teacher"):
    return {"chapter": chapter, "question_id": qid, "score": score,
            "max_marks": max_marks, "source": source}


class LearningProgressSummary(unittest.TestCase):
    def test_invalid_records_filtered_not_counted(self):
        records = [_rec("ok", 5), _rec("bool", True), _rec("float", 5.0),
                   _rec("over", 11), _rec("neg", -1),
                   _rec("zero-max", 0, max_marks=0),
                   _rec("bool-max", 1, max_marks=True),
                   _rec("str", "5")]
        ch = _summary(records, 0)["chapters"][1]
        self.assertEqual(ch["attempted"], 1)
        self.assertEqual([e["question_id"] for e in ch["evidence"]], ["ok"])

    def test_records_outside_chapters_1_to_8_ignored(self):
        records = [_rec("a", 10, chapter=9), _rec("b", 10, chapter=0),
                   _rec("c", 10, chapter="2"), _rec("d", 10, chapter=None)]
        result = _summary(records, 0)
        self.assertEqual(result["attempted"], 0)
        self.assertEqual(result["percent"], 0)

    def test_equal_ratios_tie_break_by_question_id(self):
        records = [_rec("q9", 5), _rec("q1", 5), _rec("q5", 1, max_marks=2)]
        ch = _summary(records, 0)["chapters"][1]
        self.assertEqual([e["question_id"] for e in ch["evidence"]],
                         ["q1", "q5", "q9"])

    def test_passed_counts_all_candidates_not_only_counted_five(self):
        records = [_rec(f"q{i}", 10) for i in range(6)]
        ch = _summary(records, 0)["chapters"][1]
        self.assertEqual((ch["attempted"], ch["counted"], ch["passed"]),
                         (6, 5, 6))
        self.assertEqual(ch["percent"], 100)

    def test_exactly_eighty_percent_passes_just_below_does_not(self):
        records = [_rec("a", 4, max_marks=5), _rec("b", 79, max_marks=100)]
        ch = _summary(records, 0)["chapters"][1]
        self.assertEqual(ch["passed"], 1)

    def test_half_percent_rounds_up(self):
        # One 1/8 record: exam = (1/8)/5, percent = 2.5 -> 3.
        ch = _summary([_rec("a", 1, max_marks=8)], 0)["chapters"][1]
        self.assertEqual(ch["percent"], 3)
        self.assertEqual(ch["exam_percent"], 3)

    def test_overall_weights_all_eight_chapters_equally(self):
        records = [_rec(f"q{i}", 10) for i in range(5)]  # chapter 2 full
        result = _summary(records, 0)
        self.assertEqual(result["percent"], 13)  # 100/8 = 12.5 -> 13
        self.assertEqual(result["required"], 40)

    def test_teacher_ai_counts_cover_counted_evidence_only(self):
        records = [_rec(f"t{i}", 10, source="teacher") for i in range(5)]
        records.append(_rec("low-ai", 0, source="ai"))
        ch = _summary(records, 0)["chapters"][1]
        self.assertEqual((ch["teacher_count"], ch["ai_count"]), (5, 0))

    def test_warmups_only_weight_chapter_one(self):
        result = _summary([], 3)
        ch1, ch2 = result["chapters"][0], result["chapters"][1]
        self.assertEqual((ch1["warmup_passed"], ch1["warmup_required"],
                          ch1["warmup_weight"], ch1["exam_weight"]),
                         (3, 7, 20, 80))
        self.assertEqual((ch2["warmup_passed"], ch2["warmup_required"],
                          ch2["warmup_weight"], ch2["exam_weight"]),
                         (0, 0, 0, 100))
        self.assertEqual(result["warmup_passed"], 3)

    def test_empty_summary_shape(self):
        result = _summary([], 0)
        self.assertEqual([c["chapter"] for c in result["chapters"]],
                         list(range(1, 9)))
        self.assertEqual((result["attempted"], result["passed"],
                          result["percent"], result["pass_percent"]),
                         (0, 0, 0, 80))
        self.assertTrue(all(c["evidence"] == [] for c in result["chapters"]))


if __name__ == "__main__":
    unittest.main()
