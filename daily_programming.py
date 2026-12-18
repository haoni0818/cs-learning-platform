"""Original, deterministic Paper 2 drills. No student text or past-paper assets.

Keep the order of random draws stable for in-flight challenges. Every question
defines its own array bounds, pointer conventions and file state as applicable.
"""
from random import Random


def _item(prompt, unit, hint, explanation, answer):
    from daily_items import Item
    return Item(prompt, unit, hint, explanation, str(answer))


def _choose(r, prompt, right, others, hint, explanation):
    choices = [right, *others]
    r.shuffle(choices)
    options = "\n".join(f"{i}. {s}" for i, s in enumerate(choices, 1))
    number = choices.index(right) + 1
    from daily_items import Item
    return Item(f"{prompt}\n{options}", "option", hint,
                f"{explanation}应选第 {number} 项（{right}）。", str(number),
                stem=prompt,options=tuple(choices))


def _join(values):
    return ", ".join(map(str, values))


def _arrays(r: Random):
    mode = r.randrange(4)
    if mode == 0:
        a, b = r.randint(0, 5), r.randint(0, 4)
        rows, cols = r.randint(3, 12), r.randint(2, 9)
        end, last = a + rows - 1, b + cols - 1
        return _item(f"DECLARE Seats : ARRAY[{a}:{end}, {b}:{last}] OF BOOLEAN\n"
                     "How many individual BOOLEAN values can Seats hold?", "values",
                     "上下界均可用。先分别数行和列，每一行包含一整组列。",
                     f"行数为 {end} − {a} + 1 = {rows}，列数为 {last} − {b} + 1 = {cols}。"
                     f"共 {rows} × {cols} = {rows*cols} 个元素。", rows*cols)
    if mode == 1:
        start = r.randint(0, 6)
        values = r.sample(range(15, 90), 6)
        first = r.randint(0, 3)
        values[r.randint(first+1, 5)] = values[first]
        return _item(f"A[{start}:{start+5}] contains {_join(values)} in index order.\n"
                     f"A linear search starts at index {start} and stops at the first match. "
                     f"Which index is returned for {values[first]}?", "index",
                     "下标从给定下界开始。找到目标值就停止，注意重复值。",
                     f"第 {first+1} 次比较首次相等。下标是 {start} + {first} = {start+first}，"
                     "后面的相同元素不会被检查。", start+first)
    if mode == 2:
        values = r.sample(range(10, 99), 5)
        limit = r.randint(2, 4)
        return _item(f"B[1:5] starts as {_join(values)}.\nFOR I ← 5 TO {limit} STEP -1\n"
                     "  B[I] ← B[I - 1]\nNEXT I\n" + f"What is B[{limit+1}] now?", "value",
                     "从大下标往小下标跟踪。每轮取左边一格的值，目标格会被覆盖。",
                     f"I = {limit+1} 时，B[{limit}] 还保留原值 {values[limit-1]}。"
                     f"它被复制到 B[{limit+1}]，后面的轮次不再改这一格。", values[limit-1])
    count = r.randint(6, 99)
    return _choose(r, f"Customer is a record type. Store exactly {count} Customer records in one array, "
                   "indexed from zero. Which type fits?",
                   f"ARRAY[0:{count-1}] OF Customer",
                   [f"ARRAY[1:{count}] OF Customer", f"ARRAY[0:{count}] OF Customer",
                    f"ARRAY[0:{count-1}] OF INTEGER"],
                   "检查起始下标、元素个数、元素类型这三个条件。",
                   f"从 0 开始的 {count} 个下标止于 {count-1}，每个位置都要存一条完整的 Customer 记录。")


def _records(r: Random):
    mode = r.randrange(4)
    field, other = r.sample(("Age", "Score", "Count", "Level", "Points"), 2)
    if mode == 0:
        i = r.randint(2, 45)
        return _choose(r, f"Team[1:50] is an array of records with fields {field} and {other}. "
                       f"Which expression reads {field} at index {i}?",
                       f"Team[{i}].{field}",
                       [f"Team.{field}[{i}]", f"Team[{i}].{other}", f"{field}.Team[{i}]"],
                       "先从数组中取出一条记录，再访问其中一个字段。",
                       f"Team[{i}] 是指定记录，点号后写需要的字段名 {field}。")
    if mode == 1:
        a, b, delta = r.sample(range(4, 36), 3)
        return _item(f"P and Q are records. Assignment copies all field values.\n"
                     f"P.{field} ← {a}\nP.{other} ← {b}\nQ ← P\nP.{field} ← P.{field} + {delta}\n"
                     f"Q.{other} ← P.{field}\nWhat is Q.{field}?", "value",
                     "给 P 和 Q 各画一行。复制后仅改动赋值符号左边的那个字段。",
                     f"复制时 Q.{field} 得到 {a}。后来 P.{field} 变成 {a+delta}，"
                     f"这个值写入 Q.{other}。Q.{field} 仍是 {a}。", a)
    if mode == 2:
        code = f"0{r.randrange(1000,10000)}"
        return _choose(r, f"A record has a five-digit Code, e.g. {code}. "
                       "The stored value itself must preserve all leading zeros. Which type fits?",
                       "STRING", ["INTEGER", "CHAR", "REAL"],
                       "思考哪些类型能原样保存多个字符，而非只保存数值。",
                       "数字型只保存数值，会丢掉前导零。CHAR 只保存一个字符，这里需要一串字符。")
    count = r.randint(4, 80)
    return _choose(r, f"Store a name, age and paid flag for each of {count} customers. "
                   "Keep each customer as one value with named, typed fields. Which structure fits?",
                   "An array of records",
                   ["An array of strings", "Three parallel arrays", "A 2D integer array"],
                   "同一位顾客的三个属性类型不同，还需要能把它们作为一个整体传递。",
                   "记录把 STRING、INTEGER 和 BOOLEAN 字段组合成一个值。把记录放进数组就能按下标选取顾客。")


def _files(r: Random):
    mode = r.randrange(4)
    if mode == 0:
        values = r.sample(range(10, 99), 6)
        skip = r.randint(1, 5)
        return _item(f"An open text file contains one number per line in this order: {_join(values)}.\n"
                     f"Starting at the beginning, {skip} READFILE operations succeed. "
                     "Which number does the next READFILE read?", "value",
                     "每次 READFILE 都读走一行。题目问下一次读到的值。",
                     f"前 {skip} 行已读完，下一行是第 {skip+1} 行，读到 {values[skip]}。", values[skip])
    if mode == 1:
        existing, extra = r.randint(4, 50), r.randint(1, 9)
        return _choose(r, f"A log has {existing} lines. Keep them and add {extra} lines at the end "
                       "without reading or rewriting the old data. Which OPENFILE mode?",
                       "APPEND", ["WRITE", "READ"],
                       "考虑哪种模式会保留文件内容，并把写入位置放在文件末尾。",
                       f"READ 只读，WRITE 会覆盖已有文件。要保留原来的 {existing} 行并在末尾追加，应使用追加模式。")
    if mode == 2:
        tag = r.choice("ABCD")
        labels = [tag]*r.randint(2, 5)
        labels += r.choices([c for c in "ABCD" if c != tag], k=7-len(labels))
        r.shuffle(labels)
        codes = [f"{s}{i}" for s,i in zip(labels, r.sample(range(10, 99), 7))]
        n = labels.count(tag)
        return _item(f"A text file has one code per line: {_join(codes)}.\n"
                     f"Scan from the start to EOF. Copy only lines starting with {tag} "
                     "to an empty file. How many lines are copied?", "lines",
                     "每次先检查是否还有一行可读，再检查这一行的首字符。最后一行也要检查。",
                     f"逐行读到文件末尾。以 {tag} 开头的编码为 {_join(c for c in codes if c[0]==tag)}，"
                     f"共复制 {n} 行。", n)
    rows, extra = r.sample(range(3, 30), 2)
    total = (rows+extra)*2
    return _item(f"A file has {rows} records, each stored on two lines. "
                 f"Open it FOR APPEND, add {extra} more records in the same format and close it. "
                 "When reopened FOR READ, how many single-line reads succeed before EOF?", "reads",
                 "先求追加后的记录数。每条记录占两行，一次读取一行。",
                 f"原有 {rows} 条记录均保留，再追加 {extra} 条，合计 {rows+extra} 条。"
                 f"每条要读两次，共 {total} 次。", total)


def _structure(r: Random):
    mode = r.randrange(4)
    count = r.randint(3, 30)
    if mode == 0:
        return _choose(r, f"A structure chart for a batch of {count} items has a curved arrow over "
                       "Read and Check. What does that arrow mean?",
                       "Repeat the pair", ["Choose one of the pair", "Pass data to Check", "Exit both modules"],
                       "区分弧形箭头、菱形和用于传递数据的箭头。想想一批项目应如何逐个处理。",
                       "弧形箭头表示迭代。它覆盖 Read 和 Check，表示反复执行这一组调用。")
    if mode == 1:
        good = r.randint(1,count-1)
        return _item("A structure chart shows a selection diamond. Each item calls either Accept "
                     f"or Reject, exactly once. For {count} items, Accept runs {good} times. "
                     "How often does Reject run?", "calls",
                     "菱形表示选择。每个项目只走其中一条分支。",
                     f"两条分支合计调用 {count} 次。Reject 调用 {count} − {good} = {count-good} 次。", count-good)
    if mode == 2:
        names = r.sample(("Load", "Sort", "Draw", "Print", "Save", "Check", "Send"), 5)
        root, parent, child, sib, leaf = names
        return _choose(r, "In this structure chart, each arrow means a direct call.\n"
                       f"{root} → {parent}, {root} → {sib}, {parent} → {child}, {child} → {leaf}\n"
                       f"Who calls {child} directly?", parent, [root, sib, leaf],
                       "从指定模块沿调用线向上找一层，只看直接上级。",
                       f"{root} 通过 {parent} 间接调用 {child}。直达 {child} 的调用线来自 {parent}。")
    value = r.choice(("Cost", "Rate", "Total", "Count", "Age"))
    caller, callee = r.sample(("Main", "Book", "Calculate", "Update", "Check"), 2)
    return _choose(r, f"{caller} calls {callee}. {value} is supplied by {caller} as a read-only input "
                   f"to {callee}. Which data arrow shows {value}?",
                   f"{caller} → {callee}", [f"{callee} → {caller}", "No data arrow", "Both directions"],
                   "从产生输入数据的模块开始，找到接收它的模块。",
                   f"{value} 由 {caller} 提供给 {callee}。它只作输入，无需把它传回。")


def _trace(r: Random):
    mode = r.randrange(4)
    if mode == 0:
        x = r.randint(1, 8)
        y = r.randint(2, 6)
        return _item(f"Trace the assignments in order.\nX ← {x}\nY ← {y}\nX ← X + Y\nY ← X + Y\n"
                     "X ← X - Y\nOUTPUT Y\nWhich value is output?", "value",
                     "每行只更新左边的变量。计算下一行时用更新后的值，注意最后输出的是哪一列。",
                     f"初始 (X,Y) = ({x},{y})。随后依次为 ({x+y},{y})、({x+y},{x+y+y})、"
                     f"({-y},{x+y+y})。输出 Y，即 {x+y+y}。", x+y+y)
    if mode == 1:
        x = r.randint(0, 6)
        step, count = r.randint(2, 7), r.randint(2, 6)
        end = x + count*step
        limit = end-r.randrange(step)
        values = _join(range(x+step,end+1,step))
        return _item(f"Trace this loop.\nN ← {x}\nREPEAT\n  N ← N + {step}\n"
                     f"UNTIL N >= {limit}\nHow many times does the assignment inside the loop run?", "times",
                     "REPEAT 先执行再检查。把每次赋值后的 N 记下来，首次满足条件的那次也要算。",
                     f"N 每次增加 {step}，记录为 {values}。直到第 {count} 次才不小于 {limit}。", count)
    if mode == 2:
        digits = r.sample(range(1, 10), 4)
        n = "".join(map(str,digits))
        total = sum(digits)
        return _item(f"Trace the final value of S.\nN ← {n}\nS ← 0\nWHILE N > 0\n"
                     "  S ← S + MOD(N, 10)\n  N ← DIV(N, 10)\nENDWHILE", "value",
                     "MOD 取个位，DIV 去掉个位。每轮先更新 S，再更新 N。",
                     f"从右往左取出的个位依次为 {_join(reversed(digits))}。"
                     f"N 降到 0 时终止，S = {' + '.join(map(str,reversed(digits)))} = {total}。", total)
    digits = r.sample(range(10, 90), 5)
    idx = r.randrange(1,5)
    p = r.randint(1,4)
    nxt = (idx+p-1) % 5 + 1
    return _item(f"A[1:5] contains {_join(digits)}.\nP ← {idx}\nOUTPUT A[P]\n"
                 f"P ← MOD(P - 1 + {p}, 5) + 1\nRETURN A[P]\n"
                 "What integer does the function return?", "value",
                 "把输出列和返回值分开。用原下标减一后位移、取余，再加一得到新的下标。",
                 f"OUTPUT 先显示 {digits[idx-1]}。P 更新为 MOD({idx-1+p}, 5) + 1 = {nxt}。"
                 f"RETURN 取 A[{nxt}]，得到 {digits[nxt-1]}。", digits[nxt-1])


def _linked(r: Random):
    mode = r.randrange(4)
    head, second, third, last, free = r.sample(range(1, 40), 5)
    if mode == 0:
        rows = [f"{i}→{j}" for i,j in zip((head,second,third,last),(second,third,last,-1))]
        r.shuffle(rows)
        return _item(f"Head = {head}. Links (index→next) are {_join(rows)}. Null = -1.\n"
                     "Starting at Head, follow exactly two links. Which node index do you reach?", "index",
                     "从 Head 指定的结点开始，每次把当前下标换成它保存的链接。",
                     f"从 {head} 出发，第一次到 {second}，第二次到 {third}。不要按照物理下标的大小遍历。", third)
    if mode == 1:
        return _item(f"A singly linked list uses node indices {head} → {second} → {third} → {last} → -1. "
                     f"Delete node {second} without moving data. What must Next[{head}] contain now?", "index",
                     "找到被删结点的前驱和后继，让前驱跳过它。",
                     f"Next[{second}] 原来是 {third}。把这个链接复制给 Next[{head}]，留下 {head} → {third} → {last}。", third)
    if mode == 2:
        return _item(f"A non-empty singly linked list starts at index {head}. "
                     f"Insert a new node at index {free} before the current head. "
                     f"What must Next[{free}] contain?", "index",
                     "先把新结点链接到原链表的第一个结点，再修改头指针。",
                     f"保存原头下标 {head} 到 Next[{free}]。再把 Head 改成 {free}，原链表仍可到达。", head)
    a,b,c,d = sorted(r.sample(range(100, 200),4))
    return _item(f"An ascending linked list stores (index, data): ({head}, {a}) → ({second}, {b}) → "
                 f"({third}, {d}). Insert ({free}, {c}) in order. What index is stored in Next[{free}]?", "index",
                 "按数据值确定插入位置。链接字段里存的是后继结点下标。",
                 f"{b} < {c} < {d}。新结点的后继存有 {d}，下标是 {third}。"
                 f"令 Next[{free}] = {third}，随后令 Next[{second}] = {free}。", third)


def _stack(r: Random):
    mode = r.randrange(4)
    a,b,c,d,e = r.sample(range(10,99),5)
    if mode == 0:
        count = r.randint(2,4)
        vals = [a,b,c,d,e]
        return _item(f"An empty stack receives PUSH operations in order: {_join(vals)}.\n"
                     f"After {count} POP operations, what value does the next POP return?", "value",
                     "后进先出。先从右端划去已经弹出的值，再找新的栈顶。",
                     f"前 {count} 次依次弹出 {_join(reversed(vals[-count:]))}。"
                     f"下一次取出 {vals[-count-1]}。", vals[-count-1])
    if mode == 1:
        size, used = r.randint(12, 30), r.randint(3, 10)
        return _item(f"S[0:{size-1}] is a stack. Top stores the index of the last occupied slot, "
                     f"initially {used-1}. How many more PUSH operations can succeed without a POP?", "pushes",
                     "Top 指向已占用的位置。确定第一个空下标，再数到上界。",
                     f"共有 {size} 个位置。0 到 {used-1} 已占用 {used} 个，"
                     f"还能压入 {size} − {used} = {size-used} 个。", size-used)
    if mode == 2:
        return _item(f"A stack holds {_join((a,b,c,d))} from bottom to top.\n"
                     f"POP twice, PUSH {e}, then POP once. Which value is on top now?", "value",
                     "逐个写出栈的变化。题目问操作结束时的栈顶。",
                     f"先弹出 {d} 和 {c}。再压入 {e} 后立即将其弹出，栈内只剩 {a}、{b}，栈顶为 {b}。", b)
    base = r.randint(0, 4)
    size = r.randint(6, 24)
    return _item(f"A stack occupies A[{base}:{base+size-1}]. Top is the next free index and equals "
                 "the lower bound when empty. What is Top after filling every slot?", "index",
                 "这里 Top 指向下一空位。最后一次成功入栈后它还要向前移动一格。",
                 f"满栈最后一个已用下标是 {base+size-1}。Top 等于 {base+size-1} + 1 = {base+size}，"
                 "此时不能再用该值访问数组。", base+size)


def _circular(r: Random):
    mode = r.randrange(4)
    size = r.randint(6, 14)
    start = r.randint(2, size-1)
    if mode == 0:
        steps = r.randint(size-start,size-1)
        end = (start+steps) % size
        return _item(f"Q[0:{size-1}] is a circular queue. Rear = {start} points to the next free slot. "
                     f"After {steps} successful enqueues, what is Rear?", "index",
                     "每次成功入队，尾指针向前移动一格。超过上界后回到 0。",
                     f"共 {size} 个位置。Rear = MOD({start} + {steps}, {size}) = {end}。", end)
    if mode == 1:
        base = r.randint(1,4)
        steps = r.randint(size-start,size-1)
        end = base + (start+steps)%size
        return _item(f"Q[{base}:{base+size-1}] is a full circular queue. Front = {base+start} points to "
                     f"the next item to remove. After {steps} dequeues, what is Front?", "index",
                     "先减去下界，把位置换成从零开始的偏移。移动、取余后再加回下界。",
                     f"起始偏移为 {base+start} − {base} = {start}。"
                     f"Front = {base} + MOD({start} + {steps}, {size}) = {end}。", end)
    if mode == 2:
        rear = r.randrange(start)
        count = size-start+rear
        return _item(f"Q[0:{size-1}] is a non-empty circular queue. Front = {start} points to the first item. "
                     f"Rear = {rear} points to the next free slot. How many items are stored?", "items",
                     "先从 Front 数到数组末尾，再从 0 数到 Rear 之前。Rear 本身不计入。",
                     f"从 {start} 到 {size-1} 有 {size-start} 项，回绕后还有 {rear} 项。"
                     f"共 {size-start} + {rear} = {count} 项。", count)
    vals = r.sample(range(11,98),5)
    front = r.randint(2,4)
    steps = r.randint(5-front,4)
    index = (front+steps)%5
    return _item(f"A full circular queue Q[0:4] holds {_join(vals)} in index order. "
                 f"Front = {front} points to the first item. After {steps} dequeues, "
                 "which value will the next dequeue return?", "value",
                 "按先进先出跟踪头指针，越过下标 4 就回到 0。最后读取指针所指的值。",
                 f"出队 {steps} 次后，Front = MOD({front} + {steps}, 5) = {index}。"
                 f"下一次出队得到 Q[{index}] 的值 {vals[index]}。", vals[index])


BUILDERS = {
    "Arrays": _arrays, "Records": _records, "Files": _files,
    "模块结构图": _structure, "跟踪表": _trace, "Linked list": _linked,
    "Stack": _stack, "Circular queue": _circular,
}
