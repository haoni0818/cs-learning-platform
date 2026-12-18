"""Verify the reusable deck contract and independently check the worked examples."""
import re
import unittest
from itertools import groupby

from starter_cards import CARDS


class StarterCardsTest(unittest.TestCase):
    def test_stable_ids_and_bilingual_text(self):
        self.assertEqual([c["id"] for c in CARDS], [f"ch1-{i:02d}" for i in range(1, 25)])
        self.assertEqual(len({c["front"] for c in CARDS}), len(CARDS))
        self.assertEqual({c["topic"] for c in CARDS}, {
            "数制与单位", "补码运算", "字符编码", "图像表示", "声音采样", "数据压缩",
        })
        for card in CARDS:
            self.assertEqual(set(card), {"id", "topic", "front", "back"})
            self.assertRegex(card["front"], "[A-Za-z]")
            self.assertRegex(card["back"], "[一-龥]")
            for value in card.values():
                self.assertTrue(value.strip() == value and value.isprintable())
                self.assertLessEqual(len(value), 100)

    def test_number_examples(self):
        back = {c["id"]: c["back"] for c in CARDS}
        self.assertIn(f"{2 * (2**20 - 10**6):,}", back["ch1-01"])
        self.assertIn(f"{46:08b}", back["ch1-02"])
        self.assertIn(f"{int('10101101', 2):02X}", back["ch1-03"])
        self.assertIn(" ".join(f"{int(d):04b}" for d in "58"), back["ch1-04"])
        self.assertIn(f"{58:08b}", back["ch1-04"])
        self.assertIn(f"{255 ^ 13:08b}", back["ch1-05"])
        self.assertIn(f"{(-13) % 256:08b}", back["ch1-05"])
        self.assertEqual(int.from_bytes(bytes([128]), signed=True), -128)
        self.assertIn("−128", back["ch1-06"])
        self.assertIn(f"{(23 - 34) % 256:08b}", back["ch1-07"])
        total = int("01111110", 2) + int("00000011", 2)
        self.assertGreater(total, 127)
        self.assertIn(f"{total:08b}", back["ch1-08"])
        self.assertIn(f"{ord('S'):07b}", back["ch1-09"])
        self.assertIn(f"“中”占 {len('中'.encode('utf-8'))} 字节", back["ch1-11"])

    def test_storage_examples(self):
        back = {c["id"]: c["back"] for c in CARDS}
        self.assertIn(f"{(257 - 1).bit_length()} 位", back["ch1-12"])
        self.assertIn(f"{128 * 96 * 8 // 8 + 64:,} 字节", back["ch1-13"])
        self.assertIn(f"{2**16:,}", back["ch1-19"])
        self.assertIn(f"{4 * 24000 * 2 * 16 // 8:,} 字节", back["ch1-20"])
        raw = re.search(r"[BW]{5,}", CARDS[21]["front"])[0]
        encoded = [f"({len(list(run))},{value})" for value, run in groupby(raw)]
        self.assertIn(" ".join(encoded), back["ch1-22"])
        self.assertIn(f"{2 * len(encoded)} 字节", back["ch1-22"])
        self.assertIn(f"{2 * len(list(groupby('BW' * 4)))} 字节", back["ch1-23"])
