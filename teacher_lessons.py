"""Original classroom starters. Only stable syllabus keys select the content.

The projector needs no receipt, account, daily seed or assessment data. Keep
the solution separate from the visible problem, including its optional choices.
"""
from typing import NamedTuple


class _Starter(NamedTuple):
    prompt: str
    solution: str
    unit: str = ""
    options: tuple[str, ...] = ()


# Each row follows the four corresponding chapter_run.SKILLS in order.
_CHAPTER = {
    "数制与单位": (
        _Starter(
            "A drive has exactly 1 KiB free. A download needs 1 kB of data and a 20-byte header. "
            "How much space will be left?",
            "4 bytes. The drive has 1,024 bytes free. The download takes 1,000 + 20 = 1,020 bytes.",
            "bytes"),
        _Starter(
            "A beacon must send denary 18 as an unsigned byte. It sends 10010 and the receiver "
            "rejects the length. Which eight bits should it send?",
            "00010010. The 16 and 2 positions are set. Three leading zeros fill the byte without changing its value.",
            "8 bits"),
        _Starter(
            "A converter prints 514 for the binary byte 0101 1110. What should its two hexadecimal digits be?",
            "5E. The left four bits give 5. The right four give 14, which takes just one hexadecimal digit, E.",
            "2 hex digits"),
        _Starter(
            "A till must store 25 in 8421 BCD. A programmer writes 0001 1001. What should replace it?",
            "0010 0101. Encode 2 and 5 separately. The proposed byte is pure binary for 25, but its BCD digits read 19.",
            "8 bits"),
    ),
    "补码运算": (
        _Starter(
            "An 8-bit register holds 1111 1111. Which value does it represent in ones’ complement?",
            "Negative zero. Inverting all eight bits gives positive zero. In this system −1 would be 1111 1110.",
            options=("−1", "Negative zero", "+255")),
        _Starter(
            "To store −5 in 8-bit two’s complement, a student flips 0000 0101 to 1111 1010 and stops. "
            "Finish the conversion.",
            "1111 1011. After inverting the bits of +5, add 1. The intermediate result 1111 1010 represents −6.",
            "8 bits"),
        _Starter(
            "A debugger shows 1000 0001 as unsigned 129. Switch to 8-bit two’s complement without changing "
            "any bits. What denary value appears?",
            "−127. The first bit now contributes −128. The only other set bit adds 1, giving −128 + 1 = −127.",
            "denary"),
        _Starter(
            "An 8-bit adder computes 0111 1111 + 0000 0001. Which of the carry and signed overflow flags are set?",
            "Signed overflow only. The sum 128 is outside the signed range. The result 1000 0000 means −128 "
            "in two’s complement, and there is no carry out of the eighth bit.",
            options=("Carry only", "Signed overflow only", "Both", "Neither")),
    ),
    "字符编码": (
        _Starter(
            "In 7-bit ASCII, A is 1000001. A keyboard sends 1000010 for C. What code should it send?",
            "1000011. The letters have consecutive codes. B is one step after A and C is two steps after A.",
            "7 bits"),
        _Starter(
            "Lowercase g has ASCII code 103. A decoder prints uppercase E for code 101. Which character "
            "should appear instead?",
            "Lowercase e. Moving back two codes from g passes f and reaches e, still in the lowercase block.",
            "1 letter"),
        _Starter(
            "A field holds four bytes. CAFE fits in UTF-8. Replace the final E with É, which uses two bytes. "
            "How many bytes does CAFÉ need now?",
            "5 bytes. C, A and F use one byte each. Adding two for É gives 3 + 2 = 5, one byte over the limit.",
            "bytes"),
        _Starter(
            "A sensor packs nine 7-bit ASCII codes together. It adds zeros only after the last code. "
            "How many padding bits complete the final byte?",
            "1 bit. The first eight codes fill 56 bits, exactly seven bytes. The ninth fills seven bits of the next byte.",
            "bits"),
    ),
    "图像表示": (
        _Starter(
            "A game uses all 16 colours in its palette. A designer adds a seventeenth colour. "
            "What is the minimum fixed number of bits per pixel now?",
            "5 bits per pixel. Four bits give 16 codes, all in use. Five bits give 32 codes, enough for 17 colours.",
            "bits per pixel"),
        _Starter(
            "A vector icon stores a 6-byte header and two 5-byte line commands. A viewer zooms in to 200%. "
            "How large is the unchanged file?",
            "16 bytes. The viewer draws larger lines from the same commands. The file still uses 6 + 2 × 5 = 16 bytes.",
            "bytes"),
        _Starter(
            "An 8 × 4 black-and-white icon uses one bit per pixel. A designer budgets 32 bytes for the pixels. "
            "How many bytes are actually needed?",
            "4 bytes. Each row has eight pixels, so one row fits in one byte. Four rows take four bytes.",
            "bytes"),
        _Starter(
            "A file holds 16 pixels and a 4-byte header in 12 bytes total. All remaining bits store raw pixels "
            "at a fixed depth. What is the depth?",
            "4 bits per pixel. Removing the header leaves 8 bytes, or 64 bits. Divide those bits among 16 pixels.",
            "bits per pixel"),
    ),
    "声音采样": (
        _Starter(
            "A recorder stores 1 channel at 3 bits per sample, with levels 0 to 7. Switch to 2 bits. How many distinct levels are lost?",
            "4 levels. There are eight labels including zero. Two bits allow four labels, so four levels are lost.",
            "levels"),
        _Starter(
            "A clip has 1 channel sampled at 2 kHz for 5 ms. It plays through two speakers. "
            "How many samples does the file store?",
            "10 samples. At 2 kHz there are two samples per millisecond. Both speakers play the same stored channel.",
            "samples"),
        _Starter(
            "A recorder takes four samples on each of 2 channels at 16 bits per sample. "
            "How many bytes of raw audio reach the buffer?",
            "16 bytes. Two channels give eight samples in total. Each 16-bit sample uses two bytes, so 8 × 2 = 16.",
            "bytes"),
        _Starter(
            "A raw audio file has 1 channel and lasts 6 seconds at a playback rate of 2 kB/s. "
            "How long does it last at a playback rate of 4 kB/s?",
            "3 seconds. The file holds 2 × 6 = 12 kB. Doubling the playback rate halves the duration.",
            "seconds"),
    ),
    "数据压缩": (
        _Starter(
            "A row reads BBBWWB. An encoder sends (4,B) (2,W). Repair the run-length pairs using (count, colour).",
            "(3,B) (2,W) (1,B). The two white pixels break the black run. Combining the black runs would move "
            "the last black pixel."),
        _Starter(
            "Each RLE pair holds one colour and a count from 1 to 7. A strip has 14 blue pixels followed by "
            "one red pixel. How many pairs are needed at minimum?",
            "3 pairs. Two runs of seven cover the blue pixels exactly. The red pixel needs its own pair.",
            "pairs"),
        _Starter(
            "A dictionary entry costs 4 bytes. Each use replaces a 3-byte word with a 1-byte code. "
            "How many uses are needed before the file gets smaller?",
            "3 uses. Each replacement saves two bytes. Two uses only cover the four-byte entry. "
            "The third gives a net saving of two bytes.",
            "uses"),
        _Starter(
            "A file shrinks from 40 kB to 10 kB. A report says ‘25% saved’. What percentage should it report?",
            "75% saved. The remaining 10 kB is one quarter of the original. The other three quarters were removed.",
            "%"),
    ),
}


# Non-Chapter 1 daily topics share skill index 4.
_OTHER = {
    "Stack": _Starter(
        "A stack uses S[0:3]. Top is the index of the next free slot and Top = 2. "
        "Which slot should POP read, and what will Top become?",
        "Read S[1] and leave Top at 1. Decrement first because S[2] is free. S[1] holds the most recent item."),
    "Circular queue": _Starter(
        "In Q[0:3], Front points to the next item out and Rear to the next index for insertion. "
        "All four slots can be used. Front = Rear = 2. What can you conclude?",
        "Either full or empty. Four insertions from empty bring Rear back to 2. A count distinguishes "
        "four stored items from zero.",
        options=("Definitely empty", "Definitely full", "Either full or empty")),
    "Linked list": _Starter(
        "Node A points to B. To insert X between them, a program sets A.next ← X, then X.next ← A.next. "
        "What goes wrong and how can you fix it?",
        "X points to itself. Save the original link first with X.next ← A.next, then set A.next ← X. "
        "The chain is now A → X → B."),
    "Arrays": _Starter(
        "A[1:4] holds [2, 4, 6, 8]. To shift the first three values right, a loop copies A[i] to A[i+1] "
        "for i = 1, 2, 3. What goes wrong?",
        "The result is [2, 2, 2, 2]. The first two writes overwrite values still needed. Copy in order 3, 2, 1 to get [2, 2, 4, 6]."),
    "Records": _Starter(
        "Each Book record stores a title and a price. A sort swaps only the prices of two books. "
        "What must the swap move instead?",
        "Swap the whole records. Moving prices alone can leave them sorted but attached to the wrong titles."),
    "Files": _Starter(
        "A text log already holds yesterday’s readings. Which file mode adds today’s first line "
        "without losing those readings?",
        "APPEND. It writes at the end of the existing file. WRITE would clear its previous contents.",
        options=("READ", "WRITE", "APPEND")),
    "模块结构图": _Starter(
        "A structure chart shows Main directly calling both ReadData and PrintData. "
        "Can you tell which call happens first from those two links alone?",
        "No. The links identify the caller and its submodules. Check the sequence of calls in Main to find the order."),
    "跟踪表": _Starter(
        "X starts at 3 and Y at 8. A swap runs X ← Y followed by Y ← X. What values go in the last trace row?",
        "X = 8 and Y = 8. The second line reads the updated X. Save the original X in a temporary variable before the first line."),
    "Constructs and loops": _Starter(
        "A machine must take one reading before it can decide whether to stop. Which loop tests for completion "
        "after running its body?",
        "REPEAT…UNTIL. Its first reading is unconditional. The test at the end can stop the loop after that reading.",
        options=("WHILE…ENDWHILE", "REPEAT…UNTIL")),
    "表达式求值": _Starter(
        "A program splits 17 tokens into packs of 5. It prints DIV(17, 5) as the number left over. "
        "Which expression and value should replace it?",
        "MOD(17, 5) gives 2. Three whole packs use 15 tokens. DIV returns the number of packs, while MOD returns the remainder."),
    "条件分支": _Starter(
        "Two separate IFs run in order. If N ≥ 5, set Label to ‘large’. If N ≥ 2, set it to ‘medium’. "
        "What label remains for N = 6?",
        "‘medium’. Both conditions are true, so the second assignment replaces the first. "
        "Put the second IF inside the first IF’s ELSE branch to keep ‘large’."),
    "循环控制": _Starter(
        "A loop reads 4, 7, 0. Zero ends the input. The loop increments Count after each read and then tests "
        "for zero. It reports 3. Where should the increment go?",
        "Increment only when the value is nonzero. That counts 4 and 7, giving 2. The zero is a stop signal."),
    "累计与统计": _Starter(
        "A weather station starts Max at 0. The only readings are −4, −1 and −3. "
        "What should Max be, and how would you initialise it?",
        "−1. Start Max at the first reading, −4. Zero would stay larger than every reading even though it was never recorded."),
    "字符串处理": _Starter(
        "A parcel code is the string ‘AB007’. The printer must keep the last three characters, including "
        "both zeros. Which expression works?",
        "RIGHT(Code, 3) returns ‘007’. Converting those characters to an integer would lose both leading zeros.",
        options=("LEFT(Code, 3)", "RIGHT(Code, 3)", "LENGTH(Code)")),
    "子程序接口": _Starter(
        "A caller uses IF IsFull(Count) THEN. Count is an integer. What type must the function return?",
        "BOOLEAN. Count supplies a number to the function. The condition needs the function’s result to be TRUE or FALSE.",
        options=("INTEGER", "BOOLEAN", "STRING")),
    "参数传递与作用域": _Starter(
        "N starts at 5. A procedure receives N as BYVAL X and sets X ← X + 1. "
        "What does the caller print for N after the call?",
        "5. X is a local copy and becomes 6. Passing N by reference instead would let the assignment change N."),
    "输入检查与校验": _Starter(
        "A check digit from 0 to 9 must make a digit sum divisible by 10. The sum so far is 20. "
        "What digit should be appended?",
        "0. The sum is already divisible by 10. Adding zero keeps it valid, and 10 cannot fit in one digit.",
        "digit"),
    "日期与时间运算": _Starter(
        "A recording starts at 23:58 and lasts five minutes. The clock runs normally. "
        "What time and day should the end stamp show?",
        "00:03 on the next day. Two minutes reach midnight. The remaining three minutes belong to the new date."),
    "IP 地址与子网": _Starter(
        "Two devices use 192.0.2.126/25 and 192.0.2.129/25. The first three octets match. "
        "Are they on the same subnet?",
        "No. The /25 prefix includes the first bit of the last octet. The first address is in the 0–127 block "
        "and the second in the 128–255 block."),
    "逻辑门的功能": _Starter(
        "A lamp should light when exactly one of two switches is on. An OR gate passes three input tests. "
        "Which input pair exposes the fault?",
        "11. OR gives 1 when both switches are on. The required output is 0 for that pair, so use XOR."),
    "逻辑电路与表达式": _Starter(
        "The alarm should sound exactly when armed and at least one door is open. A means armed. "
        "B and C are the two door-open signals. Which expression works?",
        "A AND (B OR C). Combining the door signals first makes A control both. "
        "In (A AND B) OR C, opening door C alone could trigger a disarmed alarm.",
        options=("(A AND B) OR C", "A AND (B OR C)", "A AND B AND C")),
    "真值表推演": _Starter(
        "Read rows AB in order 00, 01, 10, 11. What four output bits does A AND (B OR NOT B) produce?",
        "0011. In each row, B OR NOT B is 1. AND with 1 preserves A, so the output follows A.",
        "4 bits"),
    "真值表反推与纠错": _Starter(
        "An AND gate has been labelled NAND. For inputs 00, 01, 10, 11 the recorded outputs are 0, 0, 0, 1. "
        "How many rows must change to match the label?",
        "All four rows. NAND inverts every AND result, so the corrected output column is 1, 1, 1, 0.",
        "rows"),
    "处理器结构与总线": _Starter(
        "A device has an 8-bit address bus and one byte per address. Only the data bus is widened from "
        "8 to 16 bits. How many distinct addresses can it now select?",
        "256 addresses. The eight address bits still give 2⁸ choices. The wider data bus changes how many "
        "bits can travel together.",
        "addresses"),
    "处理器性能": _Starter(
        "Chip A runs at 2 GHz and needs 8 cycles for a task. Chip B runs at 3 GHz and needs 15 cycles "
        "for the same task. Which finishes first?",
        "Chip A. It runs two cycles per nanosecond, so it takes 4 ns. Chip B needs 15 ÷ 3 = 5 ns despite its higher clock rate."),
    "指令与寻址方式": _Starter(
        "Memory location 12 holds 7. A load instruction has operand 12. "
        "What values would immediate and direct addressing load?",
        "Immediate loads 12, the operand itself. Direct uses 12 as the address and reads 7 from that location."),
    "移位与按位操作": _Starter(
        "Logically shift unsigned 1000 0011 one place left in an 8-bit register. "
        "Why is the stored result much smaller than the original?",
        "0000 0110, or 6. The leftmost 1 falls outside the register and a zero enters at the right. "
        "The full doubled value needs nine bits.",
        "8 bits"),
    "进程与内存管理": _Starter(
        "A process fills one 4 KiB page exactly. It needs one more byte. "
        "How many 4 KiB pages does it need in total?",
        "2 pages. The first page is full, so even one extra byte needs a second page. The unused space is inside that page.",
        "pages"),
    "输入校验与核对": _Starter(
        "A source sheet says 34. An operator enters 43 twice. The system checks the range 0–50 and compares "
        "the two entries. Which checks pass?",
        "Both pass. 43 is in range and both entries match. Comparing the entry with the original sheet would reveal the error.",
        options=("Range only", "Double entry only", "Both", "Neither")),
    "传输检错": _Starter(
        "A block including its even parity bit is sent as 1010 and arrives as 1001. "
        "Will the parity check detect this change?",
        "No. Both blocks have two ones. The two flipped bits preserve even parity, so the damaged block passes."),
    "软件许可与版权": _Starter(
        "A licence caps simultaneous users at four. Three people are using the app and two more have it "
        "installed but closed. Can both start now?",
        "No. Only one more person can use the app at a time. Opening it for both would take the total to five."),
    "SQL 条件查询与统计": _Starter(
        "Three rows have Price values 5, NULL and 0. What do COUNT(*) and COUNT(Price) return?",
        "COUNT(*) returns 3 because it counts rows. COUNT(Price) returns 2 because zero is a value and NULL is excluded."),
    "SQL 多表查询": _Starter(
        "A table has two orders. One has three matching order lines and one has none. "
        "How many rows does an INNER JOIN on order ID return?",
        "3 rows. The first order has three matches, each producing one row. The order without a match contributes nothing.",
        "rows"),
    "SQL 分组统计": _Starter(
        "A query groups sales by shop. Keep only shops with at least five sales. "
        "Which clause should filter the counts?",
        "HAVING COUNT(*) >= 5. HAVING tests each group after counting. WHERE filters individual sales before grouping.",
        options=("WHERE COUNT(*) >= 5", "HAVING COUNT(*) >= 5", "ORDER BY COUNT(*)")),
}


def lesson(topic, skill):
    """Look up one supported topic and skill. Callers can safely redact the copy."""
    if not isinstance(topic, str) or type(skill) is not int:
        return None
    if skill == 4:
        item = _OTHER.get(topic)
    elif 0 <= skill < 4 and topic in _CHAPTER:
        item = _CHAPTER[topic][skill]
    else:
        return None
    if item is None:
        return None
    return dict(prompt=item.prompt, solution=item.solution, unit=item.unit, options=list(item.options))
