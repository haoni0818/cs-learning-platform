"""Original 9618 Paper 1 practice. Keep the marking key on the server."""

from dataclasses import dataclass
import re


@dataclass(frozen=True)
class _Exercise:
    topic: str
    prompt: str
    unit: str
    expected: str
    hint: str
    explanation: str


_ITEMS = {
    "ch1-binary": _Exercise(
        "无符号二进制",
        "A sensor outputs the unsigned binary value 10110110. Write its denary value.",
        "denary", "182",
        "最右边一位的位权是 1，向左每移一位，位权就翻倍。只加上数字为 1 的位权。",
        "最高位也表示数值。128 + 32 + 16 + 4 + 2 = 182。",
    ),
    "ch1-denary": _Exercise(
        "八位二进制",
        "Write the denary number 77 as an unsigned 8-bit binary value. Include leading zeros.",
        "8 bits", "01001101",
        "从左到右写出 128、64、32 等位权。能从余数中减去该位权就填 1，否则填 0。",
        "77 = 64 + 8 + 4 + 1。最高位对应 128，所以要保留开头的 0，得到 01001101。",
    ),
    "ch1-hex": _Exercise(
        "十六进制",
        "A colour component is stored as 11011010. Write its value using two hexadecimal digits.",
        "hex", "DA",
        "将字节分成左右两组，每组四位。每组单独换算，十进制的 10 到 15 用 A 到 F 表示。",
        "1101 表示 13，对应 D。1010 表示 10，对应 A。保持原顺序得到 DA。",
    ),
    "ch1-signed": _Exercise(
        "二进制补码",
        "A temperature reading is stored as 11101001 in 8-bit two’s complement. "
        "Write the signed value in denary.",
        "denary", "-23",
        "八位补码中，最高位的位权是 −128，其余各位仍为正位权。先判断结果的正负。",
        "按位权求和，−128 + 64 + 32 + 8 + 1 = −23。",
    ),
    "ch1-depth": _Exercise(
        "位图色深",
        "An icon uses 40 different colours. What is the minimum number of bits per pixel "
        "needed to give every colour a distinct fixed-length code?",
        "bits/pixel", "6",
        "色深每增加一位，可表示的颜色数就翻倍。找出第一个能覆盖全部颜色的 2 的幂。",
        "5 位只有 32 种编码，6 位有 64 种。能覆盖 40 种颜色的最小色深为 6 位。",
    ),
    "ch1-bitmap": _Exercise(
        "位图存储量",
        "An uncompressed bitmap is 160 pixels wide and 96 pixels high. Each pixel uses 4 bits. "
        "Calculate the size of the pixel data in bytes. Ignore headers, palettes and padding.",
        "bytes", "7680",
        "先用宽乘高求像素总数，再乘每个像素的位数。最后检查题目要求的是位还是字节。",
        "160 × 96 × 4 = 61,440 位。每字节 8 位，因此像素数据占 7,680 字节。",
    ),
    "ch1-sound": _Exercise(
        "声音采样",
        "A 2-second stereo recording has two channels. Each channel is sampled at 8 kHz "
        "with 16 bits per sample. Calculate the uncompressed audio size in bytes. Ignore the header.",
        "bytes", "64000",
        "先把 kHz 换成 Hz。用每秒采样次数乘时长，分别计入两个声道，再将总位数换成字节。",
        "每个声道每秒采样 8,000 次。8,000 × 2 秒 × 2 声道 × 16 位 ÷ 8 = 64,000 字节。",
    ),
}


def exercises() -> list[dict[str, str]]:
    """Return fresh public records in teaching order, without marking data."""
    return [
        {"id": key, "topic": item.topic, "prompt": item.prompt, "unit": item.unit}
        for key, item in _ITEMS.items()
    ]


def _normalize(key: str, answer: str) -> str:
    if not isinstance(answer, str) or len(answer) > 48:
        raise ValueError("请用不超过 48 个字符的文本填写答案。")
    value = answer.strip(" \t")
    if key == "ch1-denary":
        if not re.fullmatch(r"[01]{4} ?[01]{4}", value):
            raise ValueError("请输入完整的 8 位二进制数，保留前导零。")
        return value.replace(" ", "")
    if key == "ch1-hex":
        if not re.fullmatch(r"[0-9A-Fa-f]{2}", value):
            raise ValueError("请输入两位十六进制数，使用 0–9 或 A–F。")
        return value.upper()
    value = value.replace("−", "-")
    if not re.fullmatch(r"[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)", value):
        raise ValueError("请输入十进制整数，不要附加单位或算式。")
    return str(int(value.replace(",", "")))


def grade(id: str, answer: str) -> dict[str, bool | str]:
    """Check a single answer locally. Invalid input is distinct from a wrong answer."""
    if not isinstance(id, str) or id not in _ITEMS:
        raise ValueError("找不到这道练习题。")
    item = _ITEMS[id]
    value = _normalize(id, answer)
    correct = value == item.expected
    hint = item.hint
    if id == "ch1-sound" and value == "32000":
        hint = "检查是否只算了一个声道。立体声的左右声道都要存储。"
    elif item.unit == "bytes" and value == str(8 * int(item.expected)):
        hint = "你算出了总位数。每个字节包含 8 位，请再换算一次。"
    return {"correct": correct, "feedback": item.explanation if correct else hint}
