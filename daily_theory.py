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
            "Subtract the prefix length from 32. Count the host bit patterns and subtract the two reserved addresses.",
            f"There are 32 − {prefix} = {host_bits} host bits, giving 2^{host_bits} − 2 = {width-2} usable addresses.", width-2)
    if kind == 1:
        return _number(
            f"Write the final octet of the IPv4 subnet mask for /{prefix} in denary.", "denary",
            "A mask has ones in the prefix and zeros elsewhere. The first three octets cover 24 bits.",
            f"The last octet has {prefix-24} ones followed by {host_bits} zeros. {mask:08b}₂ = {mask}.", mask)
    if kind == 2:
        prefix = r.randint(25, 30)
        count = 2**(prefix-24)
        return _number(
            f"An IPv4 /24 block is divided entirely into equal /{prefix} subnets. How many subnets result?",
            "subnets", "Each additional prefix bit doubles the number of equal-sized subnets.",
            f"The prefix gains {prefix} − 24 = {prefix-24} bits, giving 2^{prefix-24} = {count} subnets.", count)
    prefix = r.randint(26, 29)
    width = 2**(32-prefix)
    octet = r.randrange(256//width)*width + r.randint(1,width-2)
    start = octet - octet%width
    return _number(
        f"A host has IPv4 address 192.0.2.{octet}/{prefix}. What is the final octet of its network address in denary?",
        "denary", "Clear all host bits. Apply bitwise AND to the last octets of the address and mask.",
        f"The final mask octet is {256-width:08b}. {octet:08b} AND {256-width:08b} = {start:08b}, or {start} in denary.", start)


# Treat each character as the result for one input row. This also keeps the
# explanation in the same left-to-right row order as the learner's table.
_GATES = {"AND":"0001", "OR":"0111", "XOR":"0110", "NAND":"1110", "NOR":"1000"}
_RULES = {"AND":"the output is 1 only when both inputs are 1", "OR":"the output is 1 when at least one input is 1",
          "XOR":"the output is 1 when the inputs differ", "NAND":"the output is 0 only when both inputs are 1",
          "NOR":"the output is 1 only when both inputs are 0"}


def _gate(r):
    gate = r.choice(tuple(_GATES))
    order = r.sample(range(4),4)
    inputs = _csv(f"{i:02b}" for i in order)
    output = "".join(_GATES[gate][i] for i in order)
    kind = r.randrange(3)
    if kind == 0:
        return _bits(
            f"A two-input {gate} gate receives AB in this order: {inputs}. Give the four output bits in order.",
            "Apply the same gate rule to each row in the given order.",
            f"For {gate}, {_RULES[gate]}. Inputs {inputs} give {output}.", output)
    options = r.sample(list(_GATES),len(_GATES))
    menu = _csv(f"{i} {name}" for i,name in enumerate(options,1))
    index = options.index(gate)+1
    if kind == 1:
        return _number(
            f"AB takes {inputs}. The output column is {output}. Which gate fits every row?\n{menu}. Give its number.",
            "option", "Identify the inputs that produce 1. Check the remaining rows against your choice.",
            f"The {gate} gate matches every row because {_RULES[gate]}. Choose option {index}.", index,choices=options)
    match = "HIGH" if output.count("1") <= 2 else "LOW"
    rows = _csv(f"{i:02b}" for i in order if _GATES[gate][i] == ("1" if match == "HIGH" else "0"))
    return _number(
        f"A two-input gate outputs {match} exactly for these AB pairs: {rows}. Which gate is it?\n"
        f"{menu}. Give its number.", "option", "HIGH means 1 and LOW means 0. The listed cases cover every way to produce that output.",
        f"For {gate}, {_RULES[gate]}. The output column is {output} in order {inputs}, so choose option {index}.", index,choices=options)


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
        "Evaluate X, Y and Z in order. Apply each NOT first. Report the results in the requested order.",
        f"X = {a} {op} {b} = {x}. Y = {left} {second} {c} = {y}. "
        f"Z = {right} {last} {y} = {z}. In order {order}, the answer is {answer}.", answer)


def _table(r):
    first,second = r.sample(("AND","OR","XOR"),2)
    a,b,c = "00001111","00110011","01010101"
    x = _apply(first,a,b)
    y = _apply(second,x,c)
    start = f"ABC runs from 000 to 111 in ascending binary order. F = (A {first} B) {second} C.\n"
    work = f"A {first} B gives {x}. Applying {second} to this column and C ({c}) gives F = {y}. "
    hint = "A changes every four rows, B every two and C every row. Evaluate the brackets first."
    kind = r.randrange(3)
    if kind == 0:
        return _bits(start+"Write the 8-bit column F, top to bottom.",hint,work,y)
    if kind == 1:
        return _number(start+"In how many rows is F equal to 1?", "rows", hint,
                       work+f"The number of ones is {y.count('1')}.",y.count("1"))
    target = r.choice("01")
    n = y.count(target)
    position = r.randint(1,n)
    index = [i for i,ch in enumerate(y) if ch==target][position-1]
    answer = f"{index:03b}"
    return _bits(start+f"Give ABC for occurrence number {position} of F={target}, counting from the top.",
                 hint,work+f"Occurrence {position} of {target} is in row {index+1}, where ABC = {answer}.",answer)


def _shift(r):
    value, count = r.randint(1,254), r.randint(1,5)
    kind = r.randrange(4)
    bits = f"{value:08b}"
    if kind == 3:
        mask = f"{r.randint(1,254):08b}"
        op = r.choice(("AND","OR","XOR"))
        result = _apply(op,bits,mask)
        return _bits(f"Apply bitwise {op} to {bits} and {mask}. Write the 8-bit result.",
                     "Align the two bytes and operate on each bit pair separately.", f"For this gate, {_RULES[op]}. Applying the rule bit by bit gives {result}.",result)
    if kind == 0:
        mode = "logical left"
        result = bits[count:] + "0"*count
        method = f"Discard {bits[:count]} on the left and append {count} zeros on the right"
    else:
        arithmetic = kind==2
        if arithmetic:
            bits = "1"+bits[1:]
        mode = "arithmetic right" if arithmetic else "logical right"
        fill = bits[0] if arithmetic else "0"
        result = fill*count + bits[:-count]
        rule = "copying the sign bit" if arithmetic else "padding with zeros"
        method = f"Discard {bits[-count:]} on the right and insert {fill*count} on the left by {rule}"
    return _bits(f"Perform an 8-bit {mode} shift by {count} places on {bits}. Write the resulting byte.",
                 "Keep the word length fixed. Logical shifts insert zeros. An arithmetic right shift copies the sign bit.",f"{method}. The result is {result}.",result)


def _address(r):
    base, offset, pointer = r.randint(20,60),r.randint(2,10),r.randint(80,100)
    indexed, indirect = r.sample(range(101,200),2)
    addr = base+offset
    mode = r.choice(("immediate","direct","indirect","indexed"))
    result,work = {
        "immediate":(base,"Immediate addressing uses the operand itself"),
        "direct":(pointer,f"Direct addressing reads M[{base}]"),
        "indirect":(indirect,f"Indirect addressing reads M[{base}] = {pointer} and then M[{pointer}]"),
        "indexed":(indexed,f"Indexed addressing uses {base} + {offset} = {addr} and reads M[{addr}]"),
    }[mode]
    return _number(
        f"Operand = {base}. Index register = {offset}. Memory: M[{base}]={pointer}, M[{addr}]={indexed}, M[{pointer}]={indirect}.\n"
        f"A LOAD uses {mode} addressing. What value enters the accumulator? All numbers are denary.",
        "denary","Decide whether the operand is data or an address. Only indexed addressing uses the index register here.",
        f"{work}. The accumulator receives {result}.",result)


def _performance(r):
    kind = r.randrange(3)
    if kind == 0:
        rate, elapsed = r.randint(1,5),r.randint(2,50)
        cycles = rate*elapsed
        return _number(f"One CPU core runs at a constant {rate} GHz for {elapsed} ns. How many clock cycles elapse?",
                       "cycles","Convert GHz to clock cycles per nanosecond.",
                       f"1 GHz is one cycle per nanosecond, giving {rate} × {elapsed} = {cycles} cycles.",cycles)
    if kind == 1:
        hit,miss,hits,total = r.randint(1,8),r.randint(30,90),r.randint(5,19),20
        elapsed = hits*hit + (total-hits)*miss
        return _number(
            f"Of {total} sequential memory accesses, {hits} are cache hits. Each hit takes {hit} ns. "
            f"Each miss takes {miss} ns in total. With no overlap, what is the total time in ns?", "ns",
            "Count hits and misses separately. The stated miss time includes the lookup.",
            f"There are {hits} hits and {total-hits} misses. Total time is {hits} × {hit} + {total-hits} × {miss} = {elapsed} ns.",elapsed)
    cores, waves, duration = r.randint(2,8),r.randint(2,6),r.randint(2,18)
    jobs = waves*cores-r.randint(1,cores-1)
    return _number(
        f"{jobs} independent jobs each take {duration} ms on one core. Each of {cores} identical cores runs at most one job at a time. "
        "All jobs are ready. With no overhead, what is the minimum total elapsed time?", "ms",
        "Run one job per core in each batch. Even a partial final batch takes the full time.",
        f"Round {jobs} ÷ {cores} up to {waves} batches. Total time is {waves} × {duration} = {waves*duration} ms.",waves*duration)


def _memory(r):
    kind = r.randrange(3)
    if kind==0:
        size = r.randint(9,150)
        page = r.choice((2,4,8,16))
        pages = (size+page-1)//page
        return _number(
            f"A process needs {size} KiB. The OS allocates only whole {page} KiB pages. How many pages are needed?", "pages",
            "Allocate a full page even if the final page is only partly used.",
            f"Round {size} ÷ {page} up to {pages} pages, allocating {pages*page} KiB.",pages)
    need = r.randint(20,60)
    sizes = [need+r.randint(1,8),need+r.randint(10,20),need-r.randint(1,10),need-r.randint(11,18)]
    r.shuffle(sizes)
    rule = "first" if kind==1 else "smallest"
    enough = [i for i,size in enumerate(sizes,1) if size>=need]
    idx = enough[0] if kind==1 else min(enough,key=lambda i:sizes[i-1])
    desc = "first" if kind==1 else "smallest"
    return _number(
        f"Four free memory blocks (1 to 4) have sizes in KiB: {_csv(sizes)}. The OS must use the {rule} block large enough "
        f"for a process needing {need} KiB in one block. Give the block number.", "block",
        "Discard blocks too small to hold the whole process. Give the block number.",
        f"Blocks large enough for {need} KiB are {_csv(enough)}. The {desc} suitable block is number {idx} ({sizes[idx-1]} KiB).",idx)


def _parity(r):
    kind = r.randrange(3)
    parity = r.randrange(2)
    label = "odd" if parity else "even"
    style = "odd" if parity else "even"
    rows = [f"{v:07b}" for v in r.sample(range(128),4)]
    counts = [row.count("1") for row in rows]
    check = [str((n+parity)%2) for n in counts]
    if kind==0:
        result = "".join(check)
        return _bits(
            f"Add one {label} parity bit to each of these data words: {_csv(rows)}. Write just the four parity bits in order.",
            "Count the ones in each word. Add 0 when a row already has the correct parity.",
            f"The rows have {_csv(counts)} ones respectively. The four bits needed for {style} parity are {result}.",result)
    if kind==1:
        damaged = r.randrange(4)
        check[damaged] = str(1-int(check[damaged]))
        received = [row+extra for row,extra in zip(rows,check)]
        return _number(
            f"Bytes 1 to 4, including parity bits, are {_csv(received)}. Which byte fails {label} parity? Give its number.",
            "byte no.","Check each byte separately, including the parity bit.",
            f"The numbers of ones are {_csv(row.count('1') for row in received)}. Only byte {damaged+1} fails the {style} parity check.",
            damaged+1)
    columns = [col.count("1") for col in zip(*rows)]
    result = "".join(str((n+parity)%2) for n in columns)
    return _bits(
        f"The rows of a data block are {_csv(rows)}. Add one row so each column has {label} parity. Write that 7-bit row.",
        "Align the rows and find the bit needed in each column.",
        f"The columns have {_csv(columns)} ones respectively. For {style} parity, add the row {result}.",result)


def _validation(r):
    kind = r.randrange(3)
    if kind==0:
        lo,hi = r.randint(10,30),r.randint(40,60)
        values = [lo,hi,*r.sample(range(lo-9,hi+10),5)]
        r.shuffle(values)
        accepted = [x for x in values if lo<=x<=hi]
        return _number(f"A range check accepts integers from {lo} to {hi} inclusive. How many of these entries pass?\n{_csv(values)}",
                       "entries","Include both endpoints and count every occurrence, including repeats.",
                       f"The accepted inputs are {_csv(accepted)}, giving {len(accepted)} entries.",len(accepted))
    if kind==1:
        width = r.randint(3,6)
        lengths = [width,width-1,*r.choices((width-1,width,width+1),k=5)]
        values = ["".join(r.choices("0123456789",k=n)) for n in lengths]
        return _number(
            f"Codes are text. A length check requires exactly {width} digits. How many of these entries pass?\n{_csv(values)}",
            "entries","The code is text. Each leading zero counts as one character.",
            f"The lengths are {_csv(lengths)}. Exactly {lengths.count(width)} entries have length {width}.",lengths.count(width))
    left = r.sample(range(1000,9999),6)
    mismatches = sorted(r.sample(range(6),r.randint(1,5)))
    right = [n+1 if i in mismatches else n for i,n in enumerate(left)]
    return _number(
        f"Double entry verification compares two lists position by position. How many pairs disagree?\n"
        f"First: {_csv(left)}\nSecond: {_csv(right)}", "pairs","Compare corresponding entries. A match cannot prove the original data was correct.",
        f"Mismatches occur at positions {_csv(i+1 for i in mismatches)}. Recheck {len(mismatches)} pairs.",len(mismatches))


def _licence(r):
    kind = r.randrange(3)
    count = r.randint(10,45)
    used = r.randint(2,count-1)
    if kind==0:
        return _number(
            f"A licence permits {count} simultaneous users with unlimited installations. The software is on {count+10} PCs. "
            f"{used} users are logged in. How many more may log in now?", "users",
            "The limit applies to simultaneous users, regardless of the number of installations.",
            f"With {used} users logged in, another {count} − {used} = {count-used} can log in.",count-used)
    if kind==1:
        seats = r.randint(2,8)
        blocks = (count+seats-1)//seats
        return _number(
            f"A software licence pack covers installation on {seats} devices. How many whole packs are needed to install it on "
            f"{count} devices if only {used} people use them?", "packs",
            "Count devices. Only whole licence packs are available.",
            f"For {count} devices and {seats} per pack, round {count} ÷ {seats} up to {blocks} packs.",blocks)
    return _number(
        f"A licence covers {used} named users. Each may use any device. A team of {count} people share {used} computers, "
        "and all need access. How many extra named users must be covered?", "users",
        "Count named users. Each needs a licence even when they take turns using one device.",
        f"Of {count} licences required, {used} are available. A further {count-used} are needed.",count-used)


def _reverse_table(r):
    a,b,c = "00001111","00110011","01010101"
    first,second = r.sample(tuple(_GATES),2)
    x = _apply(first,a,b)
    f = _apply(second,x,c)
    intro = "ABC runs from 000 to 111 in ascending binary order. "
    rule = f"X = A {first} B. F = X {second} C."
    kind = r.randrange(3)
    work = f"X = {x}. Applying {second} to X and C ({c}) row by row gives F = {f}. "
    if kind==0:
        row = r.randrange(8)
        bad = f[:row]+str(1-int(f[row]))+f[row+1:]
        return _bits(intro+rule+f"\nThe proposed F column is {bad}. Give ABC for the only incorrect row.",
                     "Compare F with the given column bit by bit and find the inputs for the differing row.",
                     work+f"Row {row+1} differs. Its input is {row:03b}.",f"{row:03b}")
    # Every possible first gate produces both 0 and 1. As C varies on
    # consecutive rows all four pairs XC occur, so the solution is unique.
    options = r.sample(list(_GATES),5)
    menu = _csv(f"{i} {name}" for i,name in enumerate(options,1))
    if kind==1:
        prompt = intro+f"X = A {first} B. F = X ? C. The F column is {f}.\n"
        missing = second
        hint = "Calculate X first. Find the gate that reproduces every F value from X and C."
    else:
        prompt = intro+f"X = A ? B. F = X {second} C. The F column is {f}.\n"
        missing = first
        hint = "For each pair of rows, hold AB fixed and set C to 0 and then 1 to deduce X."
    answer = options.index(missing)+1
    return _number(prompt+f"Give the missing gate number. {menu}.", "option",hint,
                   f"With option {answer} ({missing}), "+work+"every row matches.",answer,choices=options)


def _buses(r):
    kind = r.randrange(3)
    if kind==0:
        width = r.randint(9,20)
        return _number(
            f"A CPU has a {width}-bit address bus and a {r.choice((8,16,32))}-bit data bus. Each address selects one byte. "
            "What is the maximum number of distinct bytes it can address?", "bytes",
            "Each address line carries one address bit. Data bus width gives the bits transferred at once.",
            f"A {width}-bit address has 2^{width} = {2**width} combinations, each addressing one byte.",2**width)
    if kind==1:
        width = r.choice((8,16,32,64))
        count = r.randint(10,99)
        cycles = (8*count + width-1)//width
        return _number(
            f"At most one {width}-bit word crosses a data bus per cycle. What is the minimum number of cycles needed to "
            f"send {count} bytes? The last word may be padded.", "cycles",
            "Convert to bits. A partly filled final word still needs a whole transfer cycle.",
            f"There are {count} × 8 = {8*count} bits. Divide by {width} and round up to {cycles} cycles.", cycles)
    width = r.randint(9,20)
    count = r.randint(2**(width-1)+1,2**width)
    return _number(
        f"A machine must select {count} different memory locations with binary addresses. What is the minimum address bus width in bits?",
        "bits","Find the fewest bits that provide enough distinct combinations.",
        f"2^{width-1} = {2**(width-1)} is below {count}, but 2^{width} = {2**width} is sufficient. The minimum is {width} bits.",width)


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
        hint = "BETWEEN includes both endpoints. SUM adds the values from all matching rows."
        work = "After filtering, add "+_csv(included)+" together"
    elif kind==1:
        expr = "COUNT(DISTINCT qty)"
        condition = f"qty > {low}"
        included = sorted({n for n in data if n>low})
        answer = len(included)
        hint = "Apply WHERE first, then use DISTINCT to remove duplicates."
        work = "The distinct matching values are "+_csv(included)
    else:
        data.append("NULL")
        expr = r.choice(("COUNT(qty)","COUNT(*)"))
        condition = f"qty >= {high} OR qty IS NULL"
        included = [n for n in data if n=="NULL" or n>=high]
        answer = len(included)-(expr=="COUNT(qty)")
        hint = "Find the matching rows. COUNT(*) counts every row. COUNT(column) ignores NULL in that column."
        work = "The matching values are "+_csv(included)+(". Exclude NULL" if expr=="COUNT(qty)" else ". Include rows containing NULL")
    r.shuffle(data)
    return _number(
        f"Stock(qty) has these values: {_csv(data)}. What single number is returned?\n"
        f"SELECT {expr} FROM Stock WHERE {condition}", "result",hint,work+f". The query returns {answer}.", answer)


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
        hint = "WHERE filters individual rows. Count the distinct shop identifiers that remain."
        work = ("The remaining shop identifiers are "+_csv(kept)+". Group by identifier" if kept else "The filter removes every row")
        task = "How many rows does this query return?"
        unit = "rows"
    elif kind==1:
        threshold = r.randint(8,20)
        query = f"SELECT shop, SUM(qty) FROM Sale GROUP BY shop HAVING SUM(qty) > {threshold}"
        totals = [sum(v for k,v in rows if k==i) for i in range(1,5)]
        answer = sum(n>threshold for n in totals)
        hint = "HAVING filters groups. Find each shop's total and test whether it is strictly greater than the limit."
        work = "The totals for shops 1 to 4 are "+_csv(totals)+f". Keep totals above {threshold}"
        task = "How many rows does this query return?"
        unit = "rows"
    else:
        shop = r.randint(1,4)
        operation = r.choice(("SUM","MAX","MIN"))
        query = f"SELECT shop, {operation}(qty) AS n FROM Sale GROUP BY shop"
        chosen = [v for k,v in rows if k==shop]
        answer = {"SUM":sum,"MAX":max,"MIN":min}[operation](chosen)
        hint = "Select the specified shop's rows, then apply the aggregate function in SELECT."
        work = f"The quantities for shop {shop} are "+_csv(chosen)+f". Apply {operation} to this group"
        task = f"What is n for shop {shop}?"
        unit = "result"
    return _number(f"Sale(shop,qty): {_records(rows)}\n{task}\n{query}",unit,hint,work+f". The result is {answer}.",answer)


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
        hint = "Find products with flag 1. Add every sale quantity for those products."
        work = "Add the matching quantities "+_csv(v for k,v in kept)+" together"
        answer = sum(v for k,v in kept)
    elif expr=="COUNT(*)":
        hint = "Each product may match several sales. COUNT(*) counts each matching row."
        work = "The matching sales have product identifiers "+_csv(k for k,v in kept)+". Count every row"
        answer = len(kept)
    else:
        hint = "Join and filter by identifier. Count each distinct S.id once, even for repeated sales."
        work = "The matching sales have product identifiers "+_csv(k for k,v in kept)+". Count each distinct identifier once"
        answer = len({k for k,v in kept})
    return _number(
        f"P(id,flag): {_records(products)}\nS(id,qty): {_records(sales)}\nWhat number is returned?\n"
        f"SELECT {expr} FROM P JOIN S ON P.id=S.id WHERE P.flag=1",
        "result",hint, f"The qualifying product identifiers are {_csv(sorted(featured))}. "+work+f". The result is {answer}.", answer)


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
