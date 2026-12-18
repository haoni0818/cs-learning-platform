"""Original, reproducible transfer questions for individual paper self-checks.

Version 1 is keyed by the checked field, not its index in DRILLS. Keep the
generator and seed convention stable so a prior review can be reconstructed.
Only public question fields may leave the server.
"""
import re
from random import Random

import daily_items
from daily_items import Item
from paper_drills import DRILLS


def _kibi(r):
    count = r.randint(4, 96)
    size = 1024 * count
    return Item(
        f"A data block is exactly {count} KiB. How many bytes does it contain?", "bytes",
        "KiB 中的 i 表示使用二进制前缀。先写出 1 KiB 的字节数。",
        f"1 KiB 有 2¹⁰ = 1024 字节。{count} × 1024 = {size:,} 字节。乘 1000 则是 kB 的换算。",
        str(size))


def _bcd(r):
    digits = str(r.randint(100, 999))
    groups = [f"{int(d):04b}" for d in digits]
    pairs = "、".join(f"{group} 对应 {d}" for group, d in zip(groups, digits))
    return Item(
        f"A counter stores {''.join(groups)} in 8421 BCD. What denary number is displayed?",
        "denary", "从左到右，每四位只管一个十进制数字。",
        f"{pairs}。按百位、十位、个位依次读出 {digits}。", digits)


def _binary12(r):
    n = r.randint(130, 2047)
    bits = f"{n:012b}"
    weights = " + ".join(str(1 << i) for i in range(11, -1, -1) if n & (1 << i))
    return Item(
        f"A sensor reports the denary value {n}. Write its unsigned 12-bit binary representation.",
        "12 bits", "从最高位开始，能减去当前位权就写 1，否则写 0。左边的零也计入 12 位。",
        f"{n} = {weights}。让这些位权对应的位为 1，补齐 12 位得到 {bits}。", bits, "binary")


def _read_signed(r, negative):
    low = r.randrange(1, 2048)
    high = 2048 if negative else 0
    value = low - high
    raw = high + low
    weights = " + ".join(str(1 << i) for i in range(10, -1, -1) if low & (1 << i))
    work = (f"最高位为 1，位权是 −2048。低 11 位之和为 {low}，所以 −2048 + {low} = {value}。"
            if negative else f"最高位为 0，负位权没有贡献。其余各位相加得到 {weights} = {value}。")
    return Item(
        f"A 12-bit register holds {raw:012b} in two's complement. Give its signed denary value.",
        "denary", "12 位补码的最高位权是 −2¹¹。其余 11 位仍按正位权相加。",
        work, str(value),
        _mistakes=(("unsigned_register", str(raw)), ("sign_only", str(-low))) if negative else ())


def _offset(r):
    base, length = r.choice(((48, 10), (65, 26), (97, 26)))
    known = base + r.randrange(length - 1)
    target = r.randint(known + 1, base + length - 1)
    step = target - known
    return Item(
        f"The Unicode code point of '{chr(known)}' is {known} in denary. "
        f"Give the denary code point of '{chr(target)}'.", "denary",
        "同一组数字、大写字母或小写字母的码值连续。数从已知字符到目标字符要走几步。",
        f"从字符 {chr(known)} 到字符 {chr(target)} 需要向后走 {step} 步，起点算第 0 步。"
        f"目标码值是 {known} + {step} = {target}。", str(target))


def _ascii_hex(r):
    code = r.choice((*range(48, 58), *range(65, 91), *range(97, 123)))
    high, low = divmod(code, 16)
    return Item(
        f"The ASCII code of '{chr(code)}' is {code} in denary. Express this code as two hexadecimal digits.",
        "2 hex digits", "用码值除以 16。商是高位，余数是低位，10 到 15 分别写成 A 到 F。",
        f"{code} = {high} × 16 + {low}。余数 {low} 写作 {low:X}，两个十六进制位依次为 {code:02X}。",
        f"{code:02X}", "hex")


def _unicode_hex(r):
    # Rotate among assigned Armenian, Cyrillic, Arabic and Hebrew letters.
    code = r.randint(*r.choice(((0x531, 0x556), (0x410, 0x44F), (0x621, 0x63A), (0x5D0, 0x5EA))))
    bits = f"{code:012b}"
    groups = "、".join(bits[i:i+4] for i in (0, 4, 8))
    return Item(
        f"A character has Unicode code point {code} in denary ({bits} in binary). "
        "Give its three hexadecimal digits.", "3 hex digits",
        "每四个二进制位对应一个十六进制位。可以用给出的十进制数验算。",
        f"三组分别为 {groups}，换成十六进制得到 {code:03X}。验算时 "
        f"{code >> 8} × 256 + {(code >> 4) & 15} × 16 + {code & 15} = {code}。",
        f"{code:03X}", "hex")


def _unicode_denary(r):
    code = r.randint(0x4E00, 0x9FFF)
    digits = f"{code:04X}"
    return Item(
        f"A Unicode code point is written as {code:016b} in binary. What is its denary value?",
        "denary", "先转成四位十六进制，再按 4096、256、16、1 的位权计算。码点没有符号位。",
        f"每四位换成一个十六进制数字，得到 {digits}。"
        f"{code >> 12} × 4096 + {(code >> 8) & 15} × 256 + {(code >> 4) & 15} × 16 + {code & 15} = {code}。",
        str(code))


def _colours(r):
    depth = r.choice((2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16))
    result = 1 << depth
    return Item(
        f"A bitmap allocates {depth} bits per pixel to colour. What is the maximum number of different colours?",
        "colours", "每增加一位，可用的组合数就翻倍。全零也代表一种颜色。",
        f"每一位有两种取值，{depth} 位共有 2 的 {depth} 次方，即 {result:,} 种组合。"
        f"编号从 0 到 {result-1:,}，所以颜色总数是 {result:,}。", str(result))


def _bitmap_kib(r):
    width, height = 128 * r.randint(2, 24), 128 * r.randint(2, 18)
    bits = r.choice((4, 8, 16, 24, 32))
    size = width * height * bits // 8
    return Item(
        f"A {width} × {height} pixel bitmap uses {bits} bits per pixel. "
        "Find the uncompressed pixel data size in KiB, ignoring headers and padding.",
        "KiB", "宽乘高得到像素数。先把总位数换成字节，再按二进制前缀换算。",
        f"{width} × {height} × {bits} ÷ 8 = {size:,} 字节。每 KiB 有 1024 字节，"
        f"所以大小为 {size:,} ÷ 1024 = {size//1024:,} KiB。", str(size // 1024))


def _photo_mb(r):
    w, h, stride = r.randint(2, 9), r.randint(1, 6), r.choice((1, 2, 3, 4))
    size = w * h * stride
    return Item(
        f"A camera saves a {w*1000} × {h*1000} pixel photo using {stride} "
        f"{'byte' if stride == 1 else 'bytes'} per pixel. "
        "Calculate the uncompressed image size in MB, excluding metadata.",
        "MB", "这里每像素的大小已经用字节表示。MB 使用十进制前缀。",
        f"{w*1000} × {h*1000} × {stride} = {size*1000000:,} 字节。"
        f"除以 1,000,000 得 {size} MB，不需要再除以 8。", str(size))


def _choice(r, stem, choices, correct, hint, why):
    options = list(choices)
    r.shuffle(options)
    index = options.index(correct) + 1
    menu = "  ".join(f"{i}. {option}" for i, option in enumerate(options, 1))
    return Item(f"{stem} {menu}", "option", hint, f"{why}选第 {index} 项 {correct}。",
                str(index), stem=stem, options=tuple(options))


def _vector(r):
    changes = (
        ("make the outline thicker", "Outline width", "需要增加的是轮廓线的粗细。"),
        ("turn just the border blue", "Outline colour", "要调整边缘的颜色，内部填充保持不变。"),
        ("turn just the interior green", "Fill colour", "只有内部颜色变化，应修改图形的填充色。"),
        ("turn it clockwise without resizing it", "Rotation angle", "改变的是对象朝向，对应旋转角度。"),
    )
    obj = r.choice(("triangle", "rectangle", "star", "pentagon", "arrow", "trapezium"))
    change, answer, explanation = r.choice(changes)
    stem = f"A vector drawing contains a red {obj} with a black outline. Which property should be edited to {change}?"
    return _choice(r, stem, [v[1] for v in changes], answer,
                   "想象编辑前后的图形。要改的是内部、边缘还是整个对象的方向？", explanation)


def _rate(r):
    tenths = r.randrange(81, 961)
    rate = tenths * 100
    return Item(
        f"A mono sound recorder samples at {tenths/10:.1f} kHz. How many samples are taken each second?",
        "samples/s", "kHz 中的 k 代表一千。Hz 表示每秒的次数。",
        f"将 kHz 换成 Hz，{tenths/10:.1f} × 1000 = {rate:,}。每秒记录 {rate:,} 个振幅样本。",
        str(rate))


def _sample_bits(r):
    count = 2 * r.randint(2, 24)
    depth = r.choice((8, 12, 20, 24, 32))
    size = count * depth // 8
    return Item(
        f"A mono sound file stores {count} equal-length samples in {size} bytes with no padding. "
        "How many bits are used per sample?", "bits per sample",
        "先把整组的字节数换成位数，再平均分给每个样本。",
        f"{size} 字节有 {size} × 8 = {size*8} 位。每个样本占 {size*8} ÷ {count} = {depth} 位。",
        str(depth))


def _resolution(r):
    rate, other = r.sample((8, 16, 22.05, 32, 44.1, 48, 96), 2)
    bits, more = sorted(r.sample((8, 12, 16, 20, 24, 32), 2))
    choices = [f"{hz} kHz, {depth} bits per sample" for hz in (rate, other) for depth in (bits, more)]
    stem = (f"Audio starts at {rate} kHz and {bits} bits per sample. "
            "Which setting increases sampling resolution while keeping the sampling rate unchanged?")
    return _choice(r, stem, choices, choices[1], "分别看每秒采样次数和每次采样可用的位数。只改变题目指定的一项。",
                   f"采样率应保持 {rate} kHz。采样分辨率提高意味着每个样本从 {bits} 位增至 {more} 位。")


def _audio_mb(r):
    rate, bits, minutes = r.choice((10, 20, 30, 40, 50)), r.choice((8, 16, 24, 32)), 5*r.randint(1, 8)
    size = rate * 1000 * bits * minutes * 60 // 8
    return Item(
        f"A mono recording lasts {minutes} minutes. Its sampling rate is {rate} kHz and its resolution is "
        f"{bits} bits per sample. Find its uncompressed size in MB, excluding the header.", "MB",
        "先把时间换成秒，采样率换成 Hz。单声道只算一路样本。",
        f"{minutes} × 60 = {minutes*60} 秒。{rate*1000:,} × {minutes*60} × {bits} ÷ 8 = {size:,} 字节。"
        f"除以 1,000,000 得 {size//1000000} MB。", str(size // 1000000))


def _encode(r, single):
    first, second = r.sample("RGBWYK", 2)
    letters = [first] if single else [first, second] + ([first] if r.randrange(2) else [])
    runs = [(r.randint(4, 14) if single else r.randint(1, 5), char) for char in letters]
    row = "".join(count * char for count, char in runs)
    result = " ".join(f"{count}{char}" for count, char in runs)
    work = "、".join(f"{count} 个 {char}" for count, char in runs)
    return Item(
        f"Each letter in {row} is one pixel. Give the run-length encoding from left to right, "
        "using count then letter for each run.", "RLE",
        "同色相邻才合并。颜色变了就结束当前段，并从 1 开始数新的一段。",
        f"从左到右依次是 {work}。{len(runs)} 段按次数和颜色写成 {result}。"
        f"把各段长度相加应有 {len(row)} 个像素。", result, "rle")


def _decode(r):
    colours = r.sample(range(256), 3)
    repeated = r.randrange(3)
    runs = [(r.randint(2 if i == repeated else 1, 3), f"{colour:02X}")
            for i, colour in enumerate(colours)]
    encoded = " ".join(f"{n}{c}" for n, c in runs)
    pixels = " ".join(c for n, c in runs for _ in range(n))
    work = "、".join(f"{c} 重复 {n} 次" for n, c in runs)
    return Item(
        f"Decode this RLE row: {encoded}. Each group is a one-digit count followed by a two-digit "
        "hexadecimal colour. Give the pixel values in order, separated by spaces.",
        "hex pixels", "每组开头是次数。后面两位一起表示一种颜色，前导零需要保留。",
        f"{work}。保持游程顺序，展开后依次是 {pixels}。", pixels.replace(" ", ""), "hex")


def _dictionary(r):
    words = r.sample(("map", "stone", "kite", "rain", "cloud", "star", "river", "leaf", "ship",
                      "apple", "sun", "moon", "bird", "pond", "wind", "hill", "snow", "tree"), 5)
    keys = sorted(r.sample(range(16, 256), 5))
    table = dict(zip(keys, words))
    codes = r.sample(keys, 3)
    menu = ", ".join(f"{key}={word}" for key, word in table.items())
    stream = " ".join(f"{code:08b}" for code in codes)
    result = " ".join(table[code] for code in codes)
    work = "、".join(f"{code} → {table[code]}" for code in codes)
    return Item(
        f"Dictionary with denary keys: {menu}. Decode {stream} into three words separated by spaces.",
        "3 words", "先将每个八位编号独立转成十进制。查表时保持数据流中的顺序。",
        f"逐个转换并查表得到 {work}。所以原词序列是 {result}。", result, "words")


_TEMPLATES = {
    "v1-s24_13_q1-a": ("KiB 换算成字节", _kibi),
    "v1-w22_13_q9-a-i": ("二进制转十六进制", lambda r: daily_items._numbers(r, 2)),
    "v1-w23_12_q3-b-ii": ("读出 BCD 数值", _bcd),
    "v1-s25_12_q2-a": ("写出 12 位无符号数", _binary12),
    "v1-s22_11_q1-b": ("负数的 8 位补码", lambda r: daily_items._signed(r, 1)),
    "v1-s23_12_q4-b": ("负数的 8 位反码", lambda r: daily_items._signed(r, 0)),
    "v1-s26_13_q6-c": ("12 位补码与位权", lambda r: _read_signed(r, False)),
    "v1-w25_11_q1-a-iii": ("12 位补码转十进制", lambda r: _read_signed(r, True)),
    "v1-s21_12_q6-c-ii": ("用字符间距推算码值", _offset),
    "v1-w25_12_q7-c-ii": ("ASCII 码值转十六进制", _ascii_hex),
    "v1-s26_11_q1-a-i": ("写出十六进制码点", _unicode_hex),
    "v1-s25_11_q3-b-ii": ("读出二进制码点", _unicode_denary),
    "v1-w24_13_q6-b-i": ("由色深求颜色总数", _colours),
    "v1-w23_13_q2-b": ("位图大小换算成 KiB", _bitmap_kib),
    "v1-s24_13_q2-a": ("照片大小换算成 MB", _photo_mb),
    "v1-s26_11_q5-b": ("识别矢量图对象属性", _vector),
    "v1-s26_12_q4-a": ("由 kHz 求每秒采样数", _rate),
    "v1-s26_13_q3-a": ("计算每个样本的位数", _sample_bits),
    "v1-s25_13_q1-b": ("区分采样率和采样分辨率", _resolution),
    "v1-w22_13_q1-b": ("单声道音频大小", _audio_mb),
    "v1-s22_12_q1-d": ("同色像素的游程编码", lambda r: _encode(r, True)),
    "v1-s26_12_q1-d-ii": ("多段像素的游程编码", lambda r: _encode(r, False)),
    "v1-w22_12_q8-c-i": ("解码十六进制像素游程", _decode),
    "v1-w25_12_q6-b": ("按二进制编号查字典", _dictionary),
}
_ORIGINAL = {d.key: d.answer.replace(" ", "").casefold() for d in DRILLS}


def label(key: str) -> str:
    if not isinstance(key, str) or key not in _TEMPLATES or key not in _ORIGINAL:
        raise ValueError("找不到这项原卷练习。")
    return _TEMPLATES[key][0]


def make(key: str, seed: str) -> Item:
    label(key)
    if not isinstance(seed, str):
        raise ValueError("请使用字符串种子。")
    r = Random(f"9618-paper-transfer-v1:{key}:{seed}")
    generate = _TEMPLATES[key][1]
    for _ in range(32):
        item = generate(r)
        if item.answer.replace(" ", "").casefold() != _ORIGINAL[key]:
            return item
    raise ValueError("暂时无法生成新的练习。")


def _runs(text):
    # Accept either conventional order, but don't mix orders within a row.
    for pattern, token, number_first in (
        (r"[1-9][0-9]*[a-zA-Z]", r"([1-9][0-9]*)([a-zA-Z])", True),
        (r"[a-zA-Z][1-9][0-9]*", r"([a-zA-Z])([1-9][0-9]*)", False),
    ):
        if re.fullmatch(rf"{pattern}(?:,?{pattern})*", text):
            return " ".join((a+b if number_first else b+a).upper()
                            for a, b in re.findall(token, text))
    raise ValueError("每组写正整数和一个颜色字母。所有组使用同一种顺序，可用空格分开。")


def check(item: Item, answer: str) -> bool:
    """Reject malformed entries before grading. Reuse the daily numeric rules."""
    if not isinstance(answer, str) or not 1 <= len(answer) <= 32:
        raise ValueError("请用 1 至 32 个字符填写简短答案。")
    text = answer.translate(daily_items._KEYBOARD).strip(" ")
    if item._notation == "rle":
        if re.search(r"[0-9] +[0-9]", text):
            raise ValueError("同一段的次数请连续书写。")
        return _runs(text.replace(" ", "")) == item.answer
    if item._notation == "words":
        words = re.split(r" *, *| +", text)
        if len(words) != 3 or not all(re.fullmatch("[a-zA-Z]+", w) for w in words):
            raise ValueError("请按顺序填写三个英文单词，用空格分开。")
        return " ".join(words).casefold() == item.answer.casefold()
    if item._notation == "hex":
        if item.unit == "hex pixels":
            if not re.fullmatch(r"(?:0[xX])?[0-9a-fA-F]{2}(?:(?: *, *| +)?[0-9a-fA-F]{2})*", text):
                raise ValueError("每个像素写两位十六进制数，像素之间可用空格分开。")
            # A whole pixel too many or too few is a decoding error, not a
            # formatting error. Don't reveal the expected run total on retry.
            return text.upper().removeprefix("0X").replace(",", "").replace(" ", "") == item.answer
        text = text.replace(" ", "")
    if item._notation == "denary":
        text = re.sub(r"^[−–﹣-] *", "-", text)
    return daily_items.check(item, text)
