"""Content checks for the original 9618 systems decks, independent of the web app."""
from ipaddress import IPv4Address, IPv4Network
from itertools import combinations, product
from urllib.parse import urlsplit
import re
import unittest

from card_prompts import catalog
from cards_systems import CARDS


# Keep a subject-specific answer cue for every persistent slot. The tests
# below also recompute worked values rather than relying on these cues.
CUES = {
    "02-01": ("covers a small area", "between branches is part of a WAN", "C → B → A", "WLAN"),
    "02-02": ("No dedicated file server", "Client–server", "thin client", "thick client"),
    "02-03": ("destination MAC", "star", "counting every link twice", "same link"),
    "02-04": ("source MAC", "WAP", "next hop", "bridge"),
    "02-05": ("radio waves", "electrical interference", "return path", "line of sight"),
    "02-06": ("listens for another transmission", "Propagation takes time", "backoff", "Full duplex"),
    "02-07": ("128 bits", "NAT", "AND", "broadcast address"),
    "02-08": ("private cloud", "release it", "instance-hours", "Version history"),
    "02-09": ("The Web", "DNS resolves", "HTML", "TTL"),
    "03-01": ("performs specific tasks", "microcontroller", "real-time system", "Firmware"),
    "03-02": ("actuator", "temperature sensor", "Scale the voltage", "on/off output"),
    "03-03": ("change the process", "monitoring", "previous state", "feedback"),
    "03-04": ("Volatile memory", "ROM", "samples", "non-volatile"),
    "03-05": ("capacitors", "cost per bit", "Each read", "volatile"),
    "03-06": ("magnetised", "tolerates shocks", "MiB free", "secondary storage"),
    "03-07": ("touch sensor", "Pressure", "voltage gradient", "identifier"),
    "03-08": ("at its own rate", "before playback", "net rate", "Pause transmission"),
    "03-09": ("XOR", "NOR", "NOT X", "disproves the claim"),
    "03-10": ("A OR (NOT B)", "A AND (D OR W)", "P = A XOR B", "A = 0 and B = 0"),
    "03-11": ("combinations", "NOT A", "P = ", "Row 111 is wrong"),
    "03-12": ("(NOT A) AND B AND (NOT C)", "NOR", "(NOT A) AND C", "describes OR"),
    "04-01": ("same main memory", "control bus", "each for one byte", "decodes"),
    "04-02": ("memory address", "zero flag", "MAR = 42", "next instruction to fetch"),
    "04-03": ("MAR", "control unit", "CIR ← MDR", "PC ← 80"),
    "04-04": ("polling", "ISR", "flags", "priority"),
    "04-05": ("hit rate", "parallel", "clock cycles", "bus"),
    "04-06": ("supply power", "digital video and audio", "decimal units", "active HDMI-to-VGA adapter"),
    "04-07": ("opcode", "symbol table", "Pass two", "undefined symbol"),
    "04-08": ("Immediate addressing", "indirect addressing", "indexed addressing", "Relative addressing"),
    "04-09": ("copies", "ASCII", "unequal comparisons", "SUB #50"),
    "04-10": ("one place left", "AND B00001000", "XOR", "arithmetic shift"),
}
NUMBER_WORDS = ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight")

ROWS = {row["id"][3:]: row for row in CARDS}


def answer(key):
    return ROWS[key]["back"]


def column(fn, width):
    return " ".join(str(int(fn(*bits))) for bits in product((0, 1), repeat=width))


class SystemsDeck(unittest.TestCase):
    def test_independent_slots_topics_and_answers(self):
        expected = {}
        for chapter, count in ((2, 9), (3, 12), (4, 10)):
            topics = [t["topic"] for t in catalog() if t["chapter"] == chapter]
            self.assertEqual(len(topics), count)
            for pos, topic in enumerate(topics, 1):
                prefix = f"{chapter:02d}-{pos:02d}"
                for slot in range(1, 5):
                    expected[f"{prefix}-{slot}"] = topic
        self.assertEqual(len(CARDS), 124)
        self.assertEqual(list(ROWS), list(expected))
        self.assertEqual(set(CUES), {key[:-2] for key in expected})
        for key, row in ROWS.items():
            with self.subTest(key=key):
                self.assertEqual(set(row), {"id", "topic", "front", "back"})
                self.assertEqual(row["id"], "as-" + key)
                self.assertEqual(row["topic"], expected[key])
                self.assertIn(CUES[key[:-2]][int(key[-1])-1], row["back"])
                self.assertRegex(row["front"], "[A-Za-z]")
                self.assertNotRegex(row["front"], "[一-龥]")
                self.assertRegex(row["back"], r"[A-Za-z]{2,}")
                self.assertNotRegex(row["back"], r"[\u4e00-\u9fff]")
                for field, max_len in (("front", 180), ("back", 200)):
                    text = row[field]
                    self.assertTrue(text.isprintable() and text.strip() == text)
                    self.assertLessEqual(len(text), max_len)
        for field in ("front", "back"):
            self.assertEqual(len({c[field].casefold() for c in CARDS}), len(CARDS))

    def test_communication(self):
        links = set(combinations(range(6), 2))
        extra = set(combinations(range(7), 2)) - links
        self.assertIn(f"{len(links)} links", answer("02-03-3"))
        self.assertIn(f"{NUMBER_WORDS[len(extra)]} additional links", answer("02-03-3"))
        for trips in (1, 2):
            self.assertIn(f"{trips * 72000 * 1000 // 300000} ms", answer("02-05-3"))
        self.assertTrue(IPv4Address("192.168.4.23").is_private)
        networks = {IPv4Network(a + "/26", strict=False) for a in ("192.168.6.70", "192.168.6.120")}
        self.assertEqual(len(networks), 1)
        net = networks.pop()
        for value in (net.network_address, net.netmask):
            self.assertIn(str(value), answer("02-07-3"))
        branch = IPv4Network("10.2.1.64/27")
        hosts = list(branch.hosts())
        self.assertEqual(str(branch.broadcast_address), "10.2.1.95")
        self.assertIn(f"{hosts[0]} to {hosts[-1]}", answer("02-07-4"))
        self.assertIn(f"${12 * 5 * 40 // 100 + 8}.", answer("02-08-3"))
        url = urlsplit("https://learn.example.org/notes/logic.html")
        for piece in (url.hostname, url.path):
            self.assertIn(piece, ROWS["02-09-2"]["front"])
            self.assertIn(piece, answer("02-09-2"))

    def test_hardware_and_units(self):
        self.assertIn(f"{0.8/2:g} s", answer("03-01-3"))
        code = round(3/5 * (2**8-1))
        self.assertIn(f"{code}, or {code:08b}", answer("03-02-3"))
        states, on = [], False
        for temperature in (17, 19, 22, 20):
            on = temperature < 18 or (on and temperature <= 21)
            states.append("on" if on else "off")
        self.assertIn(", ".join(states).capitalize(), answer("03-03-3"))
        self.assertIn(f"{(64-20)*1024//8:,} samples", answer("03-04-3"))
        self.assertIn(f"{(50-2)*100/1000:g} μs", answer("03-05-3"))
        self.assertIn(f"{32*1024-12*45*60} MiB", answer("03-06-3"))
        self.assertIn(f"{24//(10-4)} seconds", answer("03-08-3"))

    def test_boolean_functions_and_counterexamples(self):
        self.assertNotEqual(1 ^ 1, 1 | 1)
        self.assertEqual(column(lambda a: not (a and a), 1), "1 0")
        self.assertIn("NAND gives 1", answer("03-09-4"))
        self.assertIn("NOR gives 0", answer("03-09-4"))
        self.assertIn(f"Y = {(1 ^ 0) & (not 0)}", answer("03-10-3"))
        a, b = 0, 0
        self.assertNotEqual(not (a and b), (not a) and b)
        self.assertIn(f"{2**3} combinations", answer("03-11-1"))
        self.assertIn(column(lambda a, b: not a or b, 2), answer("03-11-2"))
        self.assertIn(column(lambda a, b, c: b ^ c, 3), answer("03-11-3"))
        self.assertIn(column(lambda a, b, c: a & (b ^ c), 3), answer("03-11-3"))
        self.assertEqual([((1 | 1) ^ c) for c in (0, 1)], [1, 0])
        self.assertEqual(column(lambda a, b, c: not a and b and not c, 3).split().index("1"), 0b010)
        self.assertEqual(column(lambda a, b: not (a or b), 2), "1 0 0 0")
        entries = column(lambda a, b, c: not a and c, 3).split()
        self.assertEqual([f"{i:03b}" for i, v in enumerate(entries) if v == "1"], ["001", "011"])
        self.assertIn(column(lambda a, b: a ^ b, 2), answer("03-12-4"))
        self.assertIn(column(lambda a, b: a | b, 2), answer("03-12-4"))

    def test_processor(self):
        self.assertIn(f"{2**20:,} bytes", answer("04-01-3"))
        self.assertIn(f"PC ← PC + 1 ({120+1})", answer("04-03-3"))
        self.assertIn(f"{400_000_000*3/2_400_000_000:g} s", answer("04-05-3"))
        self.assertIn(f"{NUMBER_WORDS[256//32]} full transfers on a 32-bit bus and {NUMBER_WORDS[256//64]} on a 64-bit bus", answer("04-05-4"))
        self.assertIn(f"{int(2.4*1000/40)} s", answer("04-06-3"))
        self.assertIn(f"DONE at {40+3}", answer("04-07-3"))
        memory = {30: 44, 44: 7, 70: 20, 73: 51, 74: 88}
        self.assertIn(f"M[30] = {memory[30]}", answer("04-08-2"))
        self.assertIn(f"M[{memory[30]}] = {memory[memory[30]]} into ACC", answer("04-08-2"))
        self.assertIn(f"M[{70+3}] into ACC, giving {memory[70+3]}", answer("04-08-3"))
        self.assertIn(f"target is address {105-6}", answer("04-08-4"))
        self.assertIn(f"display shows {chr(ord('A')+1)}", answer("04-09-2"))
        acc = 3
        jumps = 0
        while True:
            acc -= 1
            if acc == 0:
                break
            jumps += 1
        self.assertIn(f"{NUMBER_WORDS[jumps].capitalize()} jumps are taken and ACC ends at {acc}", answer("04-09-3"))
        self.assertIn(f"12 − 7 = {12-7}", answer("04-09-4"))
        self.assertIn("jumps to MATCH", answer("04-09-4"))

    def test_eight_bit_operations(self):
        original = 0b10101100
        self.assertIn(f"gives {original & (1<<3):08b}", answer("04-10-2"))
        self.assertIn(f"result is {original | (1<<1):08b}", answer("04-10-2"))
        shifted = 0b10110110 << 2 & 255
        self.assertIn(f"giving {shifted:08b}", answer("04-10-3"))
        self.assertIn(f"four low bits, giving {shifted ^ 15:08b}", answer("04-10-3"))
        value = 0b10010101
        logical = value >> 2
        arithmetic = ((value - 256) >> 2) & 255
        cyclic = ((value << 6) | (value >> 2)) & 255
        self.assertEqual(re.findall("[01]{8}", answer("04-10-4")),
                         [f"{n:08b}" for n in (logical, arithmetic, cyclic)])
