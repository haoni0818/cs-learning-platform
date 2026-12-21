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
                f"{explanation} Choose option {number} ({right}).", str(number),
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
                     "Include both bounds. Count rows and columns separately, then multiply.",
                     f"Rows = {end} − {a} + 1 = {rows}. Columns = {last} − {b} + 1 = {cols}. "
                     f"There are {rows} × {cols} = {rows*cols} elements.", rows*cols)
    if mode == 1:
        start = r.randint(0, 6)
        values = r.sample(range(15, 90), 6)
        first = r.randint(0, 3)
        values[r.randint(first+1, 5)] = values[first]
        return _item(f"A[{start}:{start+5}] contains {_join(values)} in index order.\n"
                     f"A linear search starts at index {start} and stops at the first match. "
                     f"Which index is returned for {values[first]}?", "index",
                     "Start at the stated lower bound and stop at the first match. Watch out for duplicates.",
                     f"Comparison {first+1} finds the first match at index {start} + {first} = {start+first}. "
                     "Later occurrences are never checked.", start+first)
    if mode == 2:
        values = r.sample(range(10, 99), 5)
        limit = r.randint(2, 4)
        return _item(f"B[1:5] starts as {_join(values)}.\nFOR I ← 5 TO {limit} STEP -1\n"
                     "  B[I] ← B[I - 1]\nNEXT I\n" + f"What is B[{limit+1}] now?", "value",
                     "Trace from higher to lower indices. Each step copies the value on the left over the current element.",
                     f"When I = {limit+1}, B[{limit}] still holds its original value {values[limit-1]}. "
                     f"This is copied to B[{limit+1}], which later iterations leave unchanged.", values[limit-1])
    count = r.randint(6, 99)
    return _choose(r, f"Customer is a record type. Store exactly {count} Customer records in one array, "
                   "indexed from zero. Which type fits?",
                   f"ARRAY[0:{count-1}] OF Customer",
                   [f"ARRAY[1:{count}] OF Customer", f"ARRAY[0:{count}] OF Customer",
                    f"ARRAY[0:{count-1}] OF INTEGER"],
                   "Check the lower bound, number of elements and element type.",
                   f"With {count} indices starting at 0, the last is {count-1}. Each element must hold a complete Customer record.")


def _records(r: Random):
    mode = r.randrange(4)
    field, other = r.sample(("Age", "Score", "Count", "Level", "Points"), 2)
    if mode == 0:
        i = r.randint(2, 45)
        return _choose(r, f"Team[1:50] is an array of records with fields {field} and {other}. "
                       f"Which expression reads {field} at index {i}?",
                       f"Team[{i}].{field}",
                       [f"Team.{field}[{i}]", f"Team[{i}].{other}", f"{field}.Team[{i}]"],
                       "Select one record from the array, then select a field from it.",
                       f"Team[{i}] selects the record. Write the field name {field} after the dot.")
    if mode == 1:
        a, b, delta = r.sample(range(4, 36), 3)
        return _item(f"P and Q are records. Assignment copies all field values.\n"
                     f"P.{field} ← {a}\nP.{other} ← {b}\nQ ← P\nP.{field} ← P.{field} + {delta}\n"
                     f"Q.{other} ← P.{field}\nWhat is Q.{field}?", "value",
                     "Trace P and Q separately. After copying, only the field on the left of each assignment changes.",
                     f"The copy sets Q.{field} to {a}. P.{field} then changes to {a+delta}. "
                     f"That value goes into Q.{other}. Q.{field} remains {a}.", a)
    if mode == 2:
        code = f"0{r.randrange(1000,10000)}"
        return _choose(r, f"A record has a five-digit Code, e.g. {code}. "
                       "The stored value itself must preserve all leading zeros. Which type fits?",
                       "STRING", ["INTEGER", "CHAR", "REAL"],
                       "Which type preserves a sequence of characters exactly, including any leading zeros?",
                       "A numeric type would lose leading zeros. CHAR holds a single character. This code requires a string.")
    count = r.randint(4, 80)
    return _choose(r, f"Store a name, age and paid flag for each of {count} customers. "
                   "Keep each customer as one value with named, typed fields. Which structure fits?",
                   "An array of records",
                   ["An array of strings", "Three parallel arrays", "A 2D integer array"],
                   "The three customer attributes have different types and must be passed together.",
                   "A record groups STRING, INTEGER and BOOLEAN fields. An array of records lets you select a customer by index.")


def _files(r: Random):
    mode = r.randrange(4)
    if mode == 0:
        values = r.sample(range(10, 99), 6)
        skip = r.randint(1, 5)
        return _item(f"An open text file contains one number per line in this order: {_join(values)}.\n"
                     f"Starting at the beginning, {skip} READFILE operations succeed. "
                     "Which number does the next READFILE read?", "value",
                     "Each READFILE consumes a line. Find the value on the next line.",
                     f"After {skip} lines, the next read takes line {skip+1}, which contains {values[skip]}.", values[skip])
    if mode == 1:
        existing, extra = r.randint(4, 50), r.randint(1, 9)
        return _choose(r, f"A log has {existing} lines. Keep them and add {extra} lines at the end "
                       "without reading or rewriting the old data. Which OPENFILE mode?",
                       "APPEND", ["WRITE", "READ"],
                       "Choose the mode that keeps the contents and starts writing at the end.",
                       f"READ only reads. WRITE replaces the existing file. APPEND keeps all {existing} lines and adds new lines at the end.")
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
                     "Check for another line before reading it, then inspect its first character. Include the last line.",
                     f"Read to the end of the file. The codes starting with {tag} are {_join(c for c in codes if c[0]==tag)}. "
                     f"The number of lines copied is {n}.", n)
    rows, extra = r.sample(range(3, 30), 2)
    total = (rows+extra)*2
    return _item(f"A file has {rows} records, each stored on two lines. "
                 f"Open it FOR APPEND, add {extra} more records in the same format and close it. "
                 "When reopened FOR READ, how many single-line reads succeed before EOF?", "reads",
                 "Find the new record count first. Each record takes two lines, read one at a time.",
                 f"Keep the {rows} existing records and append {extra}, giving {rows+extra} records. "
                 f"Two reads per record give {total} reads.", total)


def _structure(r: Random):
    mode = r.randrange(4)
    count = r.randint(3, 30)
    if mode == 0:
        return _choose(r, f"A structure chart for a batch of {count} items has a curved arrow over "
                       "Read and Check. What does that arrow mean?",
                       "Repeat the pair", ["Choose one of the pair", "Pass data to Check", "Exit both modules"],
                       "Distinguish the curved arrow, the diamond and data arrows. Which symbol repeats a group of calls?",
                       "The curved arrow denotes iteration. It covers Read and Check, so those calls repeat together.")
    if mode == 1:
        good = r.randint(1,count-1)
        return _item("A structure chart shows a selection diamond. Each item calls either Accept "
                     f"or Reject, exactly once. For {count} items, Accept runs {good} times. "
                     "How often does Reject run?", "calls",
                     "The diamond denotes selection. Each item follows just one branch.",
                     f"Together the branches run {count} times. Reject runs {count} − {good} = {count-good} times.", count-good)
    if mode == 2:
        names = r.sample(("Load", "Sort", "Draw", "Print", "Save", "Check", "Send"), 5)
        root, parent, child, sib, leaf = names
        return _choose(r, "In this structure chart, each arrow means a direct call.\n"
                       f"{root} → {parent}, {root} → {sib}, {parent} → {child}, {child} → {leaf}\n"
                       f"Who calls {child} directly?", parent, [root, sib, leaf],
                       "Follow the call line up one level to find the immediate caller.",
                       f"{root} calls {child} indirectly through {parent}. The direct call to {child} comes from {parent}.")
    value = r.choice(("Cost", "Rate", "Total", "Count", "Age"))
    caller, callee = r.sample(("Main", "Book", "Calculate", "Update", "Check"), 2)
    return _choose(r, f"{caller} calls {callee}. {value} is supplied by {caller} as a read-only input "
                   f"to {callee}. Which data arrow shows {value}?",
                   f"{caller} → {callee}", [f"{callee} → {caller}", "No data arrow", "Both directions"],
                   "Identify the module that produces the data, then find its recipient.",
                   f"{caller} supplies {value} to {callee}. It is input only and needs no return path.")


def _trace(r: Random):
    mode = r.randrange(4)
    if mode == 0:
        x = r.randint(1, 8)
        y = r.randint(2, 6)
        return _item(f"Trace the assignments in order.\nX ← {x}\nY ← {y}\nX ← X + Y\nY ← X + Y\n"
                     "X ← X - Y\nOUTPUT Y\nWhich value is output?", "value",
                     "Change only the variable on the left. Use its new value on the next line and check which column is output.",
                     f"Initially (X,Y) = ({x},{y}). The successive pairs are ({x+y},{y}), ({x+y},{x+y+y}) and "
                     f"({-y},{x+y+y}). The output is Y = {x+y+y}.", x+y+y)
    if mode == 1:
        x = r.randint(0, 6)
        step, count = r.randint(2, 7), r.randint(2, 6)
        end = x + count*step
        limit = end-r.randrange(step)
        values = _join(range(x+step,end+1,step))
        return _item(f"Trace this loop.\nN ← {x}\nREPEAT\n  N ← N + {step}\n"
                     f"UNTIL N >= {limit}\nHow many times does the assignment inside the loop run?", "times",
                     "REPEAT tests after the body. Record each new N, including the first one that satisfies the condition.",
                     f"N increases by {step} each time, giving {values}. It first reaches or exceeds {limit} on iteration {count}.", count)
    if mode == 2:
        digits = r.sample(range(1, 10), 4)
        n = "".join(map(str,digits))
        total = sum(digits)
        return _item(f"Trace the final value of S.\nN ← {n}\nS ← 0\nWHILE N > 0\n"
                     "  S ← S + MOD(N, 10)\n  N ← DIV(N, 10)\nENDWHILE", "value",
                     "MOD extracts the last digit and DIV removes it. Update S before updating N.",
                     f"Reading right to left gives {_join(reversed(digits))}. "
                     f"Stop when N reaches zero. S = {' + '.join(map(str,reversed(digits)))} = {total}.", total)
    digits = r.sample(range(10, 90), 5)
    idx = r.randrange(1,5)
    p = r.randint(1,4)
    nxt = (idx+p-1) % 5 + 1
    return _item(f"A[1:5] contains {_join(digits)}.\nP ← {idx}\nOUTPUT A[P]\n"
                 f"P ← MOD(P - 1 + {p}, 5) + 1\nRETURN A[P]\n"
                 "What integer does the function return?", "value",
                 "Track the displayed and returned values separately. Subtract 1 from the index, move, take the remainder, then add 1.",
                 f"OUTPUT displays {digits[idx-1]} first. P becomes MOD({idx-1+p}, 5) + 1 = {nxt}. "
                 f"RETURN uses A[{nxt}], giving {digits[nxt-1]}.", digits[nxt-1])


def _linked(r: Random):
    mode = r.randrange(4)
    head, second, third, last, free = r.sample(range(1, 40), 5)
    if mode == 0:
        rows = [f"{i}→{j}" for i,j in zip((head,second,third,last),(second,third,last,-1))]
        r.shuffle(rows)
        return _item(f"Head = {head}. Links (index→next) are {_join(rows)}. Null = -1.\n"
                     "Starting at Head, follow exactly two links. Which node index do you reach?", "index",
                     "Start at Head and follow the link stored in each node.",
                     f"From {head}, the links lead to {second} and then {third}. Follow the links regardless of index order.", third)
    if mode == 1:
        return _item(f"A singly linked list uses node indices {head} → {second} → {third} → {last} → -1. "
                     f"Delete node {second} without moving data. What must Next[{head}] contain now?", "index",
                     "Find the predecessor and successor of the deleted node. Link them directly.",
                     f"Next[{second}] held {third}. Copy this link to Next[{head}], leaving {head} → {third} → {last}.", third)
    if mode == 2:
        return _item(f"A non-empty singly linked list starts at index {head}. "
                     f"Insert a new node at index {free} before the current head. "
                     f"What must Next[{free}] contain?", "index",
                     "Link the new node to the current first node before changing Head.",
                     f"Store the old head index {head} in Next[{free}]. Then set Head to {free} so the existing list remains reachable.", head)
    a,b,c,d = sorted(r.sample(range(100, 200),4))
    return _item(f"An ascending linked list stores (index, data): ({head}, {a}) → ({second}, {b}) → "
                 f"({third}, {d}). Insert ({free}, {c}) in order. What index is stored in Next[{free}]?", "index",
                 "Use the data values to find the insertion point. A link stores the successor's index.",
                 f"{b} < {c} < {d}. The successor holds {d} at index {third}. "
                 f"Set Next[{free}] = {third}, then Next[{second}] = {free}.", third)


def _stack(r: Random):
    mode = r.randrange(4)
    a,b,c,d,e = r.sample(range(10,99),5)
    if mode == 0:
        count = r.randint(2,4)
        vals = [a,b,c,d,e]
        return _item(f"An empty stack receives PUSH operations in order: {_join(vals)}.\n"
                     f"After {count} POP operations, what value does the next POP return?", "value",
                     "A stack uses last in, first out. Cross off the popped values from the right to find the new top.",
                     f"The first {count} pops remove {_join(reversed(vals[-count:]))} in order. "
                     f"The next pop returns {vals[-count-1]}.", vals[-count-1])
    if mode == 1:
        size, used = r.randint(12, 30), r.randint(3, 10)
        return _item(f"S[0:{size-1}] is a stack. Top stores the index of the last occupied slot, "
                     f"initially {used-1}. How many more PUSH operations can succeed without a POP?", "pushes",
                     "Top points to an occupied position. Count from the first free index to the upper bound.",
                     f"There are {size} positions. Indices 0 to {used-1} occupy {used} of them, "
                     f"leaving room for {size} − {used} = {size-used} more pushes.", size-used)
    if mode == 2:
        return _item(f"A stack holds {_join((a,b,c,d))} from bottom to top.\n"
                     f"POP twice, PUSH {e}, then POP once. Which value is on top now?", "value",
                     "Trace the stack after each operation. Read the top after the final operation.",
                     f"Pop {d} and {c}. Push {e} and immediately pop it. Only {a} and {b} remain, with {b} on top.", b)
    base = r.randint(0, 4)
    size = r.randint(6, 24)
    return _item(f"A stack occupies A[{base}:{base+size-1}]. Top is the next free index and equals "
                 "the lower bound when empty. What is Top after filling every slot?", "index",
                 "Top points to the next free position. It moves once more after the last successful push.",
                 f"The last used index is {base+size-1}. Top = {base+size-1} + 1 = {base+size}. "
                 "This pointer is now outside the array.", base+size)


def _circular(r: Random):
    mode = r.randrange(4)
    size = r.randint(6, 14)
    start = r.randint(2, size-1)
    if mode == 0:
        steps = r.randint(size-start,size-1)
        end = (start+steps) % size
        return _item(f"Q[0:{size-1}] is a circular queue. Rear = {start} points to the next free slot. "
                     f"After {steps} successful enqueues, what is Rear?", "index",
                     "Each successful enqueue moves Rear forward once. Wrap to 0 after the upper bound.",
                     f"There are {size} positions. Rear = MOD({start} + {steps}, {size}) = {end}.", end)
    if mode == 1:
        base = r.randint(1,4)
        steps = r.randint(size-start,size-1)
        end = base + (start+steps)%size
        return _item(f"Q[{base}:{base+size-1}] is a full circular queue. Front = {base+start} points to "
                     f"the next item to remove. After {steps} dequeues, what is Front?", "index",
                     "Subtract the lower bound to obtain a zero-based offset. Move, take the remainder and add the lower bound back.",
                     f"The initial offset is {base+start} − {base} = {start}. "
                     f"Front = {base} + MOD({start} + {steps}, {size}) = {end}.", end)
    if mode == 2:
        rear = r.randrange(start)
        count = size-start+rear
        return _item(f"Q[0:{size-1}] is a non-empty circular queue. Front = {start} points to the first item. "
                     f"Rear = {rear} points to the next free slot. How many items are stored?", "items",
                     "Count from Front to the end, then from 0 up to but excluding Rear.",
                     f"Indices {start} to {size-1} contain {size-start} items. After wrapping, there are {rear} more. "
                     f"Total items = {size-start} + {rear} = {count}.", count)
    vals = r.sample(range(11,98),5)
    front = r.randint(2,4)
    steps = r.randint(5-front,4)
    index = (front+steps)%5
    return _item(f"A full circular queue Q[0:4] holds {_join(vals)} in index order. "
                 f"Front = {front} points to the first item. After {steps} dequeues, "
                 "which value will the next dequeue return?", "value",
                 "Follow Front in first-in, first-out order. Wrap to 0 after index 4, then read the value at Front.",
                 f"After {steps} dequeues, Front = MOD({front} + {steps}, 5) = {index}. "
                 f"The next dequeue returns Q[{index}], which holds {vals[index]}.", vals[index])


BUILDERS = {
    "Arrays": _arrays, "Records": _records, "Files": _files,
    "模块结构图": _structure, "跟踪表": _trace, "Linked list": _linked,
    "Stack": _stack, "Circular queue": _circular,
}
