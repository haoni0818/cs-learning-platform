"""Original 9618 short challenges. Keep answers and worked solutions on the server.

Generation depends only on the topic, seed and template version. Preserve the version
and template ordering for any challenge that may still be in progress.
"""
from dataclasses import dataclass, field
from random import Random
import re

import daily_programming
import daily_logic
import daily_network
import daily_theory


@dataclass(frozen=True, slots=True)
class Item:
    prompt: str
    unit: str
    hint: str
    explanation: str
    answer: str = field(repr=False)
    _notation: str = field(default="denary", repr=False)
    stem: str = ""
    options: tuple[str,...] = ()
    # Internal, generator-specific distractors. Never serialize an Item.
    _mistakes: tuple[tuple[str,str],...] = field(default=(),repr=False,compare=False)


def _choices(**values):
    return tuple((key,str(value)) for key,value in values.items() if value is not None)


def _exact(value,divisor):
    return value//divisor if value%divisor==0 else None


def _numbers(r: Random, variant: int) -> Item:
    if variant == 0:
        count = r.randint(2, 80)
        binary, metric, power = r.choice((("KiB", "kB", 1), ("MiB", "MB", 2)))
        a, b = 1024**power, 1000**power
        answer = str(count * (a-b))
        return Item(
            f"How many more bytes are in {count} {binary} than in {count} {metric}?", "bytes",
            "The i marks a binary prefix. Convert both quantities to bytes before subtracting.",
            f"1 {binary} = {a:,} B and 1 {metric} = {b:,} B. The difference is {count} × ({a:,} − {b:,}) = {answer} bytes.",
            answer,_mistakes=_choices(same_prefix=0,one_block=a-b,binary_total=count*a,
                                      decimal_total=count*b))
    if variant == 1:
        value = r.randint(1, 255)
        terms = " + ".join(str(1 << i) for i in range(7, -1, -1) if value & (1 << i))
        answer = f"{value:08b}"
        return Item(
            f"Write denary {value} as an unsigned 8-bit binary number. Include any leading zeros.", "8 bits",
            "Start at 128 and halve each place value. Write 1 if you can subtract it from the remainder, otherwise write 0.",
            f"{terms} = {value}. Entering all eight bits from 128 to 1 gives {answer}.",
            answer, "binary",_mistakes=_choices(reverse_byte=answer[::-1],
                    bcd_for_binary=f"{value//10:04b}{value%10:04b}" if 10<=value<100 else None))
    if variant == 2:
        high, low = r.randrange(16), r.randint(10, 15)
        answer = f"{high:X}{low:X}"
        return Item(
            f"Convert the binary byte {high:04b}{low:04b} to exactly two hexadecimal digits.", "2 hex digits",
            "Group the bits in fours. Hex digits A to F represent denary 10 to 15.",
            f"{high:04b} gives {high:X}. {low:04b} represents {low}, or {low:X} in hex. In order, the digits give {answer}.",
            answer, "hex",_mistakes=_choices(swapped_nibbles=answer[::-1],
                    reversed_hex=f"{int(f'{high:04b}{low:04b}'[::-1],2):02X}"))
    value = r.randint(10, 99)
    tens, ones = divmod(value, 10)
    answer = f"{tens:04b}{ones:04b}"
    return Item(
        f"A display uses 8421 binary coded decimal (BCD). Encode denary {value} in 8 bits.", "8 bits",
        "Encode the tens and units separately in four bits each. Start with the tens.",
        f"{tens} gives {tens:04b} and {ones} gives {ones:04b}. Joining them gives BCD {answer}. Ordinary binary would be {value:08b}.",
        answer, "binary",_mistakes=_choices(whole_bcd=f"{value:08b}",swapped_bcd=answer[4:]+answer[:4]))


def _signed(r: Random, variant: int) -> Item:
    if variant in (0, 1):
        n = r.randint(1, 127)
        invert = 255 ^ n
        if variant == 0:
            answer = f"{invert:08b}"
            return Item(
                f"Represent denary -{n} in 8-bit one's complement.", "8 bits",
                "Write the positive value in eight bits, then invert every bit.",
                f"+{n} is {n:08b}. Inverting each bit gives {answer}. Adding one more would give two's complement.",
                answer, "binary",_mistakes=_choices(extra_one=f"{invert+1:08b}",
                        ones_sign=f"{n+128:08b}",ones_positive=f"{n:08b}"))
        answer = f"{invert+1:08b}"
        return Item(
            f"Represent denary -{n} in 8-bit two's complement.", "8 bits",
            "Write the positive magnitude in eight bits. Invert the bits and add 1.",
            f"+{n} is {n:08b}. Invert to get {invert:08b}, then add 1 to obtain {answer}. Check using 256 − {n}.",
            answer, "binary",_mistakes=_choices(missing_one=f"{invert:08b}",
                    sign_magnitude=f"{n+128:08b}",positive_bits=f"{n:08b}"))
    if variant == 2:
        low = r.randrange(128)
        answer = str(low-128)
        return Item(
            f"An 8-bit two's complement register holds 1{low:07b}. State its signed denary value.", "denary",
            "Use a negative place value for the first bit. Add the other seven bits as usual.",
            f"The first bit contributes −128 and {low:07b} contributes {low}. The value is −128 + {low} = {answer}.",
            answer,_mistakes=_choices(unsigned_register=low+128,sign_only=-low,drop_sign=low))
    a = r.randint(64, 127)
    b = r.randint(128-a, 127)
    total = a + b
    answer = str(total-256)
    return Item(
        f"An 8-bit two's complement adder adds +{a} and +{b} and keeps the low 8 bits. "
        "What signed denary value do the stored bits represent?", "denary",
        "Check the sum against the signed eight-bit range. Then interpret the stored bits as two's complement.",
        f"{a} + {b} = {total} exceeds 127, so overflow occurs. The stored bits {total:08b} start with 1. "
        f"The signed value is {total} − 256 = {answer}. Overflow can occur without a ninth-bit carry.", answer,
        _mistakes=_choices(unsigned_sum=total,sign_only=128-total,saturate_sum=127))


def _characters(r: Random, variant: int) -> Item:
    if variant == 0:
        start = r.randint(65, 84)
        target = r.randint(start+1, 90)
        answer = f"{target:07b}"
        return Item(
            f"Capital {chr(start)} has ASCII code {start} in denary. Capital letters have consecutive codes in alphabetical order. Write the 7-bit ASCII code for capital {chr(target)}.",
            "7 bits", "Count the steps between letters, then write the code in seven bits.",
            f"{chr(start)} to {chr(target)} takes {target-start} steps. {start} + {target-start} = {target}. "
            f"In seven bits this is {answer}. No extra bit is needed.", answer, "binary",
            _mistakes=_choices(ascii_start=f"{start:07b}",ascii_offset=f"{target-start:07b}",
                               ascii_lower=f"{target+32:07b}"))
    if variant == 1:
        code = r.randint(98, 122)
        answer = chr(code)
        return Item(
            f"Lowercase a has ASCII code 97 in denary. Lowercase letters have consecutive codes in alphabetical order. Which lowercase letter has denary ASCII code {code}?",
            "1 letter", "Subtract the code for lowercase a. Count forward from a, starting at zero.",
            f"{code} − 97 = {code-97}. Moving {code-97} places from a gives {answer}. Uppercase {answer.upper()} has code {code-32}.",
            answer, "letter",_mistakes=_choices(ascii_upper=answer.upper(),ascii_before=chr(code-1)))
    if variant == 2:
        letters, han = r.randint(5, 95), r.randint(2, 39)
        answer = str(letters + 3*han)
        return Item(
            f"A UTF-8 message contains only {letters} ASCII letters (1 byte each) and {han} Chinese characters "
            "(3 bytes each). Calculate its size in bytes. Ignore metadata.", "bytes",
            "UTF-8 uses variable-length codes. Calculate the bytes for each character group separately.",
            f"The letters use {letters} bytes. The Chinese characters use {han} × 3 = {3*han} bytes. Total storage is {answer} bytes.",
            answer,_mistakes=_choices(count_chars=letters+han,double_chars=2*(letters+han),
                    all_triple=3*(letters+han),only_han=3*han,only_ascii=letters))
    count = 8*r.randint(1, 19) + r.randint(1, 7)
    bits = count * 7
    whole, rem = divmod(bits, 8)
    answer = str(whole + 1)
    return Item(
        f"A device packs {count} 7-bit ASCII codes together, padding only at the very end. "
        "How many whole bytes are needed?", "bytes",
        "Find the total bits, then divide by eight. A partial byte needs a full byte of storage.",
        f"{count} × 7 = {bits} bits, giving {whole} full bytes and {rem} bits left. Add {8-rem} padding bits for a total of {answer} bytes.",
        answer,_mistakes=_choices(pack_floor=whole,byte_each=count,pack_bits=bits))


def _images(r: Random, variant: int) -> Item:
    if variant == 0:
        power = 2**r.randint(3, 12)
        colours = power + r.choice((0, 1, r.randint(2, power-1)))
        depth = (colours-1).bit_length()
        return Item(
            f"A bitmap must represent {colours} different colours. Find the minimum fixed colour depth in bits per pixel.",
            "bits per pixel", "With n bits there are 2ⁿ codes. Find the smallest n that covers every colour.",
            f"{depth-1} bits give only {2**(depth-1)} codes. With {depth} bits, {2**depth} codes cover {colours} colours. "
            f"The minimum colour depth is {depth} bits.", str(depth),
            _mistakes=_choices(colour_count=colours,depth_floor=depth-1 if colours!=2**depth else None,
                               depth_extra=depth+1 if colours==2**depth else None))
    header = r.choice((32, 64, 96, 128))
    if variant == 1:
        count, size = r.randint(3, 60), r.choice((1, 2, 4))
        record = 3*size + 3
        answer = str(header + count*record)
        return Item(
            f"A vector file has a {header}-byte header and {count} circles. Each circle stores x, y and radius "
            f"({size} B each) and a 3-byte RGB fill. Calculate the file size in bytes. No other data is stored.",
            "bytes", "A vector graphic stores object properties. Count three numbers and a fill colour for each circle.",
            f"Each circle needs 3 × {size} + 3 = {record} bytes. Add the header once to get {header} + {count} × {record} = {answer} bytes.",
            answer,_mistakes=_choices(omit_header=count*record,omit_fill=header+count*3*size,
                                      repeat_header=count*(header+record),one_record=record))
    width, height = 32*r.randint(2, 16), 16*r.randint(2, 24)
    depth = r.choice((1, 2, 4, 8, 16, 24))
    pixels = width*height
    raw = pixels * depth // 8
    if variant == 2:
        answer = str(raw + header)
        return Item(
            f"A file contains only a {header}-byte header and a packed, uncompressed {width} × {height} pixel bitmap "
            f"at {depth} bits per pixel. Calculate its size in bytes.", "bytes",
            "Multiply pixel count by colour depth. Convert the bits to bytes before adding the header.",
            f"The pixel data uses {width} × {height} × {depth} ÷ 8 = {raw} bytes. Adding the {header}-byte header gives {answer} bytes.",
            answer,_mistakes=_choices(omit_header=raw,pixels_bits=raw*8+header,
                                      bitmap_bits=raw*8,header_as_bits=(raw*8+header)//8))
    return Item(
        f"A {raw+header}-byte file contains only a {header}-byte header and {width} × {height} uncompressed pixels "
        "packed without padding. Find the fixed colour depth in bits per pixel.", "bits per pixel",
        "Subtract the header, then divide the number of bits in the pixel data by the number of pixels.",
        f"Pixel data uses {raw+header} − {header} = {raw} bytes. There are {width} × {height} = {pixels} pixels. "
        f"The depth is {raw} × 8 ÷ {pixels} = {depth} bits per pixel.", str(depth),
        _mistakes=_choices(depth_bytes=_exact(depth,8),depth_total=raw*8,depth_size=raw))


def _audio(r: Random, variant: int) -> Item:
    if variant == 0:
        bits = r.randint(4, 16)
        answer = str(2**bits)
        return Item(
            f"Each sound sample uses {bits} bits. How many distinct amplitude levels can be encoded?", "levels",
            "Each extra bit doubles the number of possible codes. Use the resolution in bits per sample.",
            f"Each bit has two possible values, giving 2^{bits} = {answer} levels. The highest unsigned code is one less.",
            answer,_mistakes=_choices(highest_code=2**bits-1,bits_for_levels=bits))
    rate = r.choice((8, 12, 16, 24, 32, 48))
    if variant == 1:
        ms = r.randint(12, 350)
        answer = str(rate * ms)
        return Item(
            f"A recorder has two channels, left and right. It samples each channel at {rate} kHz for {ms} ms. "
            "How many samples are taken on the left channel?", "samples",
            "Convert the rate to samples per second and the duration to seconds. Count only the left channel.",
            f"{rate} kHz = {rate*1000} Hz. The left channel has {rate*1000} × {ms} ÷ 1000 = {answer} samples.",
            answer,_mistakes=_choices(both_channels=rate*ms*2,sample_scale=rate*ms*1000,
                                      sample_smaller=_exact(rate*ms,1000)))
    seconds, bits = r.randint(2, 45), r.choice((8, 16, 24))
    per_second = rate * 1000 * bits // 8
    if variant == 2:
        answer = str(per_second * seconds * 2)
        return Item(
            f"A recording has two channels and lasts {seconds} seconds. Each channel is sampled at {rate} kHz, using {bits} bits "
            "per sample. Calculate the uncompressed audio size in bytes, excluding the header.", "bytes",
            "Convert kHz to Hz. Multiply by the duration, channel count and bits per sample, then convert to bytes.",
            f"Each channel needs {rate*1000} × {bits} ÷ 8 = {per_second} bytes per second. "
            f"Both channels use {per_second} × 2 × {seconds} = {answer} bytes.", answer,
            _mistakes=_choices(audio_bits=int(answer)*8,mono_only=int(answer)//2,
                               rate_khz=int(answer)//1000,no_depth=int(answer)//bits,
                               divide_twice=int(answer)//8))
    total = per_second * seconds
    return Item(
        f"A recording has one channel and contains {total} bytes of uncompressed audio sampled at {rate} kHz with {bits} bits "
        "per sample. Calculate its duration in seconds.", "seconds",
        "Divide the total bytes by the bytes per second.",
        f"The recording uses {rate*1000} × {bits} ÷ 8 = {per_second} bytes per second. Duration is {total} ÷ {per_second} = {seconds} seconds.",
        str(seconds),_mistakes=_choices(duration_khz=seconds*1000,duration_stereo=_exact(seconds,2),
                                        duration_bytes=_exact(seconds,8),duration_bits=seconds*8))


def _compression(r: Random, variant: int) -> Item:
    if variant == 0:
        runs = [(r.randint(1, 4), "BW"[i % 2]) for i in range(r.randint(3, 8))]
        row = "".join(c*n for n, c in runs)
        encoded = " ".join(f"({n},{c})" for n, c in runs)
        answer = str(2*len(runs))
        return Item(
            f"Encode the row {row} using run-length encoding. Each run stores a 1-byte count and a 1-byte colour. "
            "How many bytes are needed?", "bytes",
            "Group adjacent pixels of the same colour. Start a new run after every colour change.",
            f"The (count, colour) pairs are {encoded}. The {len(runs)} runs use two bytes each, giving {answer} bytes.", answer,
            _mistakes=_choices(run_count=len(runs),raw_pixels=len(row),separate_pixels=2*len(row),
                               colours_only=4))
    if variant == 1:
        count = r.randint(16, 165)
        full, left = divmod(count, 15)
        answer = str(full + int(left > 0))
        return Item(
            f"A row has {count} identical pixels. Each RLE byte stores a run length from 1 to 15 and a colour. "
            "Find the minimum number of bytes needed.", "bytes",
            "Divide by the maximum run length. A remainder needs a separate run, even for the same colour.",
            f"{count} ÷ 15 gives {full} with remainder {left}. "
            + ("The remaining pixels need one more run. " if left else "No extra run is needed. ")
            + f"The total is {answer} bytes.", answer,
            _mistakes=_choices(run_remainder=full if left else None,
                               run_extra=full+1 if not left else None,run_pixel=count))
    if variant == 2:
        size, repeats = r.randint(4, 18), r.randint(4, 35)
        raw, compressed = size * repeats, size + 1 + repeats
        answer = str(raw - compressed)
        return Item(
            f"A {size}-byte word occurs {repeats} times. Each occurrence is replaced by a 1-byte code. "
            "The dictionary stores the word once and its 1-byte code. How many bytes are saved?",
            "bytes", "Find the original size. Include both the replacement codes and the dictionary entry in the compressed size.",
            f"Original size is {size} × {repeats} = {raw} bytes. Compressed size is {size} + 1 + {repeats} = {compressed} bytes. "
            f"The saving is {raw} − {compressed} = {answer} bytes.", answer,
            _mistakes=_choices(dict_omitted=raw-repeats,dict_no_code=raw-repeats-size,
                               compressed_total=compressed,word_total=raw))
    raw, percent = 20*r.randint(10, 600), 5*r.randint(1, 19)
    saved = raw * percent // 100
    return Item(
        f"Compression reduces a file from {raw} bytes to {raw-saved} bytes. What percentage of the original size is saved?",
        "%", "Subtract to find the bytes saved, then divide by the original size and multiply by 100.",
        f"The saving is {raw} − {raw-saved} = {saved} bytes, or {saved} ÷ {raw} × 100% = {percent}%.",
        str(percent),_mistakes=_choices(remaining_percent=100-percent,saved_bytes=saved,
                                        changed_base=_exact(saved*100,raw-saved)))


_BUILDERS = {
    "数制与单位": _numbers, "补码运算": _signed, "字符编码": _characters,
    "图像表示": _images, "声音采样": _audio, "数据压缩": _compression,
}
TOPICS = tuple(_BUILDERS)
_EXTRA = {**daily_theory.BUILDERS, **daily_programming.BUILDERS, **daily_logic.BUILDERS}
if (len(_EXTRA)!=sum(len(g.BUILDERS) for g in (daily_logic,daily_theory,daily_programming))
        or set(TOPICS)&_EXTRA.keys()):
    raise RuntimeError("Ambiguous daily topic")
PRACTICE_TOPICS = (*TOPICS, *_EXTRA)
# Keep the ordinary practice rotation stable. Only a targeted daily plan
# selects the additional Chapter 2 topics.
SUPPORTED_TOPICS = (*PRACTICE_TOPICS, *daily_network.TOPICS)


def _chapter_rng(topic, seed):
    rng = Random(f"9618-ch1-v1:{topic}:{seed}")
    return rng, rng.randrange(4)


def skill_for(topic, seed):
    """Stable grouping of old short-answer variants, including pre-guide receipts."""
    return _chapter_rng(topic,seed)[1] if topic in TOPICS else 4


def make(topic: str, seed: str) -> Item:
    if not isinstance(topic, str) or topic not in SUPPORTED_TOPICS or not isinstance(seed, str):
        raise ValueError("Choose a supported topic and supply a text seed.")
    if topic in daily_network.TOPICS:
        return daily_network.make(topic, seed)
    if topic in _EXTRA:
        return _EXTRA[topic](Random(f"9618-as-v1:{topic}:{seed}"))
    rng, skill = _chapter_rng(topic,seed)
    return _BUILDERS[topic](rng, skill)


# Only map full-width keyboard characters, never arbitrary Unicode numerals such as ².
_KEYBOARD = {c: c-0xFEE0 for c in range(0xFF01, 0xFF5F)}
_KEYBOARD.update(str.maketrans("−　   ", "-    "))
_INTEGER = re.compile(r"[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?: [0-9]{3})+)(?:\.0+)?")


def check(item: Item, raw: str) -> bool:
    """Return False for a valid but wrong answer. Reject malformed input without grading."""
    if not isinstance(raw, str) or len(raw) > 32:
        raise ValueError("Enter an answer of up to 32 characters.")
    value = raw.translate(_KEYBOARD).strip(" ")
    if item._notation == "letter":
        if not re.fullmatch("[A-Za-z]", value):
            raise ValueError("Enter one letter, using the correct case.")
        return value == item.answer
    if item._notation in ("binary", "hex"):
        binary = item._notation == "binary"
        width = len(item.answer)
        pattern = r"(?:0[bB])?[01](?: *[01])*" if binary else r"(?:0[xX])?[0-9a-fA-F]+"
        digits = value[2:] if value[:2].lower() == ("0b" if binary else "0x") else value
        digits = digits.replace(" ", "")
        if not re.fullmatch(pattern, value) or len(digits) != width:
            base = "binary" if binary else "hexadecimal"
            raise ValueError(f"Enter exactly {width} {base} digits, including any leading zeros.")
        return digits.upper() == item.answer
    if item.unit == "%" and value.endswith("%"):
        value = value[:-1].rstrip(" ")
    if not _INTEGER.fullmatch(value):
        raise ValueError("Enter a denary integer without units or calculations.")
    integer = value.split(".")[0].replace(",", "").replace(" ", "")
    if item.options and not 1<=int(integer)<=len(item.options):
        raise ValueError(f"Choose an option from 1 to {len(item.options)}.")
    return int(integer) == int(item.answer)
