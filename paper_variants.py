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
        "The i in KiB indicates a binary prefix. Start with the number of bytes in 1 KiB.",
        f"1 KiB = 2¹⁰ = 1024 bytes. {count} × 1024 = {size:,} bytes. A multiplier of 1000 would apply to kB.",
        str(size))


def _bcd(r):
    digits = str(r.randint(100, 999))
    groups = [f"{int(d):04b}" for d in digits]
    pairs = ", ".join(f"{group} gives {d}" for group, d in zip(groups, digits))
    return Item(
        f"A counter stores {''.join(groups)} in 8421 BCD. What denary number is displayed?",
        "denary", "Read from left to right. Each four-bit group represents one denary digit.",
        f"{pairs}. Read the hundreds, tens and units in order to obtain {digits}.", digits)


def _binary12(r):
    n = r.randint(130, 2047)
    bits = f"{n:012b}"
    weights = " + ".join(str(1 << i) for i in range(11, -1, -1) if n & (1 << i))
    return Item(
        f"A sensor reports the denary value {n}. Write its unsigned 12-bit binary representation.",
        "12 bits", "Start at the highest place value. Write 1 if you can subtract it, otherwise write 0. Include leading zeros.",
        f"{n} = {weights}. Set these bits to 1 and use all 12 positions to obtain {bits}.", bits, "binary")


def _read_signed(r, negative):
    low = r.randrange(1, 2048)
    high = 2048 if negative else 0
    value = low - high
    raw = high + low
    weights = " + ".join(str(1 << i) for i in range(10, -1, -1) if low & (1 << i))
    work = (f"The leading 1 contributes −2048. The lower 11 bits sum to {low}, giving −2048 + {low} = {value}."
            if negative else f"The leading 0 contributes nothing. Adding the other place values gives {weights} = {value}.")
    return Item(
        f"A 12-bit register holds {raw:012b} in two's complement. Give its signed denary value.",
        "denary", "The leading bit in 12-bit two's complement has weight −2¹¹. The remaining 11 places have positive weights.",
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
        "Digits, uppercase letters and lowercase letters each form a consecutive sequence. Count the steps between the characters.",
        f"Moving from {chr(known)} to {chr(target)} takes {step} steps, counting the starting character as zero. "
        f"The code is {known} + {step} = {target}.", str(target))


def _ascii_hex(r):
    code = r.choice((*range(48, 58), *range(65, 91), *range(97, 123)))
    high, low = divmod(code, 16)
    return Item(
        f"The ASCII code of '{chr(code)}' is {code} in denary. Express this code as two hexadecimal digits.",
        "2 hex digits", "Divide by 16. Use the quotient as the high digit and the remainder as the low digit. A to F represent 10 to 15.",
        f"{code} = {high} × 16 + {low}. The remainder {low} becomes {low:X} in hex, giving {code:02X}.",
        f"{code:02X}", "hex")


def _unicode_hex(r):
    # Rotate among assigned Armenian, Cyrillic, Arabic and Hebrew letters.
    code = r.randint(*r.choice(((0x531, 0x556), (0x410, 0x44F), (0x621, 0x63A), (0x5D0, 0x5EA))))
    bits = f"{code:012b}"
    groups = ", ".join(bits[i:i+4] for i in (0, 4, 8))
    return Item(
        f"A character has Unicode code point {code} in denary ({bits} in binary). "
        "Give its three hexadecimal digits.", "3 hex digits",
        "Each group of four bits gives one hexadecimal digit. Use the denary value to check.",
        f"The groups {groups} give {code:03X} in hexadecimal. Check by expanding the place values. "
        f"{code >> 8} × 256 + {(code >> 4) & 15} × 16 + {code & 15} = {code}.",
        f"{code:03X}", "hex")


def _unicode_denary(r):
    code = r.randint(0x4E00, 0x9FFF)
    digits = f"{code:04X}"
    return Item(
        f"A Unicode code point is written as {code:016b} in binary. What is its denary value?",
        "denary", "Convert to four hex digits and use the place values 4096, 256, 16 and 1. Code points are unsigned.",
        f"Each four-bit group gives one hex digit, forming {digits}. "
        f"{code >> 12} × 4096 + {(code >> 8) & 15} × 256 + {(code >> 4) & 15} × 16 + {code & 15} = {code}.",
        str(code))


def _colours(r):
    depth = r.choice((2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16))
    result = 1 << depth
    return Item(
        f"A bitmap allocates {depth} bits per pixel to colour. What is the maximum number of different colours?",
        "colours", "Each extra bit doubles the number of codes. All zeros also represent a colour.",
        f"With two values per bit, {depth} bits give 2^{depth} = {result:,} combinations. "
        f"The codes run from 0 to {result-1:,}, giving {result:,} colours.", str(result))


def _bitmap_kib(r):
    width, height = 128 * r.randint(2, 24), 128 * r.randint(2, 18)
    bits = r.choice((4, 8, 16, 24, 32))
    size = width * height * bits // 8
    return Item(
        f"A {width} × {height} pixel bitmap uses {bits} bits per pixel. "
        "Find the uncompressed pixel data size in KiB, ignoring headers and padding.",
        "KiB", "Multiply width by height for the pixel count. Convert the total bits to bytes, then use the binary prefix.",
        f"{width} × {height} × {bits} ÷ 8 = {size:,} bytes. Each KiB holds 1024 bytes, "
        f"so the size is {size:,} ÷ 1024 = {size//1024:,} KiB.", str(size // 1024))


def _photo_mb(r):
    w, h, stride = r.randint(2, 9), r.randint(1, 6), r.choice((1, 2, 3, 4))
    size = w * h * stride
    return Item(
        f"A camera saves a {w*1000} × {h*1000} pixel photo using {stride} "
        f"{'byte' if stride == 1 else 'bytes'} per pixel. "
        "Calculate the uncompressed image size in MB, excluding metadata.",
        "MB", "Each pixel is already measured in bytes. MB uses a decimal prefix.",
        f"{w*1000} × {h*1000} × {stride} = {size*1000000:,} bytes. "
        f"Divide by 1,000,000 to get {size} MB. No division by eight is needed.", str(size))


def _choice(r, stem, choices, correct, hint, why):
    options = list(choices)
    r.shuffle(options)
    index = options.index(correct) + 1
    menu = "  ".join(f"{i}. {option}" for i, option in enumerate(options, 1))
    return Item(f"{stem} {menu}", "option", hint, f"{why} Choose option {index} ({correct}).",
                str(index), stem=stem, options=tuple(options))


def _vector(r):
    changes = (
        ("make the outline thicker", "Outline width", "Increase the thickness of the outline."),
        ("turn just the border blue", "Outline colour", "Change the border colour and leave the fill unchanged."),
        ("turn just the interior green", "Fill colour", "Change the fill colour to affect only the interior."),
        ("turn it clockwise without resizing it", "Rotation angle", "The object's orientation depends on its rotation angle."),
    )
    obj = r.choice(("triangle", "rectangle", "star", "pentagon", "arrow", "trapezium"))
    change, answer, explanation = r.choice(changes)
    stem = f"A vector drawing contains a red {obj} with a black outline. Which property should be edited to {change}?"
    return _choice(r, stem, [v[1] for v in changes], answer,
                   "Imagine the edit. Does it affect the interior, the border or the object's orientation?", explanation)


def _rate(r):
    tenths = r.randrange(81, 961)
    rate = tenths * 100
    return Item(
        f"A mono sound recorder samples at {tenths/10:.1f} kHz. How many samples are taken each second?",
        "samples/s", "The k in kHz means one thousand. Hz gives the rate per second.",
        f"Converting to Hz gives {tenths/10:.1f} × 1000 = {rate:,}. The recorder takes {rate:,} amplitude samples per second.",
        str(rate))


def _sample_bits(r):
    count = 2 * r.randint(2, 24)
    depth = r.choice((8, 12, 20, 24, 32))
    size = count * depth // 8
    return Item(
        f"A mono sound file stores {count} equal-length samples in {size} bytes with no padding. "
        "How many bits are used per sample?", "bits per sample",
        "Convert the total bytes to bits, then divide equally among the samples.",
        f"{size} bytes contain {size} × 8 = {size*8} bits. Each sample uses {size*8} ÷ {count} = {depth} bits.",
        str(depth))


def _resolution(r):
    rate, other = r.sample((8, 16, 22.05, 32, 44.1, 48, 96), 2)
    bits, more = sorted(r.sample((8, 12, 16, 20, 24, 32), 2))
    choices = [f"{hz} kHz, {depth} bits per sample" for hz in (rate, other) for depth in (bits, more)]
    stem = (f"Audio starts at {rate} kHz and {bits} bits per sample. "
            "Which setting increases sampling resolution while keeping the sampling rate unchanged?")
    return _choice(r, stem, choices, choices[1], "Separate samples per second from bits per sample. Change only the specified quantity.",
                   f"Keep the sampling rate at {rate} kHz. Increasing the resolution raises the bits per sample from {bits} to {more}.")


def _audio_mb(r):
    rate, bits, minutes = r.choice((10, 20, 30, 40, 50)), r.choice((8, 16, 24, 32)), 5*r.randint(1, 8)
    size = rate * 1000 * bits * minutes * 60 // 8
    return Item(
        f"A mono recording lasts {minutes} minutes. Its sampling rate is {rate} kHz and its resolution is "
        f"{bits} bits per sample. Find its uncompressed size in MB, excluding the header.", "MB",
        "Convert the time to seconds and the rate to Hz. Mono has one channel.",
        f"{minutes} × 60 = {minutes*60} seconds. {rate*1000:,} × {minutes*60} × {bits} ÷ 8 = {size:,} bytes. "
        f"Divide by 1,000,000 to get {size//1000000} MB.", str(size // 1000000))


def _encode(r, single):
    first, second = r.sample("RGBWYK", 2)
    letters = [first] if single else [first, second] + ([first] if r.randrange(2) else [])
    runs = [(r.randint(4, 14) if single else r.randint(1, 5), char) for char in letters]
    row = "".join(count * char for count, char in runs)
    result = " ".join(f"{count}{char}" for count, char in runs)
    work = ", ".join(f"{count} × {char}" for count, char in runs)
    return Item(
        f"Each letter in {row} is one pixel. Give the run-length encoding from left to right, "
        "using count then letter for each run.", "RLE",
        "Merge only adjacent pixels of the same colour. At each colour change, start a new count at 1.",
        f"From left to right the runs are {work}. The {len(runs)} count and colour pairs give {result}. "
        f"Check that the run lengths sum to {len(row)} pixels.", result, "rle")


def _decode(r):
    colours = r.sample(range(256), 3)
    repeated = r.randrange(3)
    runs = [(r.randint(2 if i == repeated else 1, 3), f"{colour:02X}")
            for i, colour in enumerate(colours)]
    encoded = " ".join(f"{n}{c}" for n, c in runs)
    pixels = " ".join(c for n, c in runs for _ in range(n))
    work = ", ".join(f"{c} × {n}" for n, c in runs)
    return Item(
        f"Decode this RLE row: {encoded}. Each group is a one-digit count followed by a two-digit "
        "hexadecimal colour. Give the pixel values in order, separated by spaces.",
        "hex pixels", "The first digit is the count. The next two digits describe one colour. Keep leading zeros.",
        f"The runs are {work}. Expanding them in order gives {pixels}.", pixels.replace(" ", ""), "hex")


def _dictionary(r):
    words = r.sample(("map", "stone", "kite", "rain", "cloud", "star", "river", "leaf", "ship",
                      "apple", "sun", "moon", "bird", "pond", "wind", "hill", "snow", "tree"), 5)
    keys = sorted(r.sample(range(16, 256), 5))
    table = dict(zip(keys, words))
    codes = r.sample(keys, 3)
    menu = ", ".join(f"{key}={word}" for key, word in table.items())
    stream = " ".join(f"{code:08b}" for code in codes)
    result = " ".join(table[code] for code in codes)
    work = ", ".join(f"{code} → {table[code]}" for code in codes)
    return Item(
        f"Dictionary with denary keys: {menu}. Decode {stream} into three words separated by spaces.",
        "3 words", "Convert each eight-bit identifier to denary. Look up the entries in stream order.",
        f"Converting and looking up the codes gives {work}. The decoded words are {result}.", result, "words")


_TEMPLATES = {
    "v1-s24_13_q1-a": ("KiB to bytes", _kibi),
    "v1-w22_13_q9-a-i": ("Binary to hexadecimal", lambda r: daily_items._numbers(r, 2)),
    "v1-w23_12_q3-b-ii": ("Reading BCD", _bcd),
    "v1-s25_12_q2-a": ("Unsigned 12-bit binary", _binary12),
    "v1-s22_11_q1-b": ("8-bit two's complement", lambda r: daily_items._signed(r, 1)),
    "v1-s23_12_q4-b": ("8-bit ones' complement", lambda r: daily_items._signed(r, 0)),
    "v1-s26_13_q6-c": ("Signed place values", lambda r: _read_signed(r, False)),
    "v1-w25_11_q1-a-iii": ("12-bit two's complement to denary", lambda r: _read_signed(r, True)),
    "v1-s21_12_q6-c-ii": ("Character code offsets", _offset),
    "v1-w25_12_q7-c-ii": ("ASCII to hexadecimal", _ascii_hex),
    "v1-s26_11_q1-a-i": ("Hexadecimal code points", _unicode_hex),
    "v1-s25_11_q3-b-ii": ("Binary code points", _unicode_denary),
    "v1-w24_13_q6-b-i": ("Colour depth and colour count", _colours),
    "v1-w23_13_q2-b": ("Bitmap size in KiB", _bitmap_kib),
    "v1-s24_13_q2-a": ("Photo size in MB", _photo_mb),
    "v1-s26_11_q5-b": ("Vector object properties", _vector),
    "v1-s26_12_q4-a": ("kHz to samples per second", _rate),
    "v1-s26_13_q3-a": ("Bits per sample", _sample_bits),
    "v1-s25_13_q1-b": ("Sampling rate and resolution", _resolution),
    "v1-w22_13_q1-b": ("Mono audio size", _audio_mb),
    "v1-s22_12_q1-d": ("Encoding a single run", lambda r: _encode(r, True)),
    "v1-s26_12_q1-d-ii": ("Encoding multiple runs", lambda r: _encode(r, False)),
    "v1-w22_12_q8-c-i": ("Decoding hex pixel runs", _decode),
    "v1-w25_12_q6-b": ("Binary dictionary lookups", _dictionary),
}
_ORIGINAL = {d.key: d.answer.replace(" ", "").casefold() for d in DRILLS}


def label(key: str) -> str:
    if not isinstance(key, str) or key not in _TEMPLATES or key not in _ORIGINAL:
        raise ValueError("This past-paper exercise is unavailable.")
    return _TEMPLATES[key][0]


def make(key: str, seed: str) -> Item:
    label(key)
    if not isinstance(seed, str):
        raise ValueError("Supply a text seed.")
    r = Random(f"9618-paper-transfer-v1:{key}:{seed}")
    generate = _TEMPLATES[key][1]
    for _ in range(32):
        item = generate(r)
        if item.answer.replace(" ", "").casefold() != _ORIGINAL[key]:
            return item
    raise ValueError("A new exercise is temporarily unavailable.")


def _runs(text):
    # Accept either conventional order, but don't mix orders within a row.
    for pattern, token, number_first in (
        (r"[1-9][0-9]*[a-zA-Z]", r"([1-9][0-9]*)([a-zA-Z])", True),
        (r"[a-zA-Z][1-9][0-9]*", r"([a-zA-Z])([1-9][0-9]*)", False),
    ):
        if re.fullmatch(rf"{pattern}(?:,?{pattern})*", text):
            return " ".join((a+b if number_first else b+a).upper()
                            for a, b in re.findall(token, text))
    raise ValueError("Use a positive count and one colour letter per run. Keep the same order in every run. Spaces may separate runs.")


def check(item: Item, answer: str) -> bool:
    """Reject malformed entries before grading. Reuse the daily numeric rules."""
    if not isinstance(answer, str) or not 1 <= len(answer) <= 32:
        raise ValueError("Enter an answer of 1 to 32 characters.")
    text = answer.translate(daily_items._KEYBOARD).strip(" ")
    if item._notation == "rle":
        if re.search(r"[0-9] +[0-9]", text):
            raise ValueError("Keep the digits of each run length together.")
        return _runs(text.replace(" ", "")) == item.answer
    if item._notation == "words":
        words = re.split(r" *, *| +", text)
        if len(words) != 3 or not all(re.fullmatch("[a-zA-Z]+", w) for w in words):
            raise ValueError("Enter three words in order, separated by spaces.")
        return " ".join(words).casefold() == item.answer.casefold()
    if item._notation == "hex":
        if item.unit == "hex pixels":
            if not re.fullmatch(r"(?:0[xX])?[0-9a-fA-F]{2}(?:(?: *, *| +)?[0-9a-fA-F]{2})*", text):
                raise ValueError("Use two hexadecimal digits per pixel. You may separate pixels with spaces.")
            # A whole pixel too many or too few is a decoding error, not a
            # formatting error. Don't reveal the expected run total on retry.
            return text.upper().removeprefix("0X").replace(",", "").replace(" ", "") == item.answer
        text = text.replace(" ", "")
    if item._notation == "denary":
        text = re.sub(r"^[−–﹣-] *", "-", text)
    return daily_items.check(item, text)
