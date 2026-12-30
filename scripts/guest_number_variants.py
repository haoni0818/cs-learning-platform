"""Append-only number and image practice for the public Chapter 1 bank."""
from daily_items import Item


def _kib(size):
    answer = size // 1024
    return Item(
        f"A file contains {size} bytes. Calculate its size in KiB.", "KiB",
        "One KiB contains 1024 bytes. How many groups of 1024 bytes are there?",
        f"Divide the number of bytes by 1024. {size} ÷ 1024 = {answer} KiB.",
        str(answer), _mistakes=(("kib_unchanged", str(size)), ("kib_divide_eight", str(size // 8))))


def _bitmap(height, depth, unit):
    pixels = 8 * height
    bits = pixels * depth
    working = f"8 × {height} = {pixels} pixels. {pixels} × {depth} = {bits} bits."
    if unit == "bits":
        hint = "Multiply the number of pixels by the bits per pixel. The result is already in bits."
        answer, other = bits, ("raw_bitmap_bytes", str(bits // 8))
    else:
        hint = "Find the total number of bits, then divide by 8. One row contains exactly eight pixels."
        answer, other = bits // 8, ("raw_bitmap_bits", str(bits))
        working += f" Divide by 8 to convert bits to bytes. {bits} ÷ 8 = {answer} bytes."
    return Item(
        f"A bitmap is 8 × {height} pixels at {depth} bits per pixel. Calculate the size of the pixel data in {unit}. "
        "Ignore metadata, padding and compression.", unit, hint, working, str(answer),
        _mistakes=(("raw_pixel_count", str(pixels)), other))


def _places(n):
    return " + ".join(str(1 << i) for i in range(11, -1, -1) if n & (1 << i))


def _groups(word):
    return " ".join((word[:4], word[4:8], word[8:]))


def _unsigned(n):
    word = f"{n:012b}"
    errors = [] if word == word[::-1] else [("reverse_byte", word[::-1])]
    if n < 1000:
        errors.append(("bcd_for_binary", "".join(f"{int(d):04b}" for d in str(n))))
    return Item(
        f"Write denary {n} in unsigned 12-bit binary. Include any leading zeros.", "12 bits",
        "The leftmost place is worth 2048. Halve the place value as you move right.",
        f"{n} = {_places(n)}. Set those bits to 1 and all the others to 0 to get {_groups(word)}.",
        word, "binary", _mistakes=tuple(errors))


def _hexadecimal(n):
    bits, answer = f"{n:012b}", f"{n:03X}"
    word = _groups(bits)
    working = ", ".join(f"{group} gives {digit}" for group, digit in zip(word.split(), answer))
    return Item(
        f"Convert the unsigned 12-bit binary number {word} to exactly three hexadecimal digits.", "3 hex digits",
        "Read each group of four bits as one hex digit. Keep each digit, including any leading zero.",
        f"From left to right, {working}. The three hexadecimal digits give {answer}.", answer, "hex",
        _mistakes=(("swapped_nibbles", answer[::-1]), ("reversed_hex", f"{int(bits[::-1], 2):03X}")))


def _read_bcd(n):
    groups = [f"{int(d):04b}" for d in str(n)]
    working = ", ".join(f"{bits} gives {digit}" for bits, digit in zip(groups, str(n)))
    # The original BCD distractors describe *encoding* two digits only.
    return Item(
        f"A counter stores {' '.join(groups)} in 8421 BCD. What denary number does it show?", "denary",
        "Restart the weights 8, 4, 2 and 1 for each four-bit group. Keep any zero digits.",
        f"Reading from left to right, {working}. The number is {n}.", str(n))


def _write_bcd(n):
    groups = [f"{int(d):04b}" for d in str(n)]
    errors = [("whole_bcd", f"{n:012b}")]
    if groups[1] != groups[2]:
        errors.append(("swapped_bcd", groups[0] + groups[2] + groups[1]))
    working = ", ".join(f"{digit} gives {bits}" for digit, bits in zip(str(n), groups))
    return Item(
        f"A display uses 8421 binary coded decimal (BCD). Encode denary {n} in 12 bits.", "12 bits",
        "Give each decimal digit its own four bits, including any zero digit.",
        f"From left to right, {working}. The BCD pattern is {' '.join(groups)}.",
        "".join(groups), "binary", _mistakes=tuple(errors))


def _encode_negative(n):
    positive, inverted, word = f"{n:012b}", f"{4095 - n:012b}", f"{4096 - n:012b}"
    return Item(
        f"Represent denary -{n} in 12-bit two's complement.", "12 bits",
        "Write the positive value in twelve bits. Invert all twelve bits and add 1.",
        f"+{n} is {_groups(positive)}. Invert to get {_groups(inverted)}. Add 1 to get {_groups(word)}.",
        word, "binary", _mistakes=(("missing_one", inverted), ("sign_magnitude", f"{2048 + n:012b}"),
                                  ("positive_bits", positive)))


def _read_signed(n):
    word = _groups(f"{n % 4096:012b}")
    if n < 0:
        working = (f"The leading 1 means the value is negative. Invert to get {_groups(f'{-n-1:012b}')}. "
                   f"Add 1 to get {-n}, so the value is {n}.")
        # The drop_sign guide explicitly refers to seven low bits, not eleven.
        errors = (("unsigned_register", str(4096 + n)), ("sign_only", str(-(2048 + n))))
    else:
        working = f"The sign bit is 0. Add the place values of the set bits to get {_places(n)} = {n}."
        errors = ()
    return Item(
        f"A 12-bit two’s complement register holds {word}. What is its denary value?", "denary",
        "The first bit has weight -2048. For a negative value, you can invert the bits and add 1 to find its magnitude.",
        working, str(n), _mistakes=errors)


# Saved attempts refer to positions. Repeat each four-question block in
# the same order so neither direction of an existing conversion moves.
EXTRA = {
    ("数制与单位", 0): tuple(map(_kib, (8192, 5120, 6144, 9216, 2048, 3072, 7168, 10240))),
    ("数制与单位", 1): tuple(map(_unsigned, (273, 516, 1056, 2060, 321, 640, 1032, 2050))),
    ("数制与单位", 2): tuple(map(_hexadecimal, (0xC25, 0x09D, 0x4E0, 0xA6F, 0x0F2, 0xB04, 0x71C, 0xD58))),
    ("数制与单位", 3): tuple(make(n) for make, values in (
        (_read_bcd, (307, 452, 806, 920)), (_write_bcd, (207, 460, 809, 700)),
        (_read_bcd, (608, 194, 750, 336)), (_write_bcd, (405, 890, 601, 530)),
    ) for n in values),
    ("补码运算", 1): tuple(map(_encode_negative, (72, 136, 144, 260, 32, 65, 192, 513))),
    ("补码运算", 2): tuple(map(_read_signed, (36, 288, 520, 1025, -11, -15, -42, -132,
                                          80, 264, 576, 1040, -8, -25, -64, -129))),
    ("图像表示", 2): tuple(_bitmap(h, d, unit) for unit, dimensions in (
        ("bits", ((4, 2), (3, 4), (6, 4), (5, 6))), ("bytes", ((6, 2), (4, 4), (9, 2), (7, 4))),
        ("bits", ((5, 2), (7, 2), (8, 4), (6, 6))), ("bytes", ((5, 4), (7, 6), (11, 2), (9, 4))),
    ) for h, d in dimensions),
}
