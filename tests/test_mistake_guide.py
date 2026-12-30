"""Checks for optional first-error coaching. No generated distractors are public."""
from random import Random
import unittest

import daily_items as items
import daily_quick
import mistake_guide as guide
from scripts.guest_number_variants import EXTRA


class Misconceptions(unittest.TestCase):
    def test_saving_before_dictionary_is_larger_than_the_net_saving(self):
        # Six copies of a seven-byte word become six one-byte codes.
        # The apparent 36-byte saving still owes 8 bytes for the dictionary.
        q = daily_quick._compression(Random(0), 2)
        self.assertEqual(q.answer, str(36 - 8))
        code = guide.identify(q, "36")
        self.assertEqual(code, "dict_omitted")
        detail = guide.public(code)["guide"]
        self.assertIn("Subtract", detail["tip"])
        self.assertEqual(detail["options"][detail["key"]], "Dictionary and all replacement codes")

    def test_run_packing_asks_for_the_minimum_and_makes_exact_fits_clear(self):
        for code in ("run_remainder", "run_extra", "run_pixel"):
            detail = guide.public(code)["guide"]
            self.assertIn("minimum", detail["prompt"])
            self.assertEqual(detail["options"][detail["key"]], "Two")

    def test_feedback_describes_matches_without_claiming_a_students_reasoning(self):
        for code in guide._RULES:
            tip = guide.public(code)["guide"]["tip"]
            self.assertNotRegex(tip, r"(?i)\b(?:you (?:forgot|assumed|misread|used|thought|ignored|counted)|this (?:assumes|treats|counts|stores|combines))\b", code)

    def test_every_rule_and_every_question_is_reachable(self):
        remaining=set(guide._RULES)
        groups=set()
        server=(items.make(topic,str(seed)) for topic in items.TOPICS for seed in range(2048))
        guest=(item for extra in EXTRA.values() for item in extra)
        for bank in (server,guest):
            for item in bank:
                self.assertIsNone(guide.identify(item,item.answer))
                for code,value in item._mistakes:
                    if code in remaining and guide.identify(item,value)==code:
                        remaining.remove(code)
                        groups.add(guide._RULES[code][0])
                        detail=guide.public(code)["guide"]
                        self.assertEqual(len(set(detail["options"])),2)
                        self.assertIn(detail["key"],(0,1))
                        self.assertEqual(set(detail),{"title","tip","code","prompt","options","key","why"})
                        self.assertTrue(detail["tip"] and detail["why"] and detail["prompt"])
                        self.assertNotIn(code,repr(item))
            if bank is server:
                self.assertLessEqual(remaining,{"kib_unchanged","kib_divide_eight","raw_pixel_count",
                                                "raw_bitmap_bytes","raw_bitmap_bits"})
        self.assertFalse(remaining)
        self.assertEqual(groups,set(guide._CHECKS))
        for value in ("stale",None,""):
            self.assertEqual(guide.public(value),{})

    def test_keyboard_formats_and_no_guessing(self):
        item=items._numbers(Random(8),0)
        self.assertEqual(guide.identify(item,"０.０"),"same_prefix")
        value=int(dict(item._mistakes)["binary_total"])
        self.assertEqual(guide.identify(item,f"{value:,}"),"binary_total")
        for raw in ("0 bytes","0+0",None,"²","0"*33,"0 00",str(value+1)):
            self.assertIsNone(guide.identify(item,raw))
        item=items._numbers(Random(83),3)
        bits=dict(item._mistakes)["whole_bcd"]
        self.assertEqual(guide.identify(item,"0b"+bits[:4]+" "+bits[4:]),"whole_bcd")
        item=items._characters(Random(8),1)
        self.assertIsNone(guide.identify(item,item.answer))
        self.assertEqual(guide.identify(item,item.answer.upper()),"ascii_upper")

    def test_stereo_missing_depth_and_repeated_conversion_can_collide(self):
        seen=set()
        for i in range(45):
            item=items._audio(Random(i),2)
            size=int(item.answer)
            depth=int(item.prompt.split("using ")[1].split()[0])
            seen.add(depth)
            self.assertEqual(guide.identify(item,str(size//1000)),"rate_khz")
            self.assertEqual(guide.identify(item,str(size//depth)),None if depth==8 else "no_depth")
            self.assertEqual(guide.identify(item,str(size//8)),None if depth==8 else "divide_twice")
        self.assertEqual(seen,{8,16,24})
