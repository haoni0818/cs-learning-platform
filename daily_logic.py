"""Original AS algorithm and programming questions with locally checkable answers.

All inputs are synthetic. Keep template choice and random draws stable for
students resuming an existing path. No student answer is executed.
"""


def _item(prompt, unit, hint, work, answer, notation="denary"):
    from daily_items import Item
    return Item(prompt,unit,hint,work,str(answer),notation)


def _choose(r, prompt, correct, alternatives, hint, work):
    from daily_items import Item
    options = [correct,*alternatives]
    r.shuffle(options)
    rows = "\n".join(f"{i}. {s}" for i,s in enumerate(options,1))
    number = options.index(correct)+1
    return Item(f"{prompt}\n{rows}", "option",hint, f"{work}应选 {number}（{correct}）。",
                str(number),stem=prompt,options=tuple(options))


def _csv(values):
    return ", ".join(map(str,values))


def _constructs(r):
    mode = r.randrange(4)
    if mode==0:
        n = r.randint(4,32)
        examples = {
            "FOR":f"Process exactly {n} entries using a count-controlled loop.",
            "WHILE":f"Test the condition X < {n} before each iteration. The body might run zero times.",
            "REPEAT":f"Run the body at least once, then test whether the input is less than {n} after each iteration.",
            "IF":f"Choose one of two messages based on whether X < {n}. No repetition is needed.",
        }
        op = r.choice(list(examples))
        return _choose(r,examples[op]+" Which single construct directly matches this description?",
                       op,[name for name in examples if name!=op],
                       "区分计数循环、先判断和后判断。只需选择一次时可用分支。",
                       "FOR 按计数控制，WHILE 先判断，REPEAT 先执行后判断，IF 只负责选择。")
    if mode==1:
        count = r.randint(2,18)
        return _item(f"Ready() returns TRUE on its first {count} calls, then FALSE.\n"
                     "WHILE Ready()\n  CALL Tick()\nENDWHILE\nHow many times is Ready() called?",
                     "calls","WHILE 每次进入循环体之前都要检查条件。别漏掉令循环结束的检查。",
                     f"前 {count} 次检查均为真，还需一次为假的检查才能退出。因此共调用 {count+1} 次。",count+1)
    if mode==2:
        count = r.randint(2,12)
        return _item(f"Done() returns TRUE for the first time on call {count}.\n"
                     "REPEAT\n  CALL Tick()\n  CALL Tick()\nUNTIL Done()\nHow many times is Tick() called?",
                     "calls","REPEAT 先执行完整的循环体。每一轮结束时才检查 Done()。",
                     f"第 {count} 次检查为真时，循环体已经执行了 {count} 次。每轮都调用 Tick() 两次，共 {count} × 2 = {2*count} 次。",
                     2*count)
    repeats = r.randint(3,20)
    return _item(f"Limit() always returns the same value. Count only explicit calls to Limit().\n"
                 f"FOR I ← 1 TO {repeats}\n  OUTPUT Limit() + I\nNEXT I\n"
                 "How many calls would be saved by calling it once before the loop and reusing the result?",
                 "calls","比较原循环中的调用总数和把固定结果提前保存后的调用次数。",
                 f"原来每轮调用 1 次，共 {repeats} 次。循环前只需调用 1 次，可以少调用 {repeats-1} 次。",repeats-1)


def _expressions(r):
    mode = r.randrange(4)
    if mode==0:
        n,base = r.randint(50,500),r.randint(3,15)
        q,rem = divmod(n,base)
        return _item(f"N ← {n}\nD ← {base}\nEvaluate DIV(N, D) + MOD(N, D) for these positive integers.",
                     "integer","DIV 给出整数商，MOD 给出余数。两者都用原始的 N 和 D。",
                     f"{n} = {q} × {base} + {rem}。商加余数为 {q} + {rem} = {q+rem}。",q+rem)
    if mode==1:
        n,offset = r.randint(10,60),r.randint(2,8)
        divisor = r.randint(3,10)
        subtotal = n+offset
        answer = (3*subtotal)%divisor
        return _item(f"A ← {n}\nB ← {offset}\nEvaluate MOD((A + B) * 3, {divisor}) for positive integers.",
                     "integer","先计算括号里的和并乘以 3，最后才求除法的余数。",
                     f"先得 {subtotal} × 3 = {3*subtotal}。{3*subtotal} 除以 {divisor}，余数为 {answer}。",
                     answer)
    if mode==2:
        a,b = r.randint(3,15),r.randint(6,20)
        bits = (a<=b, a%2==0, b>10)
        outcome = (bits[0] and not bits[1], bits[1] or bits[2], not (bits[0] or bits[2]))
        result = "".join(str(int(bit)) for bit in outcome)
        return _item(
            f"A={a}, B={b}. Let P = (A <= B), Q = (MOD(A, 2) = 0), R = (B > 10).\n"
            "Write the results as 3 bits in order (TRUE=1, FALSE=0):\nP AND (NOT Q)\nQ OR R\nNOT (P OR R)",
            "3 bits","分别记下 P、Q、R 的值，再按括号和 NOT 的作用范围计算。",
            f"P、Q、R 分别为 {_csv(int(x) for x in bits)}。三个表达式依次得到 "
            f"{_csv(int(x) for x in outcome)}，合并为 {result}。",result,"binary")
    a,b,c = r.randint(4,50),r.randint(2,9),r.randint(2,8)
    answer = a+(b*c)
    return _item(f"A ← {a}\nB ← {b}\nC ← {c}\nWhat integer is output?\nOUTPUT A + B * C",
                 "integer","乘法的优先级高于加法。",
                 f"先计算 {b} × {c} = {b*c}，再加 {a} 得到 {answer}。",answer)


def _branches(r):
    mode = r.randrange(4)
    threshold = r.randint(10,70)
    x = threshold+r.choice((-2,-1,0,0,1,2))
    if mode==0:
        step = r.randint(3,9)
        interim = x+step if x<threshold else x
        final = interim*2 if interim>=threshold else interim
        return _item(f"X ← {x}\nIF X < {threshold} THEN\n  X ← X + {step}\nENDIF\n"
                     f"IF X >= {threshold} THEN\n  X ← X * 2\nENDIF\nWhat is the final X?",
                     "value","两个 IF 独立执行。第二个判断使用第一个判断结束后 X 的最新值。",
                     f"第一次判断后 X = {interim}。第二次检查 {interim} ≥ {threshold} 成立，故最终 X = {final}。",final)
    if mode==1:
        small,equal,large = r.sample(range(1,100),3)
        result = small if x<threshold else equal if x==threshold else large
        return _item(f"X ← {x}\nIF X < {threshold} THEN\n  OUTPUT {small}\nELSE\n"
                     f"  IF X = {threshold} THEN\n    OUTPUT {equal}\n  ELSE\n    OUTPUT {large}\n  ENDIF\nENDIF\n"
                     "What value is output?", "value","只有外层条件为假时，才检查内层的相等条件。",
                     f"{x} {'小于' if x<threshold else '等于' if x==threshold else '大于'} {threshold}，"
                     f"只执行对应的一条 OUTPUT，得到 {result}。",result)
    if mode==2:
        low,mid,high = r.sample(range(10,70),3)
        result = low if x<threshold else mid if x<=threshold+1 else high
        return _item(f"X ← {x}\nCASE OF X\n  0 TO {threshold-1} : OUTPUT {low}\n"
                     f"  {threshold} TO {threshold+1} : OUTPUT {mid}\n  OTHERWISE : OUTPUT {high}\nENDCASE\n"
                     "What value is output? Both ends of each range are included.",
                     "value","检查 X 所在的闭区间。所有列出的区间都不匹配时才进入 OTHERWISE。",
                     f"{x} "+("落在第一段" if x<threshold else "落在第二段" if x<=threshold+1 else "不在前两段内")
                     +f"，输出 {result}。", result)
    y = r.randint(1,20)
    yes,no = r.sample(range(10,100),2)
    result = yes if (x>=threshold and y%2==0) else no
    return _item(f"X ← {x}\nY ← {y}\nIF (X >= {threshold}) AND (MOD(Y, 2) = 0) THEN\n"
                 f"  OUTPUT {yes}\nELSE\n  OUTPUT {no}\nENDIF\nWhat value is output?",
                 "value","两个条件必须同时成立。用余数判断 Y 是否为偶数。",
                 f"X ≥ {threshold} 为{_truth(x>=threshold)}，Y 为偶数这一条件为{_truth(y%2==0)}。输出 {result}。",result)


def _truth(condition):
    return "真" if condition else "假"


def _loops(r):
    mode = r.randrange(4)
    if mode in (0,1):
        step = r.randint(2,6)
        low = r.randint(1,12)
        high = low+r.randint(2,7)*step+r.randrange(step)
        start,end,delta = (low,high,step) if mode==0 else (high,low,-step)
        values = list(range(start,end+(1 if delta>0 else -1),delta))
        return _item(f"FOR I ← {start} TO {end} STEP {delta}\n  OUTPUT I\nNEXT I\n"
                     "How many times does OUTPUT execute? The end value is included if reached.",
                     "times","按步长列出循环变量。到达边界也执行一次，若一步越过边界就结束。",
                     f"I 的取值依次为 {_csv(values)}，共输出 {len(values)} 次。",len(values))
    if mode==2:
        start = r.randint(2,10)
        stop = start*(2**r.randint(1,5)) + r.choice((0,1))
        n = start
        values = []
        while n<stop:
            n *= 2
            values.append(n)
        return _item(f"N ← {start}\nWHILE N < {stop}\n  N ← N * 2\nENDWHILE\nHow many times is N doubled?",
                     "times","每次翻倍前检查严格小于。首次达到或超过界限时不再翻倍。",
                     f"每轮结束时的 N 依次为 {_csv(values)}。共翻倍 {len(values)} 次。",len(values))
    start = r.randint(12,35)
    stop,step = r.randint(5,start+4),r.randint(2,6)
    times = max(1,(start-stop+step-1)//step)
    return _item(f"N ← {start}\nREPEAT\n  N ← N - {step}\nUNTIL N <= {stop}\nHow many subtractions take place?",
                 "times","先减再检查，所以即使初值已经满足条件，也会做一次减法。",
                 f"每轮结束时 N 为 {_csv(start-step*i for i in range(1,times+1))}。共减了 {times} 次。",times)


def _totals(r):
    mode = r.randrange(4)
    items = [r.randint(1,20) for _ in range(7)]
    if mode==0:
        limit = r.randint(6,16)
        items[3] = limit
        picked = [x for x in items if x>=limit]
        return _item(f"A[1:7] holds {_csv(items)}.\nC ← 0\nFOR I ← 1 TO 7\n"
                     f"  IF A[I] >= {limit} THEN\n    C ← C + 1\n  ENDIF\nNEXT I\nWhat is C?",
                     "count","条件包含等于边界值的项。每次符合条件只加 1。",
                     f"入选的数据为 {_csv(picked)}，每个位置计一次，最终 C = {len(picked)}。",len(picked))
    if mode==1:
        position = r.randint(2,5)
        items[position] = -1
        total = sum(items[:position])
        return _item(f"Inputs in order: {_csv(items)}.\nS ← 0\nINPUT X\nWHILE X <> -1\n"
                     "  S ← S + X\n  INPUT X\nENDWHILE\nWhat is the final S?", "sum",
                     "遇到终止值立刻退出，它本身和后面的数据都不会累加。",
                     f"只对 {_csv(items[:position])} 求和，得到 S = {total}。",total)
    if mode==2:
        picked = items[::2]
        init = r.randint(1,10)
        total = init+sum(picked)
        return _item(f"A[1:7] holds {_csv(items)}.\nS ← {init}\nFOR I ← 1 TO 7 STEP 2\n"
                     "  S ← S + A[I]\nNEXT I\nWhat is the final S?", "sum",
                     "注意数组从下标 1 开始。累加器有一个非零初值。",
                     f"下标 1、3、5、7 的值为 {_csv(picked)}，加上初始值 {init} 得到 {total}。",total)
    items = [x-21 for x in items]
    best = max(items)
    return _item(f"A[1:7] holds {_csv(items)}.\nBest ← A[1]\nFOR I ← 2 TO 7\n"
                 "  IF A[I] > Best THEN\n    Best ← A[I]\n  ENDIF\nNEXT I\nWhat is Best?",
                 "value","用第一个元素作起点。遇到更大的值才替换，负数也照常比较。",
                 f"依次比较七项，最后保留最大值 {best}，首次出现在下标 {items.index(best)+1}。",best)


def _strings(r):
    mode = r.randrange(4)
    text = "".join(r.sample("ABCDEFGHJKLMNPQRSTUVWXYZ",10))
    start = r.randint(2,5)
    length = r.randint(2,5)
    if mode==0:
        position = start+length-1
        answer = text[position-1]
        return _item(f'S ← "{text}"\nMID(S, {start}, {length}) takes {length} characters starting at position {start} '
                     "(first position is 1). Give the last letter of the result.", "A–Z",
                     "起点本身就是第一个字符，最后的位置为起点加长度再减 1。",
                     f"截得 {text[start-1:position]}，末位在位置 {start} + {length} − 1 = {position}，即 {answer}。",
                     answer,"letter")
    if mode==1:
        position = len(text)-length+1
        answer = text[-length]
        return _item(f'S ← "{text}"\nT ← LEFT(S, {start}) & RIGHT(S, {length})\n'
                     f"LEFT and RIGHT take that many characters from the indicated end. & joins the strings. "
                     f"What letter is at position {start+1} of T (counting from 1)?", "A–Z",
                     "先取左侧和右侧片段再拼接。目标位置是第二段的开头。",
                     f"T = {text[:start]+text[-length:]}。第二段从原串第 {position} 位开始，目标字符为 {answer}。",
                     answer,"letter")
    if mode==2:
        text = list(text)
        count = r.randint(1,6)
        positions = r.sample(range(10),count+1)
        for i in positions[:count]:
            text[i] = "Z"
        text[positions[-1]] = "z"
        text = "".join(text)
        found = [i for i,ch in enumerate(text,1) if ch=="Z"]
        return _item(f'S ← "{text}"\nHow many positions match uppercase Z exactly? Comparisons are case-sensitive.',
                     "matches","逐字比较。小写 z 与大写 Z 的字符编码不同。",
                     f"从 1 开始计数，大写 Z 出现在位置 {_csv(found)}，共 {len(found)} 次。",len(found))
    fragment = text[:start]
    matches = r.randint(2,6)
    value = (fragment+"-")*matches+text[-length:]
    size = len(value)-matches*start+matches
    return _item(f'S ← "{value}"\nReplace every occurrence of "{fragment}" by a single "*". '
                 "What is LENGTH(S) after the replacements? Each hyphen counts as one character.", "length",
                 "每处替换的净变化等于新片段长度减去旧片段长度。分隔符仍保留。",
                 f"原长 {len(value)}，替换 {matches} 处，每处减少 {start-1}。结果是 {size}。",size)


def _interfaces(r):
    mode = r.randrange(4)
    if mode==0:
        name,result = r.choice((("IsValid","BOOLEAN"),("Cost","REAL"),("Label","STRING"),("Count","INTEGER")))
        declarations = ["INTEGER","BOOLEAN","STRING","REAL"]
        head = f"FUNCTION {name}(X : INTEGER) RETURNS "
        return _choose(r,f"{name} takes one INTEGER. Which return type matches this required header?\n{head}?"
                       f"\nReturn a {dict(BOOLEAN='truth value',REAL='number that can have a fractional part',STRING='string of text',INTEGER='count stored as a whole number')[result]}.",
                       result,[d for d in declarations if d!=result],
                       "区分输入参数类型和返回值类型。这里只看函数应交回的结果。",
                       f"{name} 的返回类型应为 {result}。")
    if mode==1:
        a,b = r.randint(20,60),r.randint(1,19)
        output = a-b
        return _item(f"FUNCTION Diff(A : INTEGER, B : INTEGER) RETURNS INTEGER\n  RETURN A - B\nENDFUNCTION\n"
                     f"X ← {b}\nY ← {a}\nOUTPUT Diff(Y, X)\nWhat is output?", "integer",
                     "实参依次对应形参。检查函数调用中两个变量的排列顺序。",
                     f"第一个实参 Y 传给 A，第二个实参 X 传给 B。差值为 {a} − {b} = {output}。",output)
    if mode==2:
        num = r.randint(3,20)
        proc = f"PrintRow({num})"
        return _choose(r,f"PROCEDURE PrintRow(N : INTEGER)\nWhich statement invokes this procedure with {num}?",
                       "CALL "+proc,["OUTPUT "+proc, "N ← "+proc, "RETURN "+proc],
                       "过程通过 CALL 语句调用，题目没有为它定义返回值。",
                       "PrintRow 只执行操作，不产生可赋给变量的函数值。")
    n = r.randint(2,30)
    expr = f"N + {n}"
    return _choose(r, "FUNCTION Increase(N : INTEGER) RETURNS INTEGER\n  ?\nENDFUNCTION\n"
                   f"Which line returns N increased by {n} to the caller?",
                   "RETURN "+expr,["OUTPUT "+expr, "N ← "+expr, "RETURN N"],
                   "函数需要用 RETURN 把计算结果交给调用者。",
                   f"增加后的表达式为 {expr}，应把新值作为函数结果交回。")


def _scope(r):
    mode = r.randrange(4)
    initial,delta = r.randint(10,60),r.randint(2,9)
    if mode in (0,1):
        passing = "BYREF" if mode==1 else "BYVAL"
        answer = initial+2*delta if mode==1 else initial
        method = (f"按引用传递，两次调用依次把 A 改为 {initial+delta} 和 {answer}" if mode==1 else
                  f"按值传递，两次调用都只将副本 X 改到 {initial+delta}，调用方的 A 未被修改")
        return _item(f"PROCEDURE Add({passing} X : INTEGER)\n  X ← X + {delta}\nENDPROCEDURE\n"
                     f"A ← {initial}\nCALL Add(A)\nCALL Add(A)\nWhat is the final value of A?",
                     "value","检查 X 是实参的副本，还是与调用方变量共用同一存储位置。",
                     f"{method}。最终 A = {answer}。",answer)
    if mode==2:
        n = r.randint(2,9)
        result = initial+n*delta
        return _item(f"G is global, initially {initial}. T is local to each call.\n"
                     f"PROCEDURE Update()\n  DECLARE T : INTEGER\n  T ← {delta}\n  G ← G + T\nENDPROCEDURE\n"
                     f"What is G after {n} calls to Update()?", "value",
                     "G 在调用结束后仍保留新值。每次进入过程都重新设置 T。",
                     f"每次 G 增加 {delta}，连续 {n} 次后为 {initial} + {n} × {delta} = {result}。",result)
    n = r.randint(2,9)
    result = initial+delta
    return _item(f"X is local to each call.\nPROCEDURE Show()\n  DECLARE X : INTEGER\n  X ← {initial}\n"
                 f"  X ← X + {delta}\n  OUTPUT X\nENDPROCEDURE\nWhat is the last output after {n} calls to Show()?",
                 "value","先找到过程内部每次都会执行的初始化语句。",
                 f"每次调用都把局部变量重新设为 {initial}，再加 {delta}。每次输出均为 {result}。",result)


def _validation(r):
    mode = r.randrange(4)
    if mode==0:
        digits = [r.randint(0,9) for _ in range(4)]
        weights = [r.choice((1,3,7,9)) for _ in range(4)]
        terms = [d*w for d,w in zip(digits,weights)]
        answer = (-sum(terms))%10
        code = "".join(map(str,digits))
        return _item(f"Digits {code} have weights {_csv(weights)} from left to right. "
                     "Add one check digit (weight 1) to the weighted sum to make a multiple of 10. Give that digit.",
                     "digit","先把四个对应乘积相加。若总和已经是 10 的倍数，校验位应为 0。",
                     f"各项为 {_csv(terms)}，合计 {sum(terms)}。补 {answer} 得 {sum(terms)+answer}，可被 10 整除。",answer)
    if mode==1:
        bits = f"{r.randint(1,255):08b}"
        pos = r.randint(1,8)
        value = int(bits[pos-1])
        partial = bits[:pos-1]+"?"+bits[pos:]
        odd = bits.count("1")%2
        name = "odd" if odd else "even"
        return _item(f"An 8-bit input {partial} must have {name} parity across all eight bits. "
                     "Give the missing bit, either 0 or 1.", "bit",
                     "统计已经出现的 1，再判断还需不需要补入一个 1。",
                     f"已知部分有 {partial.count('1')} 个 1。要得到{'奇' if odd else '偶'}数个 1，"
                     f"缺失位应为 {value}，完整输入为 {bits}。",value,"binary")
    if mode==2:
        maximum = r.choice((28,29,30,31))
        values = [0,1,maximum,maximum+1,*r.choices((0,2,28,29,30,31,32),k=4)]
        r.shuffle(values)
        valid = [n for n in values if 1<=n<=maximum]
        return _item(f"Day numbers are checked for a specific month with {maximum} days. Inputs: {_csv(values)}.\n"
                     f"How many inputs pass (Day >= 1) AND (Day <= {maximum})? Count duplicate entries separately.",
                     "entries","从 1 到该月最后一天都有效。注意检查上界和下界。",
                     f"通过条件的输入依次是 {_csv(valid)}，共 {len(valid)} 项。",len(valid))
    low = r.randint(2,10)
    high = low+r.randint(9,20)
    values = [low,high,low-1,high+1,*r.sample(range(low+1,high),3)]
    r.shuffle(values)
    accepted = [n for n in values if low<n<high]
    first = next(n for n in values if n in (low,high))
    return _item(f"A faulty test accepts (N > {low}) AND (N < {high}). The specification includes both limits.\n"
                 f"Inputs: {_csv(values)}. What is the first value wrongly rejected, reading left to right?",
                 "value","对照严格比较和包含边界的比较。越界值本来就该被拒绝。",
                 f"程序接受 {_csv(accepted)}。错误在于排除了 {low} 和 {high}，其中先出现的是 "
                 f"{first}。",first)


def _time(r):
    mode = r.randrange(4)
    if mode==0:
        hour,minute = r.randint(18,23),r.randint(1,59)
        elapsed = r.randint(370,780)
        next_hour, next_min = divmod(minute+elapsed,60)
        result = (hour+next_hour)%24
        return _item(f"A 24-hour clock reads {hour:02d}:{minute:02d}. It advances {elapsed} minutes with no clock changes. "
                     "Give only the hour field (0 to 23) after the advance.", "hour",
                     "先处理分钟向小时的进位。越过午夜后小时从 0 重新开始。",
                     f"分钟合计 {minute+elapsed}，进 {next_hour} 小时，余 {next_min} 分。"
                     f"小时字段为 MOD({hour} + {next_hour}, 24) = {result}。",result)
    if mode==1:
        start = r.randint(2,12)
        seconds = r.randint(0,59)
        elapsed = r.randint(1,60*start)
        left = start*60+seconds-elapsed
        return _item(f"A countdown starts at {start:02d}:{seconds:02d} (minutes:seconds). After {elapsed} seconds, "
                     "give only the seconds field of the remaining time (0 to 59).", "seconds",
                     "统一换算为秒，减去已经经过的时间，再取不足一分钟的部分。",
                     f"还剩 {60*start+seconds} − {elapsed} = {left} 秒。秒字段为 MOD({left}, 60) = {left%60}。",left%60)
    if mode==2:
        day = r.randint(1,7)
        weeks = r.randint(2,4)
        result = day+7*(weeks-1)
        return _item(f"The first Sunday of a month is on day {day}. What day number is Sunday number {weeks} "
                     "of that month? Count the first Sunday as number 1.", "day",
                     "相邻两个星期日相差 7 天。第一个星期日已经给出。",
                     f"再经过 {weeks-1} 周，所以日期为 {day} + {weeks-1} × 7 = {result} 日。",result)
    last = r.randint(28,31)
    day = r.randint(18,last)
    advance = r.randint(last-day+1,last-day+20)
    result = day+advance-last
    return _item(f"Today is day {day} of a {last}-day month. A program advances the date by {advance} whole days. "
                 "What day number in the next month does it reach?", "day",
                 "先算到本月最后一天还差几天。再往后一天是下月 1 日。",
                 f"到本月末需 {last-day} 天，剩余 {advance} − {last-day} = {result} 天，故到下月 {result} 日。",
                 result)


BUILDERS = {
    "Constructs and loops": _constructs,
    "表达式求值": _expressions,
    "条件分支": _branches,
    "循环控制": _loops,
    "累计与统计": _totals,
    "字符串处理": _strings,
    "子程序接口": _interfaces,
    "参数传递与作用域": _scope,
    "输入检查与校验": _validation,
    "日期与时间运算": _time,
}
