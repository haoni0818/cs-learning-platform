"""Short Chapter 1 retrieval practice. Variant numbers match daily_items v1."""
from __future__ import annotations

import daily_items as original
import daily_network
import daily_quick_other

# The upper positive bit of an existing non-negative PostgreSQL integer
# records the generator used. Old receipts retain their exact seed and answer.
BASE = 1 << 30


def _item(prompt, unit, hint, worked, answer, **errors):
    # A single value can fit two misconceptions. Avoid assigning either diagnosis.
    values = tuple(errors.values())
    mistakes = tuple((key, str(value)) for key, value in errors.items()
                     if value is not None and value != answer and values.count(value) == 1)
    return original.Item(prompt, unit, hint, worked, str(answer), _mistakes=mistakes)


def _numbers(rng, variant):
    if variant:
        # Binary, two-digit hex and BCD are already single-byte tasks.
        return original._numbers(rng, variant)
    blocks = rng.choice((1, 2, 3, 4, 5, 6, 8, 10, 20))
    extra = 24 * blocks
    return _item(
        f"How many more bytes are in {blocks} KiB than in {blocks} kB?", "bytes",
        "Compare one KiB with one kB first. Multiply only the difference.",
        f"1 KiB − 1 kB = 1024 − 1000 = 24 bytes. The difference is {blocks} × 24 = {extra} bytes.",
        extra, same_prefix=0, one_block=24, binary_total=1024*blocks, decimal_total=1000*blocks)


def _signed(rng, variant):
    if variant != 3:
        return original._signed(rng, variant)
    # Start with a round overflow total. Neither input may exceed signed +127.
    total = rng.choice((128, 136, 144, 152, 160, 176, 184, 200, 208, 216, 224, 240))
    a = rng.randrange(max(8, total - 120), 121, 8)
    b = total - a
    signed = total - 256
    return _item(
        f"An 8-bit two's complement adder adds +{a} and +{b} and keeps the low 8 bits. "
        "What signed denary value is stored?", "denary",
        "The largest positive value is 127. If the sign bit is set, subtract 256 from the unsigned sum.",
        f"{a} + {b} = {total}, above 127. The stored bits {total:08b} represent {total} − 256 = {signed}.",
        signed, unsigned_sum=total, sign_only=128-total, saturate_sum=127)


def _characters(rng, variant):
    if variant < 2:
        return original._characters(rng, variant)
    if variant == 2:
        letters, han = rng.randint(2, 12), rng.randint(1, 6)
        size = letters + han * 3
        return _item(
            f"A UTF-8 label contains only {letters} ASCII letters (1 byte each) and {han} Chinese "
            f"character{'s' if han != 1 else ''} (3 bytes each). How many bytes does it use?", "bytes",
            "Count the bytes for each group separately, then add them.",
            f"The ASCII letters use {letters} bytes. The other group uses {han} × 3 = {han*3} bytes. "
            f"Total size = {letters} + {han*3} = {size} bytes.",
            size, count_chars=letters+han, double_chars=2*(letters+han),
            all_triple=3*(letters+han), only_han=3*han, only_ascii=letters)
    groups, tail = rng.randint(1, 3), rng.randint(1, 7)
    count = 8 * groups + tail
    # Eight 7-bit codes fit in seven bytes. The last 1..7 codes need one byte each.
    size = 7 * groups + tail
    return _item(
        f"Pack {count} 7-bit ASCII codes together. Only the last byte may have unused bits. How many whole bytes are needed?",
        "bytes", "Each group of eight codes fits in seven bytes. Round up only the final partial byte.",
        f"The first {8*groups} codes use {7*groups} bytes. Pack the remaining {tail} × 7 = {7*tail} bits "
        f"into {tail} B. Total = {7*groups} + {tail} = {size} bytes.",
        size, pack_floor=size-1, pack_bits=7*count, byte_each=count)


def _images(rng, variant):
    if variant == 0:
        power = 1 << rng.randint(2, 7)
        colours = power + rng.choice((0, 1, rng.randint(2, power - 1)))
        depth = (colours - 1).bit_length()
        return _item(
            f"A bitmap uses {colours} colours. What is the minimum fixed colour depth?", "bits per pixel",
            "Each extra bit doubles the number of colours. Stop as soon as every colour has a code.",
            f"With {depth-1} {'bit' if depth == 2 else 'bits'} there are {1 << (depth-1)} codes. "
            f"With {depth} bits there are {1 << depth}, "
            f"enough for {colours} colours. The minimum is {depth} bits per pixel.",
            depth, colour_count=colours, depth_floor=depth-1 if colours != power else None,
            depth_extra=depth+1 if colours == power else None)
    header = rng.choice((8, 16, 24, 32))
    if variant == 1:
        count, size = rng.randint(2, 6), rng.choice((1, 2, 4))
        record = 3 * size + 3
        raw = count * record
        return _item(
            f"A vector file has a header of {header} bytes and {count} circles. Each circle stores x, y "
            f"and radius ({size} B each) and a 3-byte RGB fill. How many bytes does the file use?", "bytes",
            "Find the size of one circle first. Include its fill colour. Add the file header once.",
            f"One circle uses 3 × {size} + 3 = {record} bytes. The file uses "
            f"{count} × {record} + {header} = {raw+header} bytes.",
            raw+header, omit_header=raw, omit_fill=header+count*3*size,
            repeat_header=count*(header+record), one_record=record)
    # One row of eight pixels occupies exactly 'depth' bytes, even when packed.
    depth = rng.choice((1, 2, 4, 8, 16, 24))
    height = rng.randint(2, 4 if depth >= 16 else 8)
    raw = height * depth
    total = raw + header
    depth_label = "1 bit" if depth == 1 else f"{depth} bits"
    if variant == 2:
        return _item(
            f"An uncompressed icon is 8 × {height} pixels at {depth_label} per pixel. "
            f"The header takes {header} bytes. Find the file size in bytes, assuming no padding.", "bytes",
            "Convert one row of eight pixels to bytes first. Then count the rows and add the header.",
            f"One row uses 8 × {depth} ÷ 8 = {depth} B. The {height} rows use {raw} B. "
            f"File size = {raw} + {header} = {total} bytes.",
            total, omit_header=raw, pixels_bits=raw*8+header, bitmap_bits=raw*8,
            header_as_bits=raw+header//8)
    return _item(
        f"A file of {total} bytes contains only a header of {header} bytes and an uncompressed icon "
        f"measuring 8 × {height} pixels. Find its fixed colour depth, assuming no padding.", "bits per pixel",
        "Remove the header and find the bytes per row. Each row is eight pixels wide.",
        f"Pixel data = {total} − {header} = {raw} B. Each row uses {raw} ÷ {height} = {depth} B. "
        f"That is {depth} × 8 bits for 8 pixels, giving {depth_label} per pixel.",
        depth, depth_bytes=original._exact(depth, 8), depth_total=raw*8, depth_size=raw)


def _audio(rng, variant):
    if variant == 0:
        bits = rng.randint(2, 10)
        levels = 1 << bits
        return _item(
            f"Each sound sample uses {bits} bits. How many amplitude levels are possible?", "levels",
            "Start with two levels for one bit. Double the number for each extra bit.",
            f"Each bit has two possible values. {bits} bits give 2^{bits} = {levels} levels, including zero.",
            levels, highest_code=levels-1, bits_for_levels=bits)
    rate = rng.choice((8, 10, 12, 16, 20, 24))
    if variant == 1:
        ms = rng.choice((2, 3, 4, 5, 10))
        samples = rate * ms
        return _item(
            f"A recorder has two channels, left and right. It samples each at {rate} kHz for {ms} ms. "
            "How many samples are on the left channel?", "samples",
            "A rate of 1 kHz means one sample per millisecond on each channel.",
            f"{rate} kHz gives {rate} samples per ms. The left channel has {rate} × {ms} = {samples} samples.",
            samples, both_channels=2*samples, sample_scale=samples*1000)
    if variant == 2:
        ms, bits = rng.choice((2, 5, 10)), rng.choice((8, 16))
        channel = rate * ms * (bits // 8)
        size = 2 * channel
        return _item(
            f"A sound clip lasts {ms} ms and has two channels. Each channel is sampled at {rate} kHz "
            f"({rate} samples per ms) using {bits} bits per sample. "
            "How many bytes of uncompressed audio are needed for both channels in total?", "bytes",
            "Find the number of samples in one channel first. Convert bits per sample to bytes.",
            f"{rate} kHz gives {rate} samples per ms. One channel uses {rate} × {ms} × {bits//8} = "
            f"{channel} B. Both channels use {channel} × 2 = {size} bytes.",
            size, mono_only=channel, audio_bits=size*8, no_depth=original._exact(size, bits),
            divide_twice=original._exact(size, 8))
    seconds = rng.randint(2, 8)
    bits = rng.choice((8, 16)) if rate <= 12 else 8
    per_second = rate * (bits // 8)
    total = seconds * per_second
    return _item(
        f"A recording has one channel and contains {total} kB of uncompressed audio at {rate} kHz and {bits} bits per sample. "
        "How long is it in seconds? Use 1 kB = 1000 bytes.", "seconds",
        "Convert bits per sample to bytes. The kilo prefixes in kHz and kB cancel.",
        f"The recorder stores {rate} × {bits//8} = {per_second} kB each second. "
        f"Duration = {total} ÷ {per_second} = {seconds} seconds.",
        seconds, duration_stereo=original._exact(seconds, 2), duration_bytes=original._exact(seconds, 8),
        duration_bits=seconds*8, duration_khz=seconds*1000)


def _compression(rng, variant):
    if variant == 0:
        return original._compression(rng, variant)
    if variant == 1:
        full, rem = rng.randint(1, 6), rng.choice((0, 1, 2, 5, 10, 14))
        count = full * 15 + rem
        size = full + int(rem > 0)
        return _item(
            f"A row has {count} identical pixels. One RLE byte stores a colour and a count from 1 to 15. "
            "What is the minimum size in bytes?", "bytes",
            "Fill each run with 15 pixels if possible. Check whether any pixels remain.",
            f"{count} = {full} × 15 + {rem}. "
            + ("The remainder needs one extra run. " if rem else "All runs are full. ")
            + f"The minimum is {size} {'byte' if size == 1 else 'bytes'}.",
            size, run_remainder=full if rem else None, run_extra=full+1 if not rem else None,
            run_pixel=count)
    if variant == 2:
        size, repeats = rng.randint(4, 9), rng.randint(3, 8)
        raw = size * repeats
        packed = size + 1 + repeats
        return _item(
            f"A word of {size} bytes occurs {repeats} times. Replace each occurrence with a 1-byte code. "
            "Store the word and its code once in a dictionary. How many bytes are saved?", "bytes",
            "Compare the original words with the replacement codes plus one dictionary entry.",
            f"Original = {size} × {repeats} = {raw} B. Compressed = {repeats} + {size} + 1 = {packed} B. "
            f"Saving = {raw} − {packed} = {raw-packed} bytes.",
            raw-packed, dict_omitted=raw-repeats, dict_no_code=raw-repeats-size,
            compressed_total=packed, word_total=raw)
    raw = rng.choice((20, 40, 60, 80, 200))
    percent = rng.choice((10, 20, 25, 30, 40, 60, 70, 75, 80, 90))
    saved = raw * percent // 100
    packed = raw - saved
    return _item(
        f"Compression reduces a file from {raw} bytes to {packed} bytes. "
        "What percentage of the original size is saved?", "%",
        "Subtract to find the saving. Express it as a fraction of the original size.",
        f"The saving is {raw} − {packed} = {saved} bytes. "
        f"That is {saved} ÷ {raw} × 100% = {percent}%.",
        percent, remaining_percent=100-percent, saved_bytes=saved,
        changed_base=original._exact(saved*100, packed))


BUILDERS = {
    "数制与单位": _numbers, "补码运算": _signed, "字符编码": _characters,
    "图像表示": _images, "声音采样": _audio, "数据压缩": _compression,
}


def make(topic, seed):
    if topic in BUILDERS:
        rng, skill = original._chapter_rng(topic, seed)
        return BUILDERS[topic](rng, skill)
    if topic in daily_network.TOPICS:
        return daily_network.make(topic, seed)
    return daily_quick_other.make(topic, seed) or original.make(topic, seed)
