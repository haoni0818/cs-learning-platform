"""Checks for optional first-error coaching. No generated distractors are public."""
from random import Random
import unittest

import daily_items as items
import mistake_guide as guide


class Misconceptions(unittest.TestCase):
    def test_every_rule_and_every_question_is_reachable(self):
        remaining=set(guide._RULES)
        groups=set()
        for topic in items.TOPICS:
            for seed in range(2048):
                item=items.make(topic,str(seed))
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
