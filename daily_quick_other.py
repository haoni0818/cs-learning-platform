"""Short mental calculations for selected non-Chapter 1 Daily Three variants.

Match the ordinary template selection. Reuse unchanged variants verbatim so
Boolean expressions, parity checks and date questions retain their full range.
Only the caller decides which version a learner's existing session should use.
"""
from __future__ import annotations

from random import Random
from typing import TYPE_CHECKING

import daily_logic
import daily_theory

if TYPE_CHECKING:
    from daily_items import Item


def _question(prompt, unit, hint, explanation, answer):
    from daily_items import Item
    return Item(prompt, unit, hint, explanation, str(answer))


def _buses(r, mode):
    if mode == 0:
        width = r.randint(3, 8)
        data = r.choice((8, 16, 32))
        size = 1 << width
        return _question(
            f"A small CPU has an address bus of {width} bits and a data bus of {data} bits. "
            "Each address selects one byte. How many bytes can it address?",
            "bytes", "Each address bit doubles the number of possible addresses.",
            f"The address bus gives 2^{width} = {size} addresses. Each selects one byte, "
            f"so the capacity is {size} bytes. The data bus controls transfer size.", size)
    if mode == 1:
        width = r.choice((16, 32, 64))
        count = r.randint(5, 24)
        per_cycle = width // 8
        whole, remainder = divmod(count, per_cycle)
        cycles = whole + bool(remainder)
        extra = "Round up for the partial transfer." if remainder else "All transfers are full."
        return _question(
            f"A {width}-bit data bus transfers one word per cycle. "
            f"How many cycles are needed to send {count} bytes? The final word may be padded.",
            "cycles", "Find the number of bytes per transfer. Count any partial transfer as a full cycle.",
            f"Each cycle carries {width} ÷ 8 = {per_cycle} bytes. "
            f"{count} ÷ {per_cycle} gives {whole} with remainder {remainder}. {extra} "
            f"Cycles needed = {cycles}.", cycles)
    count = r.randint(5, 128)
    width = (count - 1).bit_length()
    return _question(
        f"A controller must address {count} memory locations. "
        "What is the minimum address bus width in bits?",
        "bits", "Double the number of possible addresses until there are enough.",
        f"With {width - 1} bits there are only {1 << (width - 1)} addresses. "
        f"With {width} bits there are {1 << width}, enough for all {count} locations.", width)


def _cache(r):
    total = r.randint(4, 7)
    hits = r.randint(1, total - 1)
    misses = total - hits
    hit_time, miss_time = r.randint(1, 3), r.choice((5, 6, 8, 10))
    elapsed = hits * hit_time + misses * miss_time
    return _question(
        f"A CPU makes {total} sequential memory accesses with {hits} cache {'hit' if hits == 1 else 'hits'}. "
        f"A hit takes {hit_time} ns. A miss takes {miss_time} ns in total. "
        "How long do all the accesses take, with no overlap?",
        "ns", "Count the misses first. Each miss time already includes the cache lookup.",
        f"Misses = {total} − {hits} = {misses}. "
        f"Total time = {hits} × {hit_time} + {misses} × {miss_time} = {elapsed} ns.", elapsed)


def _expression(r, mode):
    divisor = r.randint(3, 7)
    if mode == 0:
        quotient = r.randint(2, 5)
        remainder = r.randrange(divisor)
        n = quotient * divisor + remainder
        return _question(
            f"N ← {n}\nD ← {divisor}\nWhat is the value of DIV(N, D) + MOD(N, D)?",
            "integer", "Use the same two numbers to find the whole quotient and the remainder.",
            f"{n} = {quotient} × {divisor} + {remainder}. "
            f"DIV gives {quotient} and MOD gives {remainder}. Their sum is {quotient + remainder}.",
            quotient + remainder)
    a, b = r.randint(2, 8), r.randint(1, 4)
    factor = r.choice((2, 3))
    product = (a + b) * factor
    answer = product % divisor
    return _question(
        f"A ← {a}\nB ← {b}\nWhat is the value of MOD((A + B) * {factor}, {divisor})?",
        "integer", "Add inside the brackets, multiply, then find the remainder.",
        f"({a} + {b}) × {factor} = {product}. Dividing {product} by {divisor} "
        f"leaves a remainder of {answer}.", answer)


def _check_digit(r):
    digits = [r.randint(1, 6), r.randint(0, 6), r.randint(0, 6)]
    weights = r.sample((1, 2, 3), 3)
    code = "".join(map(str, digits))
    terms = [d * w for d, w in zip(digits, weights)]
    total = sum(terms)
    answer = (-total) % 10
    return _question(
        f"The digits of {code} have weights {', '.join(map(str, weights))} from left to right. "
        "Which check digit must be added to the weighted sum to make a multiple of 10?",
        "digit", "Multiply each digit by its weight. If the sum already ends in zero, use 0.",
        f"The products add up to {terms[0]} + {terms[1]} + {terms[2]} = {total}. "
        f"Adding {answer} gives {total + answer}, a multiple of 10.", answer)


def _time(r, mode):
    if mode == 0:
        hour = r.choice((r.randrange(24), 22, 23))
        minute = 5 * r.randint(1, 11)
        elapsed = 5 * r.randint(3, 18)
        carry, remaining = divmod(minute + elapsed, 60)
        result = (hour + carry) % 24
        return _question(
            f"A 24-hour clock reads {hour:02d}:{minute:02d}. It advances {elapsed} minutes. "
            "What is the new hour field (0 to 23)?",
            "hour", "Carry each complete hour from the minutes. The hour after 23 is 00.",
            f"{minute} + {elapsed} = {minute + elapsed} minutes. "
            f"Carry {carry} to the hour field. MOD({hour} + {carry}, 24) = {result}. "
            f"The clock reads {result:02d}:{remaining:02d}.", result)
    start = r.randint(1, 5)
    seconds = 5 * r.randrange(12)
    elapsed = 5 * r.randint(1, 11)
    borrow = seconds < elapsed
    field = seconds + 60 if borrow else seconds
    result = field - elapsed
    work = (f"Borrow one minute. {seconds} + 60 = {field} seconds."
            if borrow else "There are enough seconds without borrowing a minute.")
    return _question(
        f"A countdown starts at {start:02d}:{seconds:02d} (minutes and seconds). "
        f"After {elapsed} seconds, what is the seconds field (0 to 59)?",
        "seconds", "If the seconds field is too small, borrow 60 seconds from the minutes.",
        f"{work} {field} − {elapsed} = {result}. "
        f"The timer reads {start - int(borrow):02d}:{result:02d}.", result)


def make(topic: str, seed: str) -> Item | None:
    """Return the quick version for an affected topic, otherwise defer to the caller."""
    key = f"9618-as-v1:{topic}:{seed}"
    if topic in ("处理器结构与总线", "处理器性能"):
        r = Random(key)
        mode = r.randrange(3)
        if topic == "处理器结构与总线":
            return _buses(r, mode)
        if mode == 1:
            return _cache(r)
        return daily_theory.BUILDERS[topic](Random(key))
    if topic in ("表达式求值", "输入检查与校验", "日期与时间运算"):
        r = Random(key)
        mode = r.randrange(4)
        if topic == "表达式求值" and mode < 2:
            return _expression(r, mode)
        if topic == "输入检查与校验" and mode == 0:
            return _check_digit(r)
        if topic == "日期与时间运算" and mode < 2:
            return _time(r, mode)
        return daily_logic.BUILDERS[topic](Random(key))
    return None
