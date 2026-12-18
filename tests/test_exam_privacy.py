"""Synthetic record declarations and unrelated identifier checks."""
import unittest

from exam_privacy import ensure_exam_answer
from openai_responses import SensitiveText, ensure_deidentified, screen_local_names


QUESTION = "9618_w21_22_q3"
DECL = "DECLARE StudentID : STRING"


class ExamPrivacyTests(unittest.TestCase):
    def test_literal_declaration_keeps_the_original_source(self):
        for line in (DECL, "  declare STUDENTID:string.", "\tDECLARE\tStudentID : STRING  "):
            for sep in ("\n", "\r\n"):
                text = sep.join(["(a)(i) TYPE Student", line, "ENDTYPE", "(b)", line])
                with self.subTest(line=line, sep=sep):
                    self.assertIs(ensure_exam_answer(text, QUESTION), text)
                    with self.assertRaises(SensitiveText):
                        ensure_deidentified(text)
        self.assertIs(ensure_exam_answer(DECL, QUESTION), DECL)

    def test_exception_is_bound_to_one_exercise(self):
        for qid in ("demo", QUESTION + "0", "9618_w21_22_q4", None):
            with self.subTest(qid=qid), self.assertRaises(SensitiveText):
                ensure_exam_answer(DECL, qid)

    def test_only_the_exact_non_value_syntax_is_allowed(self):
        for line in (
            "StudentID : STRING", "my " + DECL, "DECLARE StudentID : X000",
            "DECLARE StudentID = STRING", 'DECLARE StudentID : "STRING"',
            "DECLARE StudentID # STRING", "DECLARE StudentID :\nSTRING",
            DECL + " = 12345", DECL + " // X000", DECL + "X", DECL + ".test",
            DECL.replace(":", "："), DECL.replace("STRING", "ＳＴＲＩＮＧ"),
            DECL.replace("STRING", "STR\u200bING"), DECL + "\x00", None,
        ):
            with self.subTest(line=line), self.assertRaises(SensitiveText):
                ensure_exam_answer(line, QUESTION)

    def test_private_data_elsewhere_still_blocks_the_whole_answer(self):
        for item in (
            "StudentID: X000", "Student ID = 98765", "student_number: 123",
            "student name: Test", "phone number: primary key", "my name is Test",
            "person@example.invalid", "学号：12345", "555-000-1234", "我叫测试",
            "StudentID :\n" + DECL, "a\u200bb", "sk-EXAMPLE00000000",
        ):
            for text in (DECL + "\n" + item, item + "\r\n" + DECL):
                with self.subTest(item=item), self.assertRaises(SensitiveText):
                    ensure_exam_answer(text, QUESTION)

    def test_roster_check_still_sees_exact_text(self):
        text = DECL + "\nExample\tStudent"
        with self.assertRaises(SensitiveText):
            screen_local_names(ensure_exam_answer(text, QUESTION), ["Example Student"])
