"""Small conceptual checks for unique distractors, never a claim about intent.

Only closed, version-stable codes are persisted. Public copy is independent of
the entered value, solution, grade and learner. No template parsing at runtime.
"""
from dataclasses import replace

import daily_items


# Each pair tests a method on a separate example, not the pending calculation.
# Index counts from zero. This is optional, ungraded browser-side practice.
_CHECKS = {
    "prefix": ("哪个前缀按 1024 进位？","kB","KiB",1,
               "KiB 是二进制前缀，kB 是十进制前缀。升到 M 级要分别再乘一次相应的进率。"),
    "difference": ("题目问 how many more，换成同一单位后要做什么？","求差","求和",0,
                   "用较大的总字节数减去较小的总字节数，两边都要乘给定的份数。"),
    "order": ("按除二取余法，最先得到的余数写在哪边？","左端","右端",1,
              "第一次的余数决定个位。再除一次得到更高一位，逐步往左填。"),
    "bcd": ("把十进制 37 写成 BCD 时，要分开处理哪两部分？","3 和 7","32 和 5",0,
            "BCD 按十进制数字逐个编码，每个数字各写四位。普通二进制才直接拆整个数的位权。"),
    "hex": ("把一个字节分成左右两组后，高四位写在哪里？","左边","右边",0,
            "每四位对应一位十六进制数。保持两组的先后顺序，组内也按从高到低的位权读取。"),
    "ones": ("从正数的定长二进制开始，哪一步得到负数的反码？","仅改最高位","全部位取反",1,
             "包括前导零在内，每一位都翻转。负数的补码还要在反码基础上加一。"),
    "twos": ("求负数的补码。把正数的全部位取反后，还要做什么？","加一","停止",0,
             "取反得到反码，再加一才是补码。运算全程保持题目要求的位宽。"),
    "signed": ("四位补码的最高位，位权是多少？","正八","负八",1,
               "最高位的位权为负，其他位仍取正位权。不能只拿走最高位，再给剩下的数加负号。"),
    "overflow": ("定长补码加法溢出后，寄存器保留什么？","低位结果","固定最大值",0,
                 "保留规定宽度的低位，再用带符号的规则解释。发生溢出时数学和可能超出可表示范围。"),
    "ascii": ("已知大写 D 的码值，算大写 F 的码值要往后走几步？","三步","两步",1,
              "D 到 E 一步，再到 F 一步。用起点码值加上步数，再按题意编码。"),
    "case": ("ASCII 里大写 M 和小写 m 的码值相同吗？","不同","相同",0,
             "大小写分别编码。每组内的英文字母连续，起始字母本身的偏移量是零。"),
    "utf": ("混有多种长度的 UTF-8 字符，先做哪一步？","数完字符直接当字节","按每类字节数分组",1,
            "分别用每类字符的数量乘以题中给出的字节数，然后把各类结果相加。"),
    "pack": ("连续存储 17 位数据，末尾不足一个字节时怎么办？","补齐最后一个字节","舍去剩余位",0,
             "每八位组成一个字节。只在整段数据的末尾补齐，保留全部有效位。"),
    "depth": ("三位恰好能表示八种颜色。换成九种颜色要加位吗？","不用","要",1,
              "位数决定可用编码数。选能容下所有颜色的最小位数，恰好够用也可以。"),
    "header": ("一个文件内有多个对象，题中的文件头要计多少次？","整个文件一次","每个对象一次",0,
               "文件头属于整个文件。先算对象或像素的数据总量，统一单位后加一次文件头。"),
    "object": ("圆的记录包含坐标、半径和填充色，哪部分按对象重复？","只有坐标","全部属性",1,
               "先列出一个圆的全部属性及字节数，再乘圆的数量。"),
    "bytes": ("把 24 bits 写成 bytes，该用哪种运算？","除以 8","乘以 8",0,
              "每八位组成一个字节。先标出当前结果的单位，再按目标单位决定乘除方向。"),
    "bpp": ("从像素数据的总字节数求每像素位数，先换成什么？","总像素数","像素数据的总位数",1,
            "字节数乘八得到总位数，除以宽乘高得到每个像素占的位数。文件头要先扣除。"),
    "levels": ("两位的编码从 00 到 11，共有多少种取值？","四种","三种",0,
               "把零也算进去。每多一位，可能的取值数量翻倍。"),
    "channel": ("只问左声道的样本数，需要再算右声道吗？","需要","不用",1,
                "每声道的采样率单独给出。只取左声道时，用每声道的采样率乘时长。"),
    "time": ("采样率写成每秒的次数后，时长应该用哪个单位？","秒","毫秒",0,
             "采样率用 Hz 时，时间用秒。把 kHz 乘一千，再把毫秒除以一千，两个因子正好抵消。"),
    "stereo": ("左右声道各存一份数据。算整段立体声音频时用哪一份？","只用左声道","左右声道相加",1,
               "题目给的是每声道采样率。两个声道各存一组样本，所以要合并两份数据。"),
    "khz": ("把 3 kHz 写成 Hz，要对数值做什么？","乘以一千","除以一千",0,
            "kHz 中的 k 表示一千。乘秒数之前，先把采样率写成每秒的采样次数。"),
    "sample": ("知道样本总数后，再乘什么能得到总位数？","再乘一次采样率","每个样本的位数",1,
               "样本个数乘每个样本占的位数，得到位数。题目若要求字节数，再做一次单位转换。"),
    "duration": ("总量用字节表示，求录音秒数还需要什么？","每秒字节数","每秒位数直接用",0,
                 "总字节数除以每秒字节数，剩下的单位就是秒。两边也可以都换成位。"),
    "runs": ("BWWB 中，开头和结尾的 B 能合在同一段吗？","能","不能",1,
             "游程编码只合并连续的相同符号。每一段都要保存长度和颜色。"),
    "limit": ("每段最多装十个像素，正好二十个同色像素需要几段？","两段","三段",0,
              "按最长段分组，只有还剩未编码像素时，才需要再开一段。"),
    "dict": ("字典压缩后的总量要包含什么？","只算替代码","字典和全部替代码",1,
             "既要保存原词和它的代码，也要保存每处出现时的代码。用原总量减去压缩后的总量。"),
    "saved": ("问节省了原大小的百分之几，分母应当是什么？","压缩前大小","压缩后大小",0,
              "用原大小和新大小的差除以原大小，再写成百分数。注意区分节省比例与剩余比例。"),
}

# Codes are shared only when the same advice is appropriate on both items.
_RULES = {
    "same_prefix": ("prefix","二进制与十进制前缀","请核对带 i 的单位和不带 i 的单位是否用了相同的进率。"),
    "one_block": ("difference","核对单位的份数","这个数值符合只比较一份时的差。再看两边各有多少份。"),
    "binary_total": ("difference","检查较小的一项","这个数值与较大一项的总字节数相同。题目还要求比较两项。"),
    "decimal_total": ("difference","还要比较两项","这个数值与十进制单位的总字节数相同。把两边的总量都列出来。"),
    "reverse_byte": ("order","检查二进制位序","请从个位开始核对。把余数从左往右直接抄写可能会颠倒位序。"),
    "bcd_for_binary": ("bcd","整数字与单个数位","这个写法符合逐个十进制数字编码的结果。先看题目要哪一种编码。"),
    "swapped_nibbles": ("hex","检查左右两组","请核对高四位与低四位在答案中的位置，保留高位的零。"),
    "reversed_hex": ("hex","检查读位方向","试着沿题面从左到右每四位分一组，保持原来的位序。"),
    "whole_bcd": ("bcd","BCD 逐位编码","这个写法符合把整个十进制数直接转成二进制的结果。核对题中的 BCD。"),
    "swapped_bcd": ("bcd","对齐十位与个位","检查十进制的十位数字对应哪四位，个位也应占完整的一组。"),
    "extra_one": ("ones","反码的最后一步","当前结果符合负数的补码。请检查题面中要求的是哪种表示。"),
    "missing_one": ("twos","检查取反后的操作","这个结果停在负数的反码。看看题目是否还要求下一步。"),
    "ones_sign": ("ones","检查要改变哪些位","这个写法符合只修改符号位的结果。核对反码的编码规则。"),
    "ones_positive": ("ones","核对正负号","这些位与正数的表示相同。请再读题目中的负号。"),
    "sign_magnitude": ("twos","符号位的含义","这个写法和符号加绝对值的结果一致。再核对题目要求的编码规则。"),
    "positive_bits": ("twos","核对正负号","这些位与正数的表示相同。请再次确认题目要表示哪个数。"),
    "unsigned_register": ("signed","最高位的位权","当前数值符合无符号读法。请按补码逐位标出位权。"),
    "sign_only": ("signed","检查负数的读法","这个数值与只把首位看作负号的结果相同。请标出最高位对总和的贡献。"),
    "drop_sign": ("signed","检查最高位","这个数值与低七位的和相同。看一下最高位是否也有贡献。"),
    "unsigned_sum": ("overflow","数学和与寄存器值","这个数值与两个操作数直接相加的结果相同。请按固定位宽重新读出存储的数。"),
    "saturate_sum": ("overflow","超过范围怎么办","检查题中的加法器如何处理溢出，注意 keeps the low 8 bits。"),
    "ascii_start": ("ascii","从已知字母走到目标","这个写法对应已给出的字母。再数一数到目标字母的距离。"),
    "ascii_offset": ("ascii","偏移量与码值","这个写法符合只转换字母间隔的结果。检查起点的码值。"),
    "ascii_lower": ("case","检查目标字母的大小写","这个编码对应的是小写字母。再看题目中的 Capital。"),
    "ascii_upper": ("case","检查字母大小写","请注意题面中的 lowercase，大小写的 ASCII 编码不同。"),
    "ascii_before": ("case","检查起点是否多算一步","请从给定字母开始标出偏移量，起点本身还没有向后移动。"),
    "count_chars": ("utf","字符数与字节数","这个数值与字符总数相同。核对每类字符各占多少字节。"),
    "double_chars": ("utf","核对变长编码","这个结果符合所有字符都占两字节时的情况。请使用题面给出的各类长度。"),
    "all_triple": ("utf","检查 ASCII 字符的长度","这个结果符合所有字符都占三字节时的情况。把两类字符分开算。"),
    "only_han": ("utf","还有另一类字符","请检查是否已计入所有 ASCII 字母占用的空间。"),
    "only_ascii": ("utf","还有另一类字符","请检查是否已计入汉字占用的空间。"),
    "pack_floor": ("pack","检查余下的位","这个数值符合只统计完整字节的情况。检查整段数据末尾还有没有未存下的位。"),
    "byte_each": ("pack","核对补位的位置","这个数值与每个字符单独占一个字节相同。注意题目中只在末尾补位的条件。"),
    "pack_bits": ("bytes","从位换成整字节","这个结果符合打包前的总位数。请核对单位及不满一个字节的余数。"),
    "colour_count": ("depth","颜色数与位数","检查题目要的是不同颜色的数量，还是存储一个颜色所需的位数。"),
    "depth_floor": ("depth","检查编码容量","按你填写的色深，算一算可表示多少种颜色，能否覆盖全部颜色。"),
    "depth_extra": ("depth","检查最小色深","试算少一位能表示多少种颜色，注意 minimum 这个条件。"),
    "omit_header": ("header","核对文件头","这个结果与数据部分的大小相同。请检查题目是否还给了文件头。"),
    "omit_fill": ("object","补全对象属性","检查每个圆的记录里是否包含填充色所占的空间。"),
    "repeat_header": ("header","文件头重复了吗","检查你是否把文件头也放进了每个圆的记录里。"),
    "one_record": ("object","从单个圆到整个文件","这个结果与一个圆的属性大小相同。请核对对象总数与文件头。"),
    "pixels_bits": ("bytes","相加前统一单位","请检查像素数据是否还按位计数，文件头已按字节给出。"),
    "bitmap_bits": ("bytes","核对像素数据和文件头","这个数值与图像的像素总位数相同。先核对单位，再检查文件头。"),
    "header_as_bits": ("header","文件头的单位","检查是否把文件头和像素数据一起除以八。先看文件头的单位。"),
    "depth_bytes": ("bpp","每像素的单位","这个结果与每个像素占的字节数相同。检查题面要求的单位。"),
    "depth_total": ("bpp","从整张图到一个像素","这个数值与像素数据的总位数相同。请再看图像的宽和高。"),
    "depth_size": ("bpp","文件大小与色深","这个数值符合像素数据的总字节数。目标是每个像素占的位数。"),
    "highest_code": ("levels","检查零值有没有计入","这个数值与最大的无符号码值相同。请核对共有多少个量化等级。"),
    "bits_for_levels": ("levels","位数与量化等级","这个数值与单个样本的位数相同。再算这些位能组合出多少种编码。"),
    "both_channels": ("channel","检查统计了几个声道","当前数值符合合并左右声道的结果。请再读题目最后一句。"),
    "sample_scale": ("time","核对毫秒与秒","检查采样率转换后，录音时长是否也换成了对应的时间单位。"),
    "sample_smaller": ("time","采样率和时间要配对","请核对从每毫秒到每秒的换算，避免只换了其中一个单位。"),
    "audio_bits": ("bytes","总位数与字节数","当前结果与整段音频的总位数相同。请核对最后一步要交的单位。"),
    "mono_only": ("stereo","检查声道数量","当前结果符合只计算一个声道的情况。请找出题中描述声道的词。"),
    "rate_khz": ("khz","采样率的单位","请检查是否把 kHz 直接当作了每秒的采样次数。"),
    "no_depth": ("sample","每个样本占多少位","检查是否把两个声道的样本总数直接除以了 8。先乘上每个样本的位数，再换算成字节。"),
    "divide_twice": ("bytes","检查换算次数","核对每一步的单位。已经换成字节的量无需再做同样的换算。"),
    "duration_khz": ("khz","采样率的进率","这个结果符合把 kHz 数值直接当成 Hz 的情况，检查每秒采样次数。"),
    "duration_stereo": ("duration","核对声道和时长","这个结果符合按双声道计算时长的情况。留意 mono。"),
    "duration_bytes": ("duration","分子和分母要配对","请核对数据大小按字节还是按位表示，再看每秒的数据量。"),
    "duration_bits": ("duration","换算后再求时长","重新给总大小和每秒数据量标出单位，避免多做一次位与字节的转换。"),
    "run_count": ("runs","段数与字节数","这个数值与游程段数相同。每一段需要存哪些内容？"),
    "raw_pixels": ("runs","原长度与编码长度","当前结果与原始像素个数相同。检查哪些连续的像素能合并。"),
    "separate_pixels": ("runs","寻找连续的同色像素","这个结果符合每个像素都单独存一段的情况。请试着合并连续的同色像素。"),
    "colours_only": ("runs","颜色种类与游程段数","相同颜色再次出现时，先检查中间有没有被另一种颜色隔开。"),
    "run_remainder": ("limit","最后一段装满了吗","请检查整除后剩下的像素是否也需要存储。"),
    "run_extra": ("limit","恰好装满的边界","按最长游程分组，检查最后有没有尚未存下的像素。"),
    "run_pixel": ("limit","像素数与游程数","连续同色像素能合成一段，请按题中允许的最大段长分组。"),
    "dict_omitted": ("dict","字典本身也占空间","当前结果与只扣除重复代码的情况相同。请再列出字典条目的大小。"),
    "dict_no_code": ("dict","检查字典条目的组成","检查字典里是否同时保存了原词和对应的代码。"),
    "compressed_total": ("dict","压缩后大小与节省量","这个数值与压缩后的总大小相同。请核对题目要求的量。"),
    "word_total": ("dict","计算净节省量","这个数值与原始数据大小相同。还需要考虑压缩后占用的空间。"),
    "remaining_percent": ("saved","剩余比例与节省比例","这个结果符合压缩后剩余的百分比，检查题中 saved 的含义。"),
    "saved_bytes": ("saved","字节数与百分比","这个数值与节省的字节数相同。请再检查答案要求的单位。"),
    "changed_base": ("saved","核对计算比例的分母","请检查你是否用了压缩后的大小作为分母。"),
}


def identify(item,raw):
    """Match only valid wrong answers and only one unique candidate rule.

    Reuse the exact checker for alternate keyboard forms, grouped numbers,
    hex prefixes and case-sensitive ASCII. Never guess from the nearest value.
    """
    if not item._mistakes:
        return None
    try:
        if daily_items.check(item,raw):
            return None
        matches={code for code,value in item._mistakes
                 if daily_items.check(replace(item,answer=value),raw)}
    except ValueError:
        return None
    if len(matches)==1:
        code=matches.pop()
        return code if code in _RULES else None
    return None


def public(code,brief=False):
    if code not in _RULES:
        return {}
    group,title,tip=_RULES[code]
    base=dict(code=code,title=title,tip=tip)
    question,a,b,key,why=_CHECKS[group]
    if brief:
        # The completed step may show a new variant. Review the method, never
        # describe an old wrong value as if it applied to the solved example.
        return dict(reminder=dict(code=code,title=title,why=why))
    return dict(guide=dict(base,prompt=question,options=[a,b],key=key,why=why))
