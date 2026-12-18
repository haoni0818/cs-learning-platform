"""Original 9618 short challenges. Keep answers and worked solutions on the server.

Generation depends only on the topic, seed and template version. Preserve the version
and template ordering for any challenge that may still be in progress.
"""
from dataclasses import dataclass, field
from random import Random
import re

import daily_programming
import daily_logic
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
            "单位中有 i 表示用二进制前缀。先分别换算成字节，再求差。",
            f"1 {binary} = {a:,} B，1 {metric} = {b:,} B。相差 {count} × ({a:,} − {b:,}) = {answer} 字节。",
            answer,_mistakes=_choices(same_prefix=0,one_block=a-b,binary_total=count*a,
                                      decimal_total=count*b))
    if variant == 1:
        value = r.randint(1, 255)
        terms = " + ".join(str(1 << i) for i in range(7, -1, -1) if value & (1 << i))
        answer = f"{value:08b}"
        return Item(
            f"Write denary {value} as an unsigned 8-bit binary number. Include any leading zeros.", "8 bits",
            "从 128 开始逐次将位权减半。能从余数中减去的位权填 1，其余填 0。",
            f"取位权 {terms} 得到 {value}。按 128 到 1 的顺序写满 8 位，得到 {answer}。",
            answer, "binary",_mistakes=_choices(reverse_byte=answer[::-1],
                    bcd_for_binary=f"{value//10:04b}{value%10:04b}" if 10<=value<100 else None))
    if variant == 2:
        high, low = r.randrange(16), r.randint(10, 15)
        answer = f"{high:X}{low:X}"
        return Item(
            f"Convert the binary byte {high:04b}{low:04b} to exactly two hexadecimal digits.", "2 hex digits",
            "每 4 个二进制位对应一个十六进制位。十进制的 10 到 15 对应 A 到 F。",
            f"左边 {high:04b} 对应 {high:X}，右边 {low:04b} 表示 {low}，对应 {low:X}。保持顺序得到 {answer}。",
            answer, "hex",_mistakes=_choices(swapped_nibbles=answer[::-1],
                    reversed_hex=f"{int(f'{high:04b}{low:04b}'[::-1],2):02X}"))
    value = r.randint(10, 99)
    tens, ones = divmod(value, 10)
    answer = f"{tens:04b}{ones:04b}"
    return Item(
        f"A display uses 8421 binary coded decimal (BCD). Encode denary {value} in 8 bits.", "8 bits",
        "把十位和个位拆开，各自用 4 位二进制表示。先写十位。",
        f"{tens} 编成 {tens:04b}，{ones} 编成 {ones:04b}，拼成 {answer}。整体转成普通二进制会得到 {value:08b}。",
        answer, "binary",_mistakes=_choices(whole_bcd=f"{value:08b}",swapped_bcd=answer[4:]+answer[:4]))


def _signed(r: Random, variant: int) -> Item:
    if variant in (0, 1):
        n = r.randint(1, 127)
        invert = 255 ^ n
        if variant == 0:
            answer = f"{invert:08b}"
            return Item(
                f"Represent denary -{n} in 8-bit one's complement.", "8 bits",
                "先写出正数的完整 8 位。反码只需逐位翻转。",
                f"+{n} 写作 {n:08b}。交换每个 0 和 1 得到 {answer}。再加 1 就变成了补码。",
                answer, "binary",_mistakes=_choices(extra_one=f"{invert+1:08b}",
                        ones_sign=f"{n+128:08b}",ones_positive=f"{n:08b}"))
        answer = f"{invert+1:08b}"
        return Item(
            f"Represent denary -{n} in 8-bit two's complement.", "8 bits",
            "写出相应正数的 8 位编码。取反后还要加 1。",
            f"+{n} 是 {n:08b}，逐位取反得到 {invert:08b}，再加 1 得 {answer}。可用 256 − {n} 核对。",
            answer, "binary",_mistakes=_choices(missing_one=f"{invert:08b}",
                    sign_magnitude=f"{n+128:08b}",positive_bits=f"{n:08b}"))
    if variant == 2:
        low = r.randrange(128)
        answer = str(low-128)
        return Item(
            f"An 8-bit two's complement register holds 1{low:07b}. State its signed denary value.", "denary",
            "把首位按负位权计算。低 7 位仍按普通二进制求和。",
            f"首位贡献 −128，后七位 {low:07b} 贡献 {low}。−128 + {low} = {answer}，不能把首位只当作负号。",
            answer,_mistakes=_choices(unsigned_register=low+128,sign_only=-low,drop_sign=low))
    a = r.randint(64, 127)
    b = r.randint(128-a, 127)
    total = a + b
    answer = str(total-256)
    return Item(
        f"An 8-bit two's complement adder adds +{a} and +{b} and keeps the low 8 bits. "
        "What signed denary value do the stored bits represent?", "denary",
        "先检查数学和是否超过有符号 8 位的上限，再按补码解释留下的位。",
        f"{a} + {b} = {total}，超过 127，发生溢出。存下的 {total:08b} 首位为 1，"
        f"有符号值为 {total} − 256 = {answer}。即使没有第 9 位进位也会溢出。", answer,
        _mistakes=_choices(unsigned_sum=total,sign_only=128-total,saturate_sum=127))


def _characters(r: Random, variant: int) -> Item:
    if variant == 0:
        start = r.randint(65, 84)
        target = r.randint(start+1, 90)
        answer = f"{target:07b}"
        return Item(
            f"Capital {chr(start)} has ASCII code {start} in denary. Write the 7-bit ASCII code for capital {chr(target)}.",
            "7 bits", "大写字母的 ASCII 码连续。数两个字母之间要走几步，再把码值换成 7 位二进制。",
            f"从 {chr(start)} 到 {chr(target)} 走 {target-start} 步。{start} + {target-start} = {target}，"
            f"写成 7 位是 {answer}。按题意不用补成一整个字节。", answer, "binary",
            _mistakes=_choices(ascii_start=f"{start:07b}",ascii_offset=f"{target-start:07b}",
                               ascii_lower=f"{target+32:07b}"))
    if variant == 1:
        code = r.randint(98, 122)
        answer = chr(code)
        return Item(
            f"Lowercase a has ASCII code 97 in denary. Which lowercase letter has denary ASCII code {code}?",
            "1 letter", "用给出的码值减去 a 的码值。从小写 a 起向后移动相应步数，a 本身对应第 0 步。",
            f"{code} − 97 = {code-97}。从 a 往后 {code-97} 步得到 {answer}。大写 {answer.upper()} 的码值是 {code-32}。",
            answer, "letter",_mistakes=_choices(ascii_upper=answer.upper(),ascii_before=chr(code-1)))
    if variant == 2:
        letters, han = r.randint(5, 95), r.randint(2, 39)
        answer = str(letters + 3*han)
        return Item(
            f"A UTF-8 message contains only {letters} ASCII letters (1 byte each) and {han} Chinese characters "
            "(3 bytes each). Calculate its size in bytes. Ignore metadata.", "bytes",
            "UTF-8 的编码长度可变。按本题给出的每类字符长度，分开计算字节数。",
            f"字母占 {letters} 字节，汉字占 {han} × 3 = {3*han} 字节，合计 {answer} 字节。字符总数不能直接当成字节数。",
            answer,_mistakes=_choices(count_chars=letters+han,double_chars=2*(letters+han),
                    all_triple=3*(letters+han),only_han=3*han,only_ascii=letters))
    count = 8*r.randint(1, 19) + r.randint(1, 7)
    bits = count * 7
    whole, rem = divmod(bits, 8)
    answer = str(whole + 1)
    return Item(
        f"A device packs {count} 7-bit ASCII codes together, padding only at the very end. "
        "How many whole bytes are needed?", "bytes",
        "先合并所有字符的位数，再除以 8。末尾剩余的位也要占用一个字节。",
        f"{count} × 7 = {bits} 位，装满 {whole} 字节后还剩 {rem} 位。末尾补 {8-rem} 位，共 {answer} 字节。",
        answer,_mistakes=_choices(pack_floor=whole,byte_each=count,pack_bits=bits))


def _images(r: Random, variant: int) -> Item:
    if variant == 0:
        power = 2**r.randint(3, 12)
        colours = power + r.choice((0, 1, r.randint(2, power-1)))
        depth = (colours-1).bit_length()
        return Item(
            f"A bitmap must represent {colours} different colours. Find the minimum fixed colour depth in bits per pixel.",
            "bits per pixel", "n 位有 2ⁿ 种编码。找第一个容得下所有颜色的位数，恰好装满也可以。",
            f"{depth-1} 位只有 {2**(depth-1)} 种编码，{depth} 位有 {2**depth} 种，足够表示 {colours} 种颜色。"
            f"最小色深为 {depth} 位。", str(depth),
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
            "bytes", "矢量图按对象记录属性。先算每个圆的三个数值和一种填充色占多少字节。",
            f"每个圆占 3 × {size} + 3 = {record} 字节。文件头只加一次，{header} + {count} × {record} = {answer} 字节。",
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
            "像素总数乘色深得到位数。文件头已按字节给出，先将像素数据换成字节再相加。",
            f"像素数据占 {width} × {height} × {depth} ÷ 8 = {raw} 字节。加上文件头 {header} 字节，共 {answer} 字节。",
            answer,_mistakes=_choices(omit_header=raw,pixels_bits=raw*8+header,
                                      bitmap_bits=raw*8,header_as_bits=(raw*8+header)//8))
    return Item(
        f"A {raw+header}-byte file contains only a {header}-byte header and {width} × {height} uncompressed pixels "
        "packed without padding. Find the fixed colour depth in bits per pixel.", "bits per pixel",
        "先从总文件大小扣除文件头，再用像素数据的总位数除以像素个数。",
        f"像素占 {raw+header} − {header} = {raw} 字节。{width} × {height} = {pixels} 个像素，"
        f"每像素 {raw} × 8 ÷ {pixels} = {depth} 位。", str(depth),
        _mistakes=_choices(depth_bytes=_exact(depth,8),depth_total=raw*8,depth_size=raw))


def _audio(r: Random, variant: int) -> Item:
    if variant == 0:
        bits = r.randint(4, 16)
        answer = str(2**bits)
        return Item(
            f"Each PCM sample uses {bits} bits. How many distinct amplitude levels can be encoded?", "levels",
            "每多一位，可用编码数量就翻倍。采样分辨率决定位数，采样率决定每秒测量次数。",
            f"每位有两种取值，因此有 2^{bits} = {answer} 个量化等级。最高无符号码值比等级数少 1。",
            answer,_mistakes=_choices(highest_code=2**bits-1,bits_for_levels=bits))
    rate = r.choice((8, 12, 16, 24, 32, 48))
    if variant == 1:
        ms = r.randint(12, 350)
        answer = str(rate * ms)
        return Item(
            f"A stereo recorder samples each channel at {rate} kHz for {ms} ms. "
            "How many samples are taken on the left channel?", "samples",
            "采样率换成每秒次数，毫秒换成秒。这里只问左声道。",
            f"{rate} kHz = {rate*1000} Hz。左声道有 {rate*1000} × {ms} ÷ 1000 = {answer} 个样本，无需乘 2。",
            answer,_mistakes=_choices(both_channels=rate*ms*2,sample_scale=rate*ms*1000,
                                      sample_smaller=_exact(rate*ms,1000)))
    seconds, bits = r.randint(2, 45), r.choice((8, 16, 24))
    per_second = rate * 1000 * bits // 8
    if variant == 2:
        answer = str(per_second * seconds * 2)
        return Item(
            f"Stereo PCM audio lasts {seconds} seconds. Each channel is sampled at {rate} kHz, using {bits} bits "
            "per sample. Calculate the uncompressed audio size in bytes, excluding the header.", "bytes",
            "先把 kHz 换成 Hz，再乘时长、声道数和采样位数。立体声有两个声道。",
            f"每秒每声道占 {rate*1000} × {bits} ÷ 8 = {per_second} 字节。"
            f"两个声道共 {per_second} × 2 × {seconds} = {answer} 字节。", answer,
            _mistakes=_choices(audio_bits=int(answer)*8,mono_only=int(answer)//2,
                               rate_khz=int(answer)//1000,no_depth=int(answer)//bits,
                               divide_twice=int(answer)//8))
    total = per_second * seconds
    return Item(
        f"A mono recording contains {total} bytes of raw PCM data sampled at {rate} kHz with {bits} bits "
        "per sample. Calculate its duration in seconds.", "seconds",
        "用数据总字节数除以每秒的字节数。单声道只存一组样本。",
        f"每秒占 {rate*1000} × {bits} ÷ 8 = {per_second} 字节。时长为 {total} ÷ {per_second} = {seconds} 秒。",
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
            "只合并相邻的同色像素。同一种颜色隔开后再出现，要重新计数。",
            f"按（次数，颜色）写成 {encoded}。共有 {len(runs)} 段，每段 2 字节，合计 {answer} 字节。", answer,
            _mistakes=_choices(run_count=len(runs),raw_pixels=len(row),separate_pixels=2*len(row),
                               colours_only=4))
    if variant == 1:
        count = r.randint(16, 165)
        full, left = divmod(count, 15)
        answer = str(full + int(left > 0))
        return Item(
            f"A row has {count} identical pixels. Each RLE byte stores a run length from 1 to 15 and a colour. "
            "Find the minimum number of bytes needed.", "bytes",
            "同色游程也受计数字段上限约束。按最大段长分组，看最后有没有余数。",
            f"{count} ÷ 15 得 {full} 余 {left}。"
            + ("剩下的像素还需单独一段，" if left else "刚好分完，")
            + f"共需 {answer} 字节。", answer,
            _mistakes=_choices(run_remainder=full if left else None,
                               run_extra=full+1 if not left else None,run_pixel=count))
    if variant == 2:
        size, repeats = r.randint(4, 18), r.randint(4, 35)
        raw, compressed = size * repeats, size + 1 + repeats
        answer = str(raw - compressed)
        return Item(
            f"A {size}-byte word occurs {repeats} times. Each occurrence is replaced by a 1-byte code. "
            "The dictionary stores the word once and its 1-byte code. How many bytes are saved?",
            "bytes", "先算所有原词占用的空间。压缩后既要保存每个替代码，也要为字典条目留空间。",
            f"原来占 {size} × {repeats} = {raw} 字节。压缩后占 {repeats} + {size} + 1 = {compressed} 字节，"
            f"净省 {raw} − {compressed} = {answer} 字节。", answer,
            _mistakes=_choices(dict_omitted=raw-repeats,dict_no_code=raw-repeats-size,
                               compressed_total=compressed,word_total=raw))
    raw, percent = 20*r.randint(10, 600), 5*r.randint(1, 19)
    saved = raw * percent // 100
    return Item(
        f"Compression reduces a file from {raw} bytes to {raw-saved} bytes. What percentage of the original size is saved?",
        "%", "先求节省的字节数，再除以原始大小。题目问节省比例，注意区分剩余比例。",
        f"省下 {raw} − {raw-saved} = {saved} 字节。节省比例为 {saved} ÷ {raw} × 100% = {percent}%。",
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


def _chapter_rng(topic, seed):
    rng = Random(f"9618-ch1-v1:{topic}:{seed}")
    return rng, rng.randrange(4)


def skill_for(topic, seed):
    """Stable grouping of old short-answer variants, including pre-guide receipts."""
    return _chapter_rng(topic,seed)[1] if topic in TOPICS else 4


def make(topic: str, seed: str) -> Item:
    if not isinstance(topic, str) or topic not in PRACTICE_TOPICS or not isinstance(seed, str):
        raise ValueError("请指定已支持的考点和字符串种子。")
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
        raise ValueError("请用不超过 32 个字符填写简短答案。")
    value = raw.translate(_KEYBOARD).strip(" ")
    if item._notation == "letter":
        if not re.fullmatch("[A-Za-z]", value):
            raise ValueError("请输入一个英文字母，注意大小写。")
        return value == item.answer
    if item._notation in ("binary", "hex"):
        binary = item._notation == "binary"
        width = len(item.answer)
        pattern = r"(?:0[bB])?[01](?: *[01])*" if binary else r"(?:0[xX])?[0-9a-fA-F]+"
        digits = value[2:] if value[:2].lower() == ("0b" if binary else "0x") else value
        digits = digits.replace(" ", "")
        if not re.fullmatch(pattern, value) or len(digits) != width:
            base = "二" if binary else "十六"
            raise ValueError(f"请输入正好 {width} 位{base}进制数，保留前导零。")
        return digits.upper() == item.answer
    if item.unit == "%" and value.endswith("%"):
        value = value[:-1].rstrip(" ")
    if not _INTEGER.fullmatch(value):
        raise ValueError("请输入十进制整数，不要附加单位或算式。")
    integer = value.split(".")[0].replace(",", "").replace(" ", "")
    if item.options and not 1<=int(integer)<=len(item.options):
        raise ValueError(f"请选择 1 到 {len(item.options)} 之间的选项。")
    return int(integer) == int(item.answer)
