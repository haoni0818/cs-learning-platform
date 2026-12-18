"""Original short AS Paper 1 practice. Version 1 uses only the supplied local RNG.

Answers are computed from the same quantities that appear in each prompt.
These are practice opportunities for a topic, not reconstructions of past papers.
"""


def _number(prompt, unit, hint, explanation, result, *, choices=()):
    from daily_items import Item
    if not choices:
        return Item(prompt, unit, hint, explanation, str(result))
    menu = _csv(f"{i} {name}" for i,name in enumerate(choices,1))
    stem = prompt.rpartition(menu)[0].rstrip()
    if not stem:
        raise ValueError("Missing choice question")
    return Item(prompt, unit, hint, explanation, str(result),stem=stem,options=tuple(choices))


def _bits(prompt, hint, explanation, result):
    from daily_items import Item
    return Item(prompt, f"{len(result)} bits", hint, explanation, result, "binary")


def _csv(values):
    return ", ".join(map(str, values))


def _subnet(r):
    prefix = r.randint(24, 29)
    host_bits = 32 - prefix
    width = 2**host_bits
    mask = 256 - width
    kind = r.randrange(4)
    if kind == 0:
        return _number(
            f"An IPv4 subnet has a /{prefix} prefix. Reserve the network and broadcast addresses. "
            "How many addresses remain for hosts?", "hosts",
            "主机位数等于总位数减去前缀长度。先算全部组合，再扣除两个保留地址。",
            f"主机位有 32 − {prefix} = {host_bits} 位。可用地址为 2^{host_bits} − 2 = {width-2} 个。", width-2)
    if kind == 1:
        return _number(
            f"Write the final octet of the IPv4 subnet mask for /{prefix} in denary.", "denary",
            "掩码的前缀位全为 1，其余为 0。前三个八位组共占 24 位。",
            f"最后一组有 {prefix-24} 个前导 1，后接 {host_bits} 个 0。{mask:08b}₂ = {mask}。", mask)
    if kind == 2:
        prefix = r.randint(25, 30)
        count = 2**(prefix-24)
        return _number(
            f"An IPv4 /24 block is divided entirely into equal /{prefix} subnets. How many subnets result?",
            "subnets", "每多用一位作子网前缀，等长子网数就翻倍。",
            f"新前缀多了 {prefix} − 24 = {prefix-24} 位，可以区分 2^{prefix-24} = {count} 个子网。", count)
    prefix = r.randint(26, 29)
    width = 2**(32-prefix)
    octet = r.randrange(256//width)*width + r.randint(1,width-2)
    start = octet - octet%width
    return _number(
        f"A host has IPv4 address 192.0.2.{octet}/{prefix}. What is the final octet of its network address in denary?",
        "denary", "网络地址把主机位清零。可将地址末段和掩码末段逐位做 AND。",
        f"掩码末段是 {256-width:08b}。{octet:08b} AND {256-width:08b} = {start:08b}，即 {start}。", start)


# Treat each character as the result for one input row. This also keeps the
# explanation in the same left-to-right row order as the learner's table.
_GATES = {"AND":"0001", "OR":"0111", "XOR":"0110", "NAND":"1110", "NOR":"1000"}
_RULES = {"AND":"两个输入都为 1 时才输出 1", "OR":"至少一个输入为 1 时输出 1",
          "XOR":"输入不同时输出 1", "NAND":"只有两个输入都为 1 时才输出 0",
          "NOR":"只有两个输入都为 0 时才输出 1"}


def _gate(r):
    gate = r.choice(tuple(_GATES))
    order = r.sample(range(4),4)
    inputs = _csv(f"{i:02b}" for i in order)
    output = "".join(_GATES[gate][i] for i in order)
    kind = r.randrange(3)
    if kind == 0:
        return _bits(
            f"A two-input {gate} gate receives AB in this order: {inputs}. Give the four output bits in order.",
            "逐行应用同一个门的规则，保留题目给出的输入顺序。",
            f"{gate} 门的规则是{_RULES[gate]}。按 {inputs} 排列得到 {output}。", output)
    options = r.sample(list(_GATES),len(_GATES))
    menu = _csv(f"{i} {name}" for i,name in enumerate(options,1))
    index = options.index(gate)+1
    if kind == 1:
        return _number(
            f"AB takes {inputs}. The output column is {output}. Which gate fits every row?\n{menu}. Give its number.",
            "option", "找出输出为 1 的输入组合，再用另外几行验证候选逻辑门。",
            f"逐行对照，满足条件的是 {gate} 门（{_RULES[gate]}），即选项 {index}。", index,choices=options)
    match = "HIGH" if output.count("1") <= 2 else "LOW"
    rows = _csv(f"{i:02b}" for i in order if _GATES[gate][i] == ("1" if match == "HIGH" else "0"))
    return _number(
        f"A two-input gate outputs {match} exactly for these AB pairs: {rows}. Which gate is it?\n"
        f"{menu}. Give its number.", "option", "HIGH 表示 1，LOW 表示 0。列出的情况已穷尽该输出的所有可能。",
        f"{gate} 的规则是{_RULES[gate]}。逐行核对得到输出列 {output}（顺序 {inputs}），故选 {index}。", index,choices=options)


def _apply(op, a, b):
    return "".join(_GATES[op][2*int(x)+int(y)] for x,y in zip(a,b))


def _circuit(r):
    a,b,c = r.choices("01",k=3)
    op, second, last = r.sample(tuple(_GATES),3)
    x = _apply(op,a,b)
    kind = r.randrange(3)
    if kind==0:
        lhs, left, rhs, right = "B",b,"X",x
    elif kind==1:
        lhs, left, rhs, right = "X",x,"A",a
    else:
        lhs, left, rhs, right = "(NOT B)",str(1-int(b)),"(NOT X)",str(1-int(x))
    y = _apply(second,left,c)
    z = _apply(last,right,y)
    circuit = f"A={a}, B={b}, C={c}. X = A {op} B. Y = {lhs} {second} C. Z = {rhs} {last} Y."
    order = r.choice(("XYZ","XZY","YZX","ZYX"))
    wires = dict(X=x,Y=y,Z=z)
    answer = "".join(wires[wire] for wire in order)
    return _bits(
        f"{circuit}\nWrite the values of {', '.join(order)} as one 3-bit string in that order.",
        "按 X、Y、Z 的顺序计算，有 NOT 的输入先取反。最后按题目要求排列。",
        f"X = {a} {op} {b} = {x}，Y = {left} {second} {c} = {y}。"
        f"Z = {right} {last} {y} = {z}。按 {order} 排列为 {answer}。", answer)


def _table(r):
    first,second = r.sample(("AND","OR","XOR"),2)
    a,b,c = "00001111","00110011","01010101"
    x = _apply(first,a,b)
    y = _apply(second,x,c)
    start = f"ABC runs from 000 to 111 in ascending binary order. F = (A {first} B) {second} C.\n"
    work = f"A {first} B 这一列为 {x}。将它与 C 列 {c} 逐行做 {second}，得到 F 列 {y}。"
    hint = "A 连续四行取相同值，B 每两行变化，C 逐行交替。先写括号内的结果。"
    kind = r.randrange(3)
    if kind == 0:
        return _bits(start+"Write the 8-bit column F, top to bottom.",hint,work,y)
    if kind == 1:
        return _number(start+"In how many rows is F equal to 1?", "rows", hint,
                       work+f"其中 1 出现 {y.count('1')} 次。",y.count("1"))
    target = r.choice("01")
    n = y.count(target)
    position = r.randint(1,n)
    index = [i for i,ch in enumerate(y) if ch==target][position-1]
    answer = f"{index:03b}"
    return _bits(start+f"Give ABC for occurrence number {position} of F={target}, counting from the top.",
                 hint,work+f"第 {position} 个 {target} 出现在第 {index+1} 行，ABC = {answer}。",answer)


def _shift(r):
    value, count = r.randint(1,254), r.randint(1,5)
    kind = r.randrange(4)
    bits = f"{value:08b}"
    if kind == 3:
        mask = f"{r.randint(1,254):08b}"
        op = r.choice(("AND","OR","XOR"))
        result = _apply(op,bits,mask)
        return _bits(f"Apply bitwise {op} to {bits} and {mask}. Write the 8-bit result.",
                     "把两个字节上下对齐，各位独立运算。", f"{_RULES[op]}。逐位计算得到 {result}。",result)
    if kind == 0:
        mode = "logical left"
        result = bits[count:] + "0"*count
        method = f"舍去最左侧的 {bits[:count]}，从右侧补 {count} 个 0"
    else:
        arithmetic = kind==2
        if arithmetic:
            bits = "1"+bits[1:]
        mode = "arithmetic right" if arithmetic else "logical right"
        fill = bits[0] if arithmetic else "0"
        result = fill*count + bits[:-count]
        rule = "复制符号位" if arithmetic else "补零"
        method = f"舍去最右侧的 {bits[-count:]}，左侧{rule}，补入 {fill*count}"
    return _bits(f"Perform an 8-bit {mode} shift by {count} places on {bits}. Write the resulting byte.",
                 "保持字长不变。逻辑移位补零，算术右移保留符号位。",f"{method}，得到 {result}。",result)


def _address(r):
    base, offset, pointer = r.randint(20,60),r.randint(2,10),r.randint(80,100)
    indexed, indirect = r.sample(range(101,200),2)
    addr = base+offset
    mode = r.choice(("immediate","direct","indirect","indexed"))
    result,work = {
        "immediate":(base,"立即寻址直接使用操作数本身"),
        "direct":(pointer,f"直接寻址读取 M[{base}]"),
        "indirect":(indirect,f"间接寻址先读 M[{base}] = {pointer}，再读 M[{pointer}]"),
        "indexed":(indexed,f"变址寻址用 {base} + {offset} = {addr} 作有效地址，读取 M[{addr}]"),
    }[mode]
    return _number(
        f"Operand = {base}. Index register = {offset}. Memory: M[{base}]={pointer}, M[{addr}]={indexed}, M[{pointer}]={indirect}.\n"
        f"A LOAD uses {mode} addressing. What value enters the accumulator? All numbers are denary.",
        "denary","先判断操作数是数据还是地址。只有变址寻址才使用此处给出的变址寄存器。",
        f"{work}，所以累加器得到 {result}。",result)


def _performance(r):
    kind = r.randrange(3)
    if kind == 0:
        rate, elapsed = r.randint(1,5),r.randint(2,50)
        cycles = rate*elapsed
        return _number(f"One CPU core runs at a constant {rate} GHz for {elapsed} ns. How many clock cycles elapse?",
                       "cycles","将 GHz 换算为每纳秒的时钟周期数。",
                       f"1 GHz 表示每纳秒 1 个时钟周期，共 {rate} × {elapsed} = {cycles} 个周期。",cycles)
    if kind == 1:
        hit,miss,hits,total = r.randint(1,8),r.randint(30,90),r.randint(5,19),20
        elapsed = hits*hit + (total-hits)*miss
        return _number(
            f"Of {total} sequential memory accesses, {hits} are cache hits. Each hit takes {hit} ns. "
            f"Each miss takes {miss} ns in total. With no overlap, what is the total time in ns?", "ns",
            "分别计算命中与未命中的次数，注意题目给出的未命中时间已经包含查找开销。",
            f"命中 {hits} 次，未命中 {total-hits} 次。共 {hits} × {hit} + {total-hits} × {miss} = {elapsed} ns。",elapsed)
    cores, waves, duration = r.randint(2,8),r.randint(2,6),r.randint(2,18)
    jobs = waves*cores-r.randint(1,cores-1)
    return _number(
        f"{jobs} independent jobs each take {duration} ms on one core. Each of {cores} identical cores runs at most one job at a time. "
        "All jobs are ready. With no overhead, what is the minimum total elapsed time?", "ms",
        "每一批最多同时运行与核心数相同的任务。最后一批即使没有占满核心也要完整运行。",
        f"{jobs} ÷ {cores} 向上取整是 {waves} 批，共 {waves} × {duration} = {waves*duration} ms。",waves*duration)


def _memory(r):
    kind = r.randrange(3)
    if kind==0:
        size = r.randint(9,150)
        page = r.choice((2,4,8,16))
        pages = (size+page-1)//page
        return _number(
            f"A process needs {size} KiB. The OS allocates only whole {page} KiB pages. How many pages are needed?", "pages",
            "最后一页即使只使用一部分，也需要分配一整页。",
            f"将 {size} ÷ {page} 向上取整，得到 {pages} 页。共分配 {pages*page} KiB。",pages)
    need = r.randint(20,60)
    sizes = [need+r.randint(1,8),need+r.randint(10,20),need-r.randint(1,10),need-r.randint(11,18)]
    r.shuffle(sizes)
    rule = "first" if kind==1 else "smallest"
    enough = [i for i,size in enumerate(sizes,1) if size>=need]
    idx = enough[0] if kind==1 else min(enough,key=lambda i:sizes[i-1])
    desc = "从左到右第一个" if kind==1 else "其中容量最小的"
    return _number(
        f"Four free memory blocks (1 to 4) have sizes in KiB: {_csv(sizes)}. The OS must use the {rule} block large enough "
        f"for a process needing {need} KiB in one block. Give the block number.", "block",
        "先排除无法单独容纳进程的空闲块。题目要求填写块编号。",
        f"能容纳 {need} KiB 的块编号为 {_csv(enough)}。{desc}合适的块为 {idx} 号（{sizes[idx-1]} KiB）。",idx)


def _parity(r):
    kind = r.randrange(3)
    parity = r.randrange(2)
    label = "odd" if parity else "even"
    style = "奇" if parity else "偶"
    rows = [f"{v:07b}" for v in r.sample(range(128),4)]
    counts = [row.count("1") for row in rows]
    check = [str((n+parity)%2) for n in counts]
    if kind==0:
        result = "".join(check)
        return _bits(
            f"Add one {label} parity bit to each of these data words: {_csv(rows)}. Write just the four parity bits in order.",
            "分别统计每个数据字中的 1。如果个数已符合题意，该行校验位就填 0。",
            f"各行分别有 {_csv(counts)} 个 1。补成{style}数需要的四位为 {result}。",result)
    if kind==1:
        damaged = r.randrange(4)
        check[damaged] = str(1-int(check[damaged]))
        received = [row+extra for row,extra in zip(rows,check)]
        return _number(
            f"Bytes 1 to 4, including parity bits, are {_csv(received)}. Which byte fails {label} parity? Give its number.",
            "byte no.","每个字节单独校验，计入校验位本身。",
            f"各字节的 1 的个数为 {_csv(row.count('1') for row in received)}。只有第 {damaged+1} 个不符合{style}校验。",
            damaged+1)
    columns = [col.count("1") for col in zip(*rows)]
    result = "".join(str((n+parity)%2) for n in columns)
    return _bits(
        f"The rows of a data block are {_csv(rows)}. Add one row so each column has {label} parity. Write that 7-bit row.",
        "先把数据行上下对齐，逐列判断新行应填 0 还是 1。",
        f"各列分别有 {_csv(columns)} 个 1。使每列达到{style}校验，新行应为 {result}。",result)


def _validation(r):
    kind = r.randrange(3)
    if kind==0:
        lo,hi = r.randint(10,30),r.randint(40,60)
        values = [lo,hi,*r.sample(range(lo-9,hi+10),5)]
        r.shuffle(values)
        accepted = [x for x in values if lo<=x<=hi]
        return _number(f"A range check accepts integers from {lo} to {hi} inclusive. How many of these entries pass?\n{_csv(values)}",
                       "entries","两个边界值均被接受。每项分别计数，重复项也要计入。",
                       f"合格的输入依次为 {_csv(accepted)}，共 {len(accepted)} 项。",len(accepted))
    if kind==1:
        width = r.randint(3,6)
        lengths = [width,width-1,*r.choices((width-1,width,width+1),k=5)]
        values = ["".join(r.choices("0123456789",k=n)) for n in lengths]
        return _number(
            f"Codes are text. A length check requires exactly {width} digits. How many of these entries pass?\n{_csv(values)}",
            "entries","编号按文本保存，开头的 0 也占一个字符。",
            f"各项长度依次是 {_csv(lengths)}。恰有 {lengths.count(width)} 项长度为 {width}。",lengths.count(width))
    left = r.sample(range(1000,9999),6)
    mismatches = sorted(r.sample(range(6),r.randint(1,5)))
    right = [n+1 if i in mismatches else n for i,n in enumerate(left)]
    return _number(
        f"Double entry verification compares two lists position by position. How many pairs disagree?\n"
        f"First: {_csv(left)}\nSecond: {_csv(right)}", "pairs","同一位置的两次录入逐一比对。核对通过也不能证明原始数据正确。",
        f"第 {_csv(i+1 for i in mismatches)} 对不一致，共 {len(mismatches)} 对需要复查。",len(mismatches))


def _licence(r):
    kind = r.randrange(3)
    count = r.randint(10,45)
    used = r.randint(2,count-1)
    if kind==0:
        return _number(
            f"A licence permits {count} simultaneous users with unlimited installations. The software is on {count+10} PCs. "
            f"{used} users are logged in. How many more may log in now?", "users",
            "这里限制同一时刻的用户数，安装台数不影响此上限。",
            f"已有 {used} 人同时使用，还可供 {count} − {used} = {count-used} 人登录。",count-used)
    if kind==1:
        seats = r.randint(2,8)
        blocks = (count+seats-1)//seats
        return _number(
            f"A software licence pack covers installation on {seats} devices. How many whole packs are needed to install it on "
            f"{count} devices if only {used} people use them?", "packs",
            "按安装设备数量计费。不能购买部分授权包。",
            f"共有 {count} 台设备，每包覆盖 {seats} 台。{count} ÷ {seats} 向上取整得到 {blocks} 包。",blocks)
    return _number(
        f"A licence covers {used} named users. Each may use any device. A team of {count} people share {used} computers, "
        "and all need access. How many extra named users must be covered?", "users",
        "按实名用户计算授权。即使多人轮流使用同一设备，每人仍需对应名额。",
        f"共需 {count} 个名额，已有 {used} 个，还需要 {count-used} 个。",count-used)


def _reverse_table(r):
    a,b,c = "00001111","00110011","01010101"
    first,second = r.sample(tuple(_GATES),2)
    x = _apply(first,a,b)
    f = _apply(second,x,c)
    intro = "ABC runs from 000 to 111 in ascending binary order. "
    rule = f"X = A {first} B. F = X {second} C."
    kind = r.randrange(3)
    work = f"逐行计算得到 X 列 {x}，与 C 列 {c} 做 {second} 后可得 F 列 {f}。"
    if kind==0:
        row = r.randrange(8)
        bad = f[:row]+str(1-int(f[row]))+f[row+1:]
        return _bits(intro+rule+f"\nThe proposed F column is {bad}. Give ABC for the only incorrect row.",
                     "把正确的 F 列与给出的列逐位对照，再还原该行的输入组合。",
                     work+f"第 {row+1} 行与题目给出的值不同，该行的输入是 {row:03b}。",f"{row:03b}")
    # Every possible first gate produces both 0 and 1. As C varies on
    # consecutive rows all four pairs XC occur, so the solution is unique.
    options = r.sample(list(_GATES),5)
    menu = _csv(f"{i} {name}" for i,name in enumerate(options,1))
    if kind==1:
        prompt = intro+f"X = A {first} B. F = X ? C. The F column is {f}.\n"
        missing = second
        hint = "先写出 X 列。将 X 和 C 配对，找出能复现整个 F 列的门。"
    else:
        prompt = intro+f"X = A ? B. F = X {second} C. The F column is {f}.\n"
        missing = first
        hint = "每组 AB 对应相邻两行。保持 AB 不变，让 C 分别取 0、1，判断 X 的值。"
    answer = options.index(missing)+1
    return _number(prompt+f"Give the missing gate number. {menu}.", "option",hint,
                   f"选 {answer}（{missing}）时，"+work+"每一行都与题目相符。",answer,choices=options)


def _buses(r):
    kind = r.randrange(3)
    if kind==0:
        width = r.randint(9,20)
        return _number(
            f"A CPU has a {width}-bit address bus and a {r.choice((8,16,32))}-bit data bus. Each address selects one byte. "
            "What is the maximum number of distinct bytes it can address?", "bytes",
            "每条地址线提供一个二进制位。数据总线宽度决定一次能传多少位。",
            f"{width} 位地址共有 2^{width} = {2**width} 种组合。每个地址对应一个字节。",2**width)
    if kind==1:
        width = r.choice((8,16,32,64))
        count = r.randint(10,99)
        cycles = (8*count + width-1)//width
        return _number(
            f"At most one {width}-bit word crosses a data bus per cycle. What is the minimum number of cycles needed to "
            f"send {count} bytes? The last word may be padded.", "cycles",
            "先统一成位。最后一个字即使没有装满，也要用一个传输周期。",
            f"总量为 {count} × 8 = {8*count} 位。除以 {width} 并向上取整，共 {cycles} 个周期。", cycles)
    width = r.randint(9,20)
    count = r.randint(2**(width-1)+1,2**width)
    return _number(
        f"A machine must select {count} different memory locations with binary addresses. What is the minimum address bus width in bits?",
        "bits","找到能提供足够多种不同组合的最少二进制位数。",
        f"2^{width-1} = {2**(width-1)} 小于 {count}，而 2^{width} = {2**width} 已够用。至少需要 {width} 位。",width)


def _select(r):
    low = r.randint(3,12)
    high = low + r.randint(5,9)
    data = [low,low-1,high,high+1,high,r.randint(low,high),r.randint(low-1,high+1)]
    kind = r.randrange(3)
    if kind==0:
        expr = "SUM(qty)"
        condition = f"qty BETWEEN {low} AND {high}"
        included = [n for n in data if low<=n<=high]
        answer = sum(included)
        hint = "BETWEEN 包含两个端点，SUM 会把所有合格行的值相加。"
        work = "筛选后将 "+_csv(included)+" 全部相加"
    elif kind==1:
        expr = "COUNT(DISTINCT qty)"
        condition = f"qty > {low}"
        included = sorted({n for n in data if n>low})
        answer = len(included)
        hint = "先按 WHERE 筛选，再用 DISTINCT 去重。"
        work = "满足条件的不同值为 "+_csv(included)
    else:
        data.append("NULL")
        expr = r.choice(("COUNT(qty)","COUNT(*)"))
        condition = f"qty >= {high} OR qty IS NULL"
        included = [n for n in data if n=="NULL" or n>=high]
        answer = len(included)-(expr=="COUNT(qty)")
        hint = "先判断哪些行会留下。COUNT(*) 统计行数，COUNT(列名) 忽略该列为 NULL 的行。"
        work = "符合条件的值为 "+_csv(included)+("，其中 NULL 不计入" if expr=="COUNT(qty)" else "，含 NULL 的行也计入")
    r.shuffle(data)
    return _number(
        f"Stock(qty) has these values: {_csv(data)}. What single number is returned?\n"
        f"SELECT {expr} FROM Stock WHERE {condition}", "result",hint,work+f"，查询结果为 {answer}。", answer)


def _records(rows):
    return " ".join(f"({k},{v})" for k,v in rows)


def _groups(r):
    labels = [1,2,3,4,1,2,3,4,r.randint(1,4)]
    rows = [(k,r.randint(1,12)) for k in labels]
    r.shuffle(rows)
    kind = r.randrange(3)
    if kind==0:
        threshold = r.randint(3,9)
        query = f"SELECT shop, SUM(qty) FROM Sale WHERE qty >= {threshold} GROUP BY shop"
        kept = [k for k,v in rows if v>=threshold]
        answer = len(set(kept))
        hint = "WHERE 先去掉不满足条件的明细行。再看还有多少不同的商店编号。"
        work = ("保留下来的商店编号为 "+_csv(kept)+"。按编号分组" if kept else "所有明细均被筛掉")
        task = "How many rows does this query return?"
        unit = "rows"
    elif kind==1:
        threshold = r.randint(8,20)
        query = f"SELECT shop, SUM(qty) FROM Sale GROUP BY shop HAVING SUM(qty) > {threshold}"
        totals = [sum(v for k,v in rows if k==i) for i in range(1,5)]
        answer = sum(n>threshold for n in totals)
        hint = "HAVING 是分组后的筛选条件。先算每家商店的合计，再判断是否严格大于给出的值。"
        work = "商店 1 至 4 的合计依次为 "+_csv(totals)+f"。筛选合计大于 {threshold} 的组"
        task = "How many rows does this query return?"
        unit = "rows"
    else:
        shop = r.randint(1,4)
        operation = r.choice(("SUM","MAX","MIN"))
        query = f"SELECT shop, {operation}(qty) AS n FROM Sale GROUP BY shop"
        chosen = [v for k,v in rows if k==shop]
        answer = {"SUM":sum,"MAX":max,"MIN":min}[operation](chosen)
        hint = "只取指定商店的记录，然后对这些数量执行 SELECT 中的聚合函数。"
        work = f"商店 {shop} 的数量为 "+_csv(chosen)+f"。对这一组做 {operation} 运算"
        task = f"What is n for shop {shop}?"
        unit = "result"
    return _number(f"Sale(shop,qty): {_records(rows)}\n{task}\n{query}",unit,hint,work+f"，结果为 {answer}。",answer)


def _join(r):
    labels = [1,2,3,4,5]
    featured = r.sample(labels,r.randint(2,4))
    products = [(k,int(k in featured)) for k in labels]
    # Every item occurs at least once, and one qualifying item is repeated.
    # The difference between matching rows and distinct item IDs is visible.
    ids = labels + [r.choice(featured),r.choice(labels)]
    sales = [(k,r.randint(1,9)) for k in ids]
    r.shuffle(sales)
    expr = r.choice(("SUM(S.qty)","COUNT(*)","COUNT(DISTINCT S.id)"))
    kept = [(k,v) for k,v in sales if k in featured]
    if expr=="SUM(S.qty)":
        hint = "先找出标志为 1 的产品编号，再把这些编号的每笔销售数量相加。"
        work = "对相应的数量 "+_csv(v for k,v in kept)+" 求和"
        answer = sum(v for k,v in kept)
    elif expr=="COUNT(*)":
        hint = "连接时一个产品可以匹配多笔销售。COUNT(*) 会逐行计数。"
        work = "匹配的销售中产品编号依次为 "+_csv(k for k,v in kept)+"，按行计数"
        answer = len(kept)
    else:
        hint = "先按编号连接和筛选。对 S.id 去重后，同一产品多次售出也只计一次。"
        work = "匹配的销售中产品编号依次为 "+_csv(k for k,v in kept)+"，去重后计数"
        answer = len({k for k,v in kept})
    return _number(
        f"P(id,flag): {_records(products)}\nS(id,qty): {_records(sales)}\nWhat number is returned?\n"
        f"SELECT {expr} FROM P JOIN S ON P.id=S.id WHERE P.flag=1",
        "result",hint, f"满足条件的产品编号为 {_csv(sorted(featured))}。"+work+f"，结果为 {answer}。", answer)


BUILDERS = {
    "IP 地址与子网": _subnet,
    "逻辑门的功能": _gate,
    "逻辑电路与表达式": _circuit,
    "真值表推演": _table,
    "真值表反推与纠错": _reverse_table,
    "处理器结构与总线": _buses,
    "处理器性能": _performance,
    "指令与寻址方式": _address,
    "移位与按位操作": _shift,
    "进程与内存管理": _memory,
    "输入校验与核对": _validation,
    "传输检错": _parity,
    "软件许可与版权": _licence,
    "SQL 条件查询与统计": _select,
    "SQL 多表查询": _join,
    "SQL 分组统计": _groups,
}
