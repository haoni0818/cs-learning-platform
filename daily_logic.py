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
    return Item(f"{prompt}\n{rows}", "option",hint, f"{work} Choose option {number} ({correct}).",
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
                       "Decide whether the task needs a counter, a test before or after each iteration, or a single decision.",
                       "FOR counts iterations, WHILE tests first, REPEAT tests afterwards and IF makes a decision.")
    if mode==1:
        count = r.randint(2,18)
        return _item(f"Ready() returns TRUE on its first {count} calls, then FALSE.\n"
                     "WHILE Ready()\n  CALL Tick()\nENDWHILE\nHow many times is Ready() called?",
                     "calls","WHILE tests its condition before entering the body. Include the final failed test.",
                     f"The first {count} tests return TRUE. One more returns FALSE, giving {count+1} calls.",count+1)
    if mode==2:
        count = r.randint(2,12)
        return _item(f"Done() returns TRUE for the first time on call {count}.\n"
                     "REPEAT\n  CALL Tick()\n  CALL Tick()\nUNTIL Done()\nHow many times is Tick() called?",
                     "calls","REPEAT runs the whole body before testing Done().",
                     f"When test {count} returns TRUE, the body has run {count} times. Tick() runs twice per iteration, giving {count} × 2 = {2*count} calls.",
                     2*count)
    repeats = r.randint(3,20)
    return _item(f"Limit() always returns the same value. Count only explicit calls to Limit().\n"
                 f"FOR I ← 1 TO {repeats}\n  OUTPUT Limit() + I\nNEXT I\n"
                 "How many calls would be saved by calling it once before the loop and reusing the result?",
                 "calls","Compare repeated calls with storing a fixed result before the loop.",
                 f"The original loop makes {repeats} calls. Calling once before the loop saves {repeats-1} calls.",repeats-1)


def _expressions(r):
    mode = r.randrange(4)
    if mode==0:
        n,base = r.randint(50,500),r.randint(3,15)
        q,rem = divmod(n,base)
        return _item(f"N ← {n}\nD ← {base}\nEvaluate DIV(N, D) + MOD(N, D) for these positive integers.",
                     "integer","DIV gives the integer quotient and MOD the remainder. Use the original N and D for both.",
                     f"{n} = {q} × {base} + {rem}. Adding quotient and remainder gives {q} + {rem} = {q+rem}.",q+rem)
    if mode==1:
        n,offset = r.randint(10,60),r.randint(2,8)
        divisor = r.randint(3,10)
        subtotal = n+offset
        answer = (3*subtotal)%divisor
        return _item(f"A ← {n}\nB ← {offset}\nEvaluate MOD((A + B) * 3, {divisor}) for positive integers.",
                     "integer","Add inside the brackets, multiply by 3, then find the remainder.",
                     f"{subtotal} × 3 = {3*subtotal}. Dividing {3*subtotal} by {divisor} leaves remainder {answer}.",
                     answer)
    if mode==2:
        a,b = r.randint(3,15),r.randint(6,20)
        bits = (a<=b, a%2==0, b>10)
        outcome = (bits[0] and not bits[1], bits[1] or bits[2], not (bits[0] or bits[2]))
        result = "".join(str(int(bit)) for bit in outcome)
        return _item(
            f"A={a}, B={b}. Let P = (A <= B), Q = (MOD(A, 2) = 0), R = (B > 10).\n"
            "Write the results as 3 bits in order (TRUE=1, FALSE=0):\nP AND (NOT Q)\nQ OR R\nNOT (P OR R)",
            "3 bits","Write down P, Q and R. Check the brackets and which value NOT applies to.",
            f"P, Q and R are {_csv(int(x) for x in bits)}. The expressions give "
            f"{_csv(int(x) for x in outcome)}, forming {result}.",result,"binary")
    a,b,c = r.randint(4,50),r.randint(2,9),r.randint(2,8)
    answer = a+(b*c)
    return _item(f"A ← {a}\nB ← {b}\nC ← {c}\nWhat integer is output?\nOUTPUT A + B * C",
                 "integer","Multiplication takes precedence over addition.",
                 f"{b} × {c} = {b*c}. Adding {a} gives {answer}.",answer)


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
                     "value","The IF statements run independently. The second test uses the updated value of X.",
                     f"After the first test, X = {interim}. The second test passes because {interim} ≥ {threshold}, so X becomes {final}.",final)
    if mode==1:
        small,equal,large = r.sample(range(1,100),3)
        result = small if x<threshold else equal if x==threshold else large
        return _item(f"X ← {x}\nIF X < {threshold} THEN\n  OUTPUT {small}\nELSE\n"
                     f"  IF X = {threshold} THEN\n    OUTPUT {equal}\n  ELSE\n    OUTPUT {large}\n  ENDIF\nENDIF\n"
                     "What value is output?", "value","Test equality only when the outer condition is false.",
                     f"{x} is {'less than' if x<threshold else 'equal to' if x==threshold else 'greater than'} {threshold}. "
                     f"Only the matching OUTPUT runs, giving {result}.",result)
    if mode==2:
        low,mid,high = r.sample(range(10,70),3)
        result = low if x<threshold else mid if x<=threshold+1 else high
        return _item(f"X ← {x}\nCASE OF X\n  0 TO {threshold-1} : OUTPUT {low}\n"
                     f"  {threshold} TO {threshold+1} : OUTPUT {mid}\n  OTHERWISE : OUTPUT {high}\nENDCASE\n"
                     "What value is output? Both ends of each range are included.",
                     "value","Each range includes both endpoints. OTHERWISE runs only when no range matches.",
                     f"{x} "+("is in the first range" if x<threshold else "is in the second range" if x<=threshold+1 else "is outside both ranges")
                     +f", so the output is {result}.", result)
    y = r.randint(1,20)
    yes,no = r.sample(range(10,100),2)
    result = yes if (x>=threshold and y%2==0) else no
    return _item(f"X ← {x}\nY ← {y}\nIF (X >= {threshold}) AND (MOD(Y, 2) = 0) THEN\n"
                 f"  OUTPUT {yes}\nELSE\n  OUTPUT {no}\nENDIF\nWhat value is output?",
                 "value","Both conditions must hold. Check the remainder when Y is divided by 2.",
                 f"X ≥ {threshold} is {_truth(x>=threshold)}. The even-number test for Y is {_truth(y%2==0)}. The output is {result}.",result)


def _truth(condition):
    return "TRUE" if condition else "FALSE"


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
                     "times","List the values using the stated step. Include the limit if reached exactly and stop before passing it.",
                     f"I takes the values {_csv(values)}, so there are {len(values)} outputs.",len(values))
    if mode==2:
        start = r.randint(2,10)
        stop = start*(2**r.randint(1,5)) + r.choice((0,1))
        n = start
        values = []
        while n<stop:
            n *= 2
            values.append(n)
        return _item(f"N ← {start}\nWHILE N < {stop}\n  N ← N * 2\nENDWHILE\nHow many times is N doubled?",
                     "times","Check the strict inequality before doubling. Stop when the value reaches or exceeds the limit.",
                     f"After successive iterations N takes the values {_csv(values)}. There are {len(values)} doublings.",len(values))
    start = r.randint(12,35)
    stop,step = r.randint(5,start+4),r.randint(2,6)
    times = max(1,(start-stop+step-1)//step)
    return _item(f"N ← {start}\nREPEAT\n  N ← N - {step}\nUNTIL N <= {stop}\nHow many subtractions take place?",
                 "times","Subtract before the test. The first subtraction always runs.",
                 f"Successive values of N are {_csv(start-step*i for i in range(1,times+1))}. There are {times} subtractions.",times)


def _totals(r):
    mode = r.randrange(4)
    items = [r.randint(1,20) for _ in range(7)]
    if mode==0:
        limit = r.randint(6,16)
        items[3] = limit
        picked = [x for x in items if x>=limit]
        return _item(f"A[1:7] holds {_csv(items)}.\nC ← 0\nFOR I ← 1 TO 7\n"
                     f"  IF A[I] >= {limit} THEN\n    C ← C + 1\n  ENDIF\nNEXT I\nWhat is C?",
                     "count","Include values equal to the limit. Add 1 for each match.",
                     f"The matching entries are {_csv(picked)}. Counting each position once gives C = {len(picked)}.",len(picked))
    if mode==1:
        position = r.randint(2,5)
        items[position] = -1
        total = sum(items[:position])
        return _item(f"Inputs in order: {_csv(items)}.\nS ← 0\nINPUT X\nWHILE X <> -1\n"
                     "  S ← S + X\n  INPUT X\nENDWHILE\nWhat is the final S?", "sum",
                     "Stop at the sentinel. Exclude it and everything after it.",
                     f"Add only {_csv(items[:position])} to obtain S = {total}.",total)
    if mode==2:
        picked = items[::2]
        init = r.randint(1,10)
        total = init+sum(picked)
        return _item(f"A[1:7] holds {_csv(items)}.\nS ← {init}\nFOR I ← 1 TO 7 STEP 2\n"
                     "  S ← S + A[I]\nNEXT I\nWhat is the final S?", "sum",
                     "The first index is 1. Remember the non-zero starting value.",
                     f"Indices 1, 3, 5 and 7 hold {_csv(picked)}. Adding these to {init} gives {total}.",total)
    items = [x-21 for x in items]
    best = max(items)
    return _item(f"A[1:7] holds {_csv(items)}.\nBest ← A[1]\nFOR I ← 2 TO 7\n"
                 "  IF A[I] > Best THEN\n    Best ← A[I]\n  ENDIF\nNEXT I\nWhat is Best?",
                 "value","Start with the first element. Replace it only with a larger value, even if all values are negative.",
                 f"Of the seven values, the largest is {best}. It first occurs at index {items.index(best)+1}.",best)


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
                     "The starting character is included. The last position is the start plus the length minus one.",
                     f"The substring is {text[start-1:position]}. Position {start} + {length} − 1 = {position} holds {answer}.",
                     answer,"letter")
    if mode==1:
        position = len(text)-length+1
        answer = text[-length]
        return _item(f'S ← "{text}"\nT ← LEFT(S, {start}) & RIGHT(S, {length})\n'
                     f"LEFT and RIGHT take that many characters from the indicated end. & joins the strings. "
                     f"What letter is at position {start+1} of T (counting from 1)?", "A–Z",
                     "Join the left and right substrings. The target character starts the second substring.",
                     f"T = {text[:start]+text[-length:]}. The second part starts at original position {position}, giving {answer}.",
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
                     "matches","Compare each character. Lowercase z and uppercase Z have different codes.",
                     f"Counting from 1, uppercase Z appears at positions {_csv(found)}, giving {len(found)} matches.",len(found))
    fragment = text[:start]
    matches = r.randint(2,6)
    value = (fragment+"-")*matches+text[-length:]
    size = len(value)-matches*start+matches
    return _item(f'S ← "{value}"\nReplace every occurrence of "{fragment}" by a single "*". '
                 "What is LENGTH(S) after the replacements? Each hyphen counts as one character.", "length",
                 "Each replacement changes the length by the new length minus the old length. Keep the separators.",
                 f"Start with {len(value)} characters. Each of {matches} replacements removes {start-1}, leaving {size}.",size)


def _interfaces(r):
    mode = r.randrange(4)
    if mode==0:
        name,result = r.choice((("IsValid","BOOLEAN"),("Cost","REAL"),("Label","STRING"),("Count","INTEGER")))
        declarations = ["INTEGER","BOOLEAN","STRING","REAL"]
        head = f"FUNCTION {name}(X : INTEGER) RETURNS "
        return _choose(r,f"{name} takes one INTEGER. Which return type matches this required header?\n{head}?"
                       f"\nReturn a {dict(BOOLEAN='truth value',REAL='number that can have a fractional part',STRING='string of text',INTEGER='count stored as a whole number')[result]}.",
                       result,[d for d in declarations if d!=result],
                       "Consider the type of the result returned to the caller, independently of the parameter types.",
                       f"{name} should return a value of type {result}.")
    if mode==1:
        a,b = r.randint(20,60),r.randint(1,19)
        output = a-b
        return _item(f"FUNCTION Diff(A : INTEGER, B : INTEGER) RETURNS INTEGER\n  RETURN A - B\nENDFUNCTION\n"
                     f"X ← {b}\nY ← {a}\nOUTPUT Diff(Y, X)\nWhat is output?", "integer",
                     "Match arguments to parameters in order. Check the order of the variables in the call.",
                     f"Y supplies A and X supplies B. The difference is {a} − {b} = {output}.",output)
    if mode==2:
        num = r.randint(3,20)
        proc = f"PrintRow({num})"
        return _choose(r,f"PROCEDURE PrintRow(N : INTEGER)\nWhich statement invokes this procedure with {num}?",
                       "CALL "+proc,["OUTPUT "+proc, "N ← "+proc, "RETURN "+proc],
                       "Use CALL for a procedure. No return value is defined here.",
                       "PrintRow performs an action and returns no value to assign to a variable.")
    n = r.randint(2,30)
    expr = f"N + {n}"
    return _choose(r, "FUNCTION Increase(N : INTEGER) RETURNS INTEGER\n  ?\nENDFUNCTION\n"
                   f"Which line returns N increased by {n} to the caller?",
                   "RETURN "+expr,["OUTPUT "+expr, "N ← "+expr, "RETURN N"],
                   "Use RETURN to pass the function result to the caller.",
                   f"The expression after the increase is {expr}. Return this value to the caller.")


def _scope(r):
    mode = r.randrange(4)
    initial,delta = r.randint(10,60),r.randint(2,9)
    if mode in (0,1):
        passing = "BYREF" if mode==1 else "BYVAL"
        answer = initial+2*delta if mode==1 else initial
        method = (f"Passing by reference changes A to {initial+delta} and then to {answer}" if mode==1 else
                  f"Passing by value changes only the local copy X to {initial+delta} in each call")
        return _item(f"PROCEDURE Add({passing} X : INTEGER)\n  X ← X + {delta}\nENDPROCEDURE\n"
                     f"A ← {initial}\nCALL Add(A)\nCALL Add(A)\nWhat is the final value of A?",
                     "value","Decide whether X is a copy or shares the caller's storage location.",
                     f"{method}. The final value is A = {answer}.",answer)
    if mode==2:
        n = r.randint(2,9)
        result = initial+n*delta
        return _item(f"G is global, initially {initial}. T is local to each call.\n"
                     f"PROCEDURE Update()\n  DECLARE T : INTEGER\n  T ← {delta}\n  G ← G + T\nENDPROCEDURE\n"
                     f"What is G after {n} calls to Update()?", "value",
                     "G keeps its updated value between calls. T is reset on every call.",
                     f"Each call increases G by {delta}. After {n} calls, G = {initial} + {n} × {delta} = {result}.",result)
    n = r.randint(2,9)
    result = initial+delta
    return _item(f"X is local to each call.\nPROCEDURE Show()\n  DECLARE X : INTEGER\n  X ← {initial}\n"
                 f"  X ← X + {delta}\n  OUTPUT X\nENDPROCEDURE\nWhat is the last output after {n} calls to Show()?",
                 "value","Find the initialisation statement executed on each call.",
                 f"Each call resets the local variable to {initial} and adds {delta}. The output is always {result}.",result)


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
                     "digit","Add the four products. If the sum is already a multiple of 10, the check digit is 0.",
                     f"The products {_csv(terms)} sum to {sum(terms)}. Adding {answer} gives {sum(terms)+answer}, a multiple of 10.",answer)
    if mode==1:
        bits = f"{r.randint(1,255):08b}"
        pos = r.randint(1,8)
        value = int(bits[pos-1])
        partial = bits[:pos-1]+"?"+bits[pos:]
        odd = bits.count("1")%2
        name = "odd" if odd else "even"
        return _item(f"An 8-bit input {partial} must have {name} parity across all eight bits. "
                     "Give the missing bit, either 0 or 1.", "bit",
                     "Count the existing 1s. Decide whether another 1 is needed.",
                     f"There are {partial.count('1')} ones. For {'odd' if odd else 'even'} parity, "
                     f"the missing bit is {value}, giving the full input {bits}.",value,"binary")
    if mode==2:
        maximum = r.choice((28,29,30,31))
        values = [0,1,maximum,maximum+1,*r.choices((0,2,28,29,30,31,32),k=4)]
        r.shuffle(values)
        valid = [n for n in values if 1<=n<=maximum]
        return _item(f"Day numbers are checked for a specific month with {maximum} days. Inputs: {_csv(values)}.\n"
                     f"How many inputs pass (Day >= 1) AND (Day <= {maximum})? Count duplicate entries separately.",
                     "entries","Check both limits. Valid days run from 1 to the last day of the month.",
                     f"The valid inputs are {_csv(valid)}, a total of {len(valid)}.",len(valid))
    low = r.randint(2,10)
    high = low+r.randint(9,20)
    values = [low,high,low-1,high+1,*r.sample(range(low+1,high),3)]
    r.shuffle(values)
    accepted = [n for n in values if low<n<high]
    first = next(n for n in values if n in (low,high))
    return _item(f"A faulty test accepts (N > {low}) AND (N < {high}). The specification includes both limits.\n"
                 f"Inputs: {_csv(values)}. What is the first value wrongly rejected, reading left to right?",
                 "value","Compare strict and inclusive tests. Values outside the range should be rejected.",
                 f"The program accepts {_csv(accepted)}. It incorrectly excludes {low} and {high}. The first of these in the input is "
                 f"{first}.",first)


def _time(r):
    mode = r.randrange(4)
    if mode==0:
        hour,minute = r.randint(18,23),r.randint(1,59)
        elapsed = r.randint(370,780)
        next_hour, next_min = divmod(minute+elapsed,60)
        result = (hour+next_hour)%24
        return _item(f"A 24-hour clock reads {hour:02d}:{minute:02d}. It advances {elapsed} minutes with no clock changes. "
                     "Give only the hour field (0 to 23) after the advance.", "hour",
                     "Carry complete hours from the minutes. Wrap the hour to zero at midnight.",
                     f"{minute+elapsed} minutes gives a carry of {next_hour} hours with {next_min} minutes left. "
                     f"The hour is MOD({hour} + {next_hour}, 24) = {result}.",result)
    if mode==1:
        start = r.randint(2,12)
        seconds = r.randint(0,59)
        elapsed = r.randint(1,60*start)
        left = start*60+seconds-elapsed
        return _item(f"A countdown starts at {start:02d}:{seconds:02d} (minutes:seconds). After {elapsed} seconds, "
                     "give only the seconds field of the remaining time (0 to 59).", "seconds",
                     "Convert to seconds, subtract the elapsed time and find the remainder after dividing by 60.",
                     f"{60*start+seconds} − {elapsed} = {left} seconds remain. The seconds field is MOD({left}, 60) = {left%60}.",left%60)
    if mode==2:
        day = r.randint(1,7)
        weeks = r.randint(2,4)
        result = day+7*(weeks-1)
        return _item(f"The first Sunday of a month is on day {day}. What day number is Sunday number {weeks} "
                     "of that month? Count the first Sunday as number 1.", "day",
                     "Sundays are seven days apart. The first Sunday is given.",
                     f"Move forward {weeks-1} weeks. The day of the month is {day} + {weeks-1} × 7 = {result}.",result)
    last = r.randint(28,31)
    day = r.randint(18,last)
    advance = r.randint(last-day+1,last-day+20)
    result = day+advance-last
    return _item(f"Today is day {day} of a {last}-day month. A program advances the date by {advance} whole days. "
                 "What day number in the next month does it reach?", "day",
                 "Count the days to the end of this month. The next day is day 1 of the following month.",
                 f"It takes {last-day} days to reach the month's end. The remaining {advance} − {last-day} = {result} days take us to day {result} of next month.",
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
