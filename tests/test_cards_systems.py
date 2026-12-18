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
    "02-01": ("覆盖", "跨城", "C→B→A", "WLAN"),
    "02-02": ("peer-to-peer", "client-server", "thin client", "thick client"),
    "02-03": ("目的 MAC", "star", "两次", "唯一链路"),
    "02-04": ("源 MAC", "WAP", "下一跳", "bridge"),
    "02-05": ("radio waves", "电磁干扰", "往返", "line of sight"),
    "02-06": ("carrier sense", "propagation delay", "backoff", "full-duplex"),
    "02-07": ("128 位", "NAT", "AND", "广播地址"),
    "02-08": ("private cloud", "释放资源", "实例小时", "version history"),
    "02-09": ("WWW", "主机名", "HTML", "TTL"),
    "03-01": ("embedded system", "微控制器", "real-time system", "固件"),
    "03-02": ("执行器", "温度传感器", "模数转换器", "开关量"),
    "03-03": ("被控过程", "monitoring", "状态", "反馈"),
    "03-04": ("易失性", "ROM", "样本", "非易失性"),
    "03-05": ("电容", "每位成本", "读取", "易失性"),
    "03-06": ("磁化", "耐震", "还剩", "辅助存储"),
    "03-07": ("触摸层", "压力", "电压梯度", "标识符"),
    "03-08": ("速度差", "预存数据", "净增加", "暂停发送"),
    "03-09": ("异或", "NOR", "NOT X", "反例"),
    "03-10": ("A OR (NOT B)", "A AND (D OR W)", "P = A XOR B", "A = 0、B = 0"),
    "03-11": ("输入组合", "NOT A", "P 为", "错误的是 111"),
    "03-12": ("(NOT A) AND B AND (NOT C)", "NOR", "(NOT A) AND C", "对应 OR 门"),
    "04-01": ("同一主存", "控制总线", "每个地址", "译码"),
    "04-02": ("主存地址", "zero flag", "MAR = 42", "下一条待取指令"),
    "04-03": ("MAR", "CU", "CIR ← MDR", "PC ← 80"),
    "04-04": ("polling", "ISR", "状态标志", "优先级"),
    "04-05": ("命中率", "并行处理", "总周期数", "总线"),
    "04-06": ("供电", "数字视频和音频", "十进制单位", "有源转换器"),
    "04-07": ("操作码", "符号表", "第二遍", "undefined symbol"),
    "04-08": ("立即寻址", "间接寻址", "变址寻址", "相对寻址"),
    "04-09": ("复制", "ASCII", "不相等", "SUB #50"),
    "04-10": ("左移", "AND B00001000", "异或", "算术右移"),
}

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
                self.assertRegex(row["back"], "[一-龥]")
                for field, max_len in (("front", 180), ("back", 200)):
                    text = row[field]
                    self.assertTrue(text.isprintable() and text.strip() == text)
                    self.assertLessEqual(len(text), max_len)
        for field in ("front", "back"):
            self.assertEqual(len({c[field].casefold() for c in CARDS}), len(CARDS))

    def test_communication(self):
        links = set(combinations(range(6), 2))
        extra = set(combinations(range(7), 2)) - links
        self.assertIn(f"{len(links)} 条", answer("02-03-3"))
        self.assertIn(f"再加 {len(extra)} 条", answer("02-03-3"))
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
        self.assertIn(f"{hosts[0]} 至 {hosts[-1]}", answer("02-07-4"))
        self.assertIn(f"${12 * 5 * 40 // 100 + 8}。", answer("02-08-3"))
        url = urlsplit("https://learn.example.org/notes/logic.html")
        for piece in (url.hostname, url.path):
            self.assertIn(piece, ROWS["02-09-2"]["front"])
            self.assertIn(piece, answer("02-09-2"))

    def test_hardware_and_units(self):
        self.assertIn(f"{0.8/2:g} s", answer("03-01-3"))
        code = round(3/5 * (2**8-1))
        self.assertIn(f"{code}，即 {code:08b}", answer("03-02-3"))
        states, on = [], False
        for temperature in (17, 19, 22, 20):
            on = temperature < 18 or (on and temperature <= 21)
            states.append("开" if on else "关")
        self.assertIn("、".join(states), answer("03-03-3"))
        self.assertIn(f"{(64-20)*1024//8} 个样本", answer("03-04-3"))
        self.assertIn(f"{(50-2)*100/1000:g} μs", answer("03-05-3"))
        self.assertIn(f"{32*1024-12*45*60} MiB", answer("03-06-3"))
        self.assertIn(f"{24//(10-4)} 秒", answer("03-08-3"))

    def test_boolean_functions_and_counterexamples(self):
        self.assertNotEqual(1 ^ 1, 1 | 1)
        self.assertEqual(column(lambda a: not (a and a), 1), "1 0")
        self.assertIn("NAND = 1", answer("03-09-4"))
        self.assertIn("NOR = 0", answer("03-09-4"))
        self.assertIn(f"Y = {(1 ^ 0) & (not 0)}", answer("03-10-3"))
        a, b = 0, 0
        self.assertNotEqual(not (a and b), (not a) and b)
        self.assertIn(f"{2**3} 行", answer("03-11-1"))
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
        self.assertIn(f"{2**20:,} 字节", answer("04-01-3"))
        self.assertIn(f"PC ← PC + 1 得 {120+1}", answer("04-03-3"))
        self.assertIn(f"{400_000_000*3/2_400_000_000:g} s", answer("04-05-3"))
        self.assertIn(f"{256//32} 次降到 {256//64} 次", answer("04-05-4"))
        self.assertIn(f"{int(2.4*1000/40)} s", answer("04-06-3"))
        self.assertIn(f"DONE 对应到地址 {40+3}", answer("04-07-3"))
        memory = {30: 44, 44: 7, 70: 20, 73: 51, 74: 88}
        self.assertIn(f"M[30] = {memory[30]}", answer("04-08-2"))
        self.assertIn(f"ACC = {memory[memory[30]]}", answer("04-08-2"))
        self.assertIn(f"ACC = {memory[70+3]}", answer("04-08-3"))
        self.assertIn(f"目标地址为 {105-6}", answer("04-08-4"))
        self.assertIn(f"显示字符 {chr(ord('A')+1)}", answer("04-09-2"))
        acc = 3
        jumps = 0
        while True:
            acc -= 1
            if acc == 0:
                break
            jumps += 1
        self.assertIn(f"实际跳回 {jumps} 次，最终 ACC = {acc}", answer("04-09-3"))
        self.assertIn(f"12 − 7 = {12-7}", answer("04-09-4"))
        self.assertIn("跳到 MATCH", answer("04-09-4"))

    def test_eight_bit_operations(self):
        original = 0b10101100
        self.assertIn(f"结果 {original & (1<<3):08b}", answer("04-10-2"))
        self.assertIn(f"得到 {original | (1<<1):08b}", answer("04-10-2"))
        shifted = 0b10110110 << 2 & 255
        self.assertIn(f"得到 {shifted:08b}", answer("04-10-3"))
        self.assertIn(f"最终为 {shifted ^ 15:08b}", answer("04-10-3"))
        value = 0b10010101
        logical = value >> 2
        arithmetic = ((value - 256) >> 2) & 255
        cyclic = ((value << 6) | (value >> 2)) & 255
        self.assertEqual(re.findall("[01]{8}", answer("04-10-4")),
                         [f"{n:08b}" for n in (logical, arithmetic, cyclic)])
