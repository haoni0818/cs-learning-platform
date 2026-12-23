"""Solve each generated student-facing question from its text, without reading its key."""
from collections import defaultdict
from itertools import groupby
import math
import random
import re
import unittest

from daily_items import TOPICS, check, make
from starter_cards import CARDS


def _signed(byte):
    return int.from_bytes(bytes([byte]), byteorder="big", signed=True)


def _powers(count, binary, metric):
    factor = {"KiB": 2**10, "MiB": 2**20, "kB": 10**3, "MB": 10**6}
    return int(count) * (factor[binary] - factor[metric])


# Parse the numbers that learners actually see. Where possible use a different
# computation, e.g. Python's codecs for characters and signed bytes for arithmetic.
CASES = (
    (r"in (\d+) (KiB|MiB) than in \1 (kB|MB)", _powers),
    (r"Write denary (\d+) as an unsigned", lambda a: bin(int(a))[2:].zfill(8)),
    (r"binary byte ([01]{8})", lambda bits: bytes([int(bits,2)]).hex().upper()),
    (r"BCD\). Encode denary (\d\d)", lambda n: f"{int(n,16):08b}"),
    (r"Represent denary -(\d+) in 8-bit one's", lambda n: f"{~int(n) & 255:08b}"),
    (r"Represent denary -(\d+) in 8-bit two's",
     lambda n: f"{(-int(n)).to_bytes(1, 'big', signed=True)[0]:08b}"),
    (r"register holds ([01]{8})", lambda bits: _signed(int(bits,2))),
    (r"adder adds \+(\d+) and \+(\d+)", lambda a,b: _signed(int(a)+int(b))),
    (r"ASCII code for capital ([A-Z])", lambda c: bin(ord(c))[2:]),
    (r"lowercase letter has denary ASCII code (\d+)", lambda n: bytes([int(n)]).decode("ascii")),
    (r"only (\d+) ASCII letters .*? and (\d+) Chinese",
     lambda a,b: len(("X"*int(a)+"汉"*int(b)).encode("utf-8"))),
    (r"packs (\d+) 7-bit ASCII", lambda n: math.ceil(7*int(n)/8)),
    (r"represent (\d+) different colours", lambda n: math.ceil(math.log2(int(n)))),
    (r"vector file has a (\d+)-byte header and (\d+) circles.*?\((\d+) B each\)",
     lambda h,n,b: int(h)+sum(int(b)*3+3 for _ in range(int(n)))),
    (r"only a (\d+)-byte header and a packed, uncompressed (\d+) × (\d+) pixel bitmap at (\d+) bits",
     lambda h,w,t,d: int(h)+(int(w)*int(d)//8)*int(t)),
    (r"A (\d+)-byte file contains only a (\d+)-byte header and (\d+) × (\d+) uncompressed",
     lambda size,h,w,t: (int(size)-int(h))*8//int(w)//int(t)),
    (r"Each sound sample uses (\d+) bits", lambda n: 1 << int(n)),
    (r"each channel at (\d+) kHz for (\d+) ms", lambda rate,ms: int(rate)*1000*int(ms)//1000),
    (r"A recording has two channels and lasts (\d+) seconds.*?at (\d+) kHz, using (\d+) bits",
     lambda t,f,d: int(t)*int(f)*int(d)*250),
    (r"one channel and contains (\d+) bytes.*?at (\d+) kHz with (\d+) bits",
     lambda n,f,d: int(n)*8//(int(f)*1000*int(d))),
    (r"Encode the row ([BW]+)", lambda row: 2*len(list(groupby(row)))),
    (r"row has (\d+) identical pixels", lambda n: math.ceil(int(n)/15)),
    (r"A (\d+)-byte word occurs (\d+) times", lambda size,n: (int(size)-1)*int(n)-int(size)-1),
    (r"from (\d+) bytes to (\d+) bytes", lambda a,b: 100-int(b)*100//int(a)),
)


class DailyItemsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples = {topic:[make(topic, str(i)) for i in range(256)] for topic in TOPICS}

    def example(self, prefix, topic):
        return next(x for x in self.examples[topic] if x.prompt.startswith(prefix))

    def test_topic_order_and_reproducibility(self):
        self.assertEqual(TOPICS, tuple(dict.fromkeys(c["topic"] for c in CARDS)))
        self.assertEqual(len(TOPICS), 6)
        before = random.getstate()
        for topic in reversed(TOPICS):
            self.assertEqual(make(topic, "11"), self.examples[topic][11])
            self.assertEqual(make(topic, "第1轮"), make(topic, "第1轮"))
        self.assertEqual(before, random.getstate())
        for name, seed in (("未定义", "1"), ([], "1"), (TOPICS[0], None)):
            with self.assertRaises(ValueError):
                make(name, seed)

    def test_all_templates_from_visible_data(self):
        covered = set()
        for topic, items in self.examples.items():
            variants = defaultdict(set)
            for item in items:
                matches = [(pattern, fn(*m.groups())) for pattern, fn in CASES
                           if (m := re.search(pattern, item.prompt))]
                self.assertEqual(len(matches), 1, item.prompt)
                pattern, result = matches[0]
                self.assertEqual(item.answer, str(result), item.prompt)
                self.assertIs(check(item, item.answer), True)
                self.assertRegex(item.prompt, "[A-Za-z]")
                self.assertRegex(item.hint, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.hint, r"[\u4e00-\u9fff]")
                self.assertRegex(item.explanation, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.explanation, r"[\u4e00-\u9fff]")
                self.assertIn(item.answer, item.explanation)
                self.assertTrue(item.unit.strip())
                self.assertLessEqual(len(item.prompt), 230)
                self.assertLessEqual(len(item.answer), 12)
                variants[pattern].add(item.answer)
                covered.add(pattern)
            self.assertEqual(len(variants), 4, topic)
            self.assertTrue(all(len(answers) >= 3 for answers in variants.values()))
        self.assertEqual(len(covered), len(CASES))

    def test_binary_width_bcd_and_hex(self):
        bits = self.example("A display", TOPICS[0])
        self.assertTrue(check(bits, "0b" + bits.answer[:4]+" "+bits.answer[4:]))
        value = int(re.search(r"Encode denary (\d+)", bits.prompt)[1])
        self.assertFalse(check(bits, f"{value:08b}"))  # denary converted as a whole
        seven = self.example("Capital", TOPICS[2])
        for item in (bits, seven):
            for bad in (item.answer[1:], "0"+item.answer, item.answer[:-1]+"2"):
                with self.assertRaises(ValueError):
                    check(item, bad)
        hx = self.example("Convert", TOPICS[0])
        self.assertTrue(check(hx, " 0x"+hx.answer.lower()+" "))
        for bad in ("G1", "A", "0"+hx.answer, "0xfff", "F-"):
            with self.assertRaises(ValueError):
                check(hx, bad)

    def test_signs_and_common_mistakes(self):
        item = self.example("An 8-bit two's complement adder", TOPICS[1])
        self.assertTrue(check(item, item.answer.replace("-", "−")))
        self.assertFalse(check(item, str(int(item.answer)+256)))  # unbounded sum
        for item in self.examples[TOPICS[1]]:
            if item.prompt.startswith("Represent"):
                n = int(re.search(r"-(\d+)", item.prompt)[1])
                other = 256-n if "one's" in item.prompt else 255-n
                self.assertFalse(check(item, f"{other:08b}"))
        letter = self.example("Lowercase", TOPICS[2])
        self.assertFalse(check(letter, letter.answer.upper()))
        with self.assertRaises(ValueError):
            check(letter, "ab")
        stereo = self.example("A recording has two channels", TOPICS[4])
        self.assertFalse(check(stereo, str(int(stereo.answer)//2)))  # only one channel
        self.assertFalse(check(stereo, str(int(stereo.answer)*8)))   # bits instead of bytes
        self.assertTrue(check(stereo, f"+0{stereo.answer}.00"))
        self.assertTrue(check(stereo, f"{int(stereo.answer):,}"))
        self.assertTrue(check(stereo, f"{int(stereo.answer):,}".replace(",", "\u202f")))
        percent = self.example("Compression", TOPICS[5])
        self.assertTrue(check(percent, percent.answer+"％"))
        self.assertFalse(check(percent, str(int(percent.answer)+1)))

    def test_integer_boundaries(self):
        palette = [int(re.search(r"represent (\d+)", item.prompt)[1]) for item in self.examples[TOPICS[3]]
                   if item.prompt.startswith("A bitmap")]
        self.assertTrue(any(n.bit_count()==1 for n in palette))
        self.assertTrue(any((n-1).bit_count()==1 for n in palette))
        runs = [int(re.search(r"has (\d+)", item.prompt)[1]) for item in self.examples[TOPICS[5]]
                if item.prompt.startswith("A row")]
        self.assertTrue(any(n%15 == 0 for n in runs))
        self.assertTrue(any(n%15 != 0 for n in runs))

    def test_reject_malformed_and_free_text(self):
        for topic, items in self.examples.items():
            for item in items[:20]:
                for raw in (None, True, 1, "", "   ", "0"*33, "1\n", "²", "NaN", "2+2", "1e2",
                            "10/8", "2.1", "3,21", "2 3", "6 MB", "<b>1</b>", "hello", "\x00"):
                    with self.assertRaises(ValueError, msg=topic):
                        check(item, raw)
        with self.assertRaises(ValueError):
            check(self.example("A file", TOPICS[3]), "50%")
