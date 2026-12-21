"""Solve each programming prompt from its public text, without its stored answer."""
from collections import Counter, defaultdict, deque
from random import Random
import re
import unittest

from daily_items import check, make
from daily_programming import BUILDERS
from learning_links import CHAPTERS


def numbers(text):
    return [int(x) for x in re.findall(r"-?\d+", text)]


def option(prompt, value):
    choices = re.findall(r"^\d+\. (.*)$", prompt, re.MULTILINE)
    if len(choices) < 3 or len(set(choices)) != len(choices):
        raise AssertionError(prompt)
    return choices.index(value)+1


def arrays(p):
    n = numbers(p)
    if p.startswith("DECLARE"):
        a, b, c, d = n
        cells = {(i,j) for i in range(a,b+1) for j in range(c,d+1)}
        return "bounds", len(cells)
    if p.startswith("A["):
        low, high, *rest = n
        table = dict(zip(range(low,high+1),rest[:6]))
        return "search", min(i for i,v in table.items() if v == rest[-1])
    if p.startswith("B["):
        data = [None, *n[2:7]]
        for i in range(n[7], n[8]-1, n[9]):
            data[i] = data[i-1]
        return "shift", data[n[-1]]
    return "array type", option(p, f"ARRAY[0:{n[0]-1}] OF Customer")


def records(p):
    if p.startswith("Team"):
        name, i = re.search(r"reads (\w+) at index (\d+)",p).groups()
        return "access", option(p,f"Team[{i}].{name}")
    if p.startswith("P and"):
        lines = p.splitlines()
        fields = {key:int(v) for key,v in re.findall(r"P\.(\w+) ← (\d+)",p)}
        q = fields.copy()
        main, delta = re.search(r"P\.(\w+) \+ (\d+)",lines[4]).groups()
        fields[main] += int(delta)
        dst, src = re.search(r"Q\.(\w+) ← P\.(\w+)",lines[5]).groups()
        q[dst] = fields[src]
        return "copy", q[re.search(r"Q\.(\w+)\?",lines[6])[1]]
    if p.startswith("A record"):
        return "type", option(p,"STRING")
    return "model", option(p,"An array of records")


def files(p):
    if p.startswith("An open"):
        *values, skip = numbers(p)
        lines = iter(values)
        for _ in range(skip):
            next(lines)
        return "read", next(lines)
    if p.startswith("A log"):
        return "mode", option(p,"APPEND")
    if p.startswith("A text"):
        tag = re.search("starting with ([A-Z])",p)[1]
        return "filter", len(re.findall(r"\b"+tag+r"\d+\b",p))
    n, extra = numbers(p)
    return "append", len(["a","b"]*n+["c","d"]*extra)


def charts(p):
    if "curved arrow" in p:
        return "arrow", option(p,"Repeat the pair")
    if "diamond" in p:
        total, accepted = numbers(p)
        return "selection", total-accepted
    if "direct call" in p:
        parents = {b:a for a,b in re.findall(r"(\w+) → (\w+)",p)}
        return "hierarchy", option(p,parents[re.search(r"calls (\w+) directly",p)[1]])
    source, target = re.search(r"supplied by (\w+) as a read-only input to (\w+)",p).groups()
    return "direction", option(p,f"{source} → {target}")


def trace(p):
    if "assignments" in p:
        x,y = numbers(p)
        x += y
        y += x
        x -= y
        return "assignment", y
    if "REPEAT" in p:
        value, step, limit = numbers(p)
        return "loop", len(range(value,limit,step))
    if "WHILE" in p:
        number = numbers(p)[0]
        total = 0
        while number:
            number, digit = divmod(number,10)
            total += digit
        return "digits", total
    n = numbers(p)
    a = deque(n[2:7])
    a.rotate(1-n[7])
    a.rotate(-n[9])
    return "function", a[0]


def linked(p):
    if p.startswith("Head"):
        pointers = dict((int(a),int(b)) for a,b in re.findall(r"(\d+)→(-?\d+)",p))
        return "traverse", pointers[pointers[numbers(p)[0]]]
    if p.startswith("A singly"):
        vals = numbers(p)
        chain = vals[:4]
        chain.remove(vals[-2])
        return "delete", chain[chain.index(vals[-1])+1]
    if p.startswith("A non-empty"):
        old, new, target = numbers(p)
        chain = [new,old]
        return "prepend", chain[chain.index(target)+1]
    data = {int(node):int(key) for node,key in re.findall(r"\((\d+), (\d+)\)",p)}
    order = sorted(data,key=data.get)
    return "insert", order[order.index(numbers(p)[-1])+1]


def stack(p):
    n = numbers(p)
    if p.startswith("An empty"):
        *st, count = n
        for _ in range(count):
            st.pop()
        return "lifo", st.pop()
    if p.startswith("S["):
        low, hi, top = n
        capacity = len(range(low,hi+1))
        stack = [0]*(top+1)
        return "capacity", capacity-len(stack)
    if p.startswith("A stack holds"):
        st = n[:4]
        st.pop()
        st.pop()
        st.append(n[-1])
        st.pop()
        return "mix", st[-1]
    start, last = n
    return "top", start+len(range(start,last+1))


def circular(p):
    if p.startswith("A full"):
        n = numbers(p)
        q = deque(n[2:7])
        q.rotate(-n[7])
        for _ in range(n[8]):
            q.popleft()
        return "queue data", q.popleft()
    low, high, start, arg = numbers(p)
    pos = start
    if "How many items" in p:
        occupied = []
        while pos!=arg:
            occupied.append(pos)
            pos = low if pos==high else pos+1
        return "length", len(occupied)
    for _ in range(arg):
        pos = low if pos==high else pos+1
    return "front" if "Front" in p else "rear", pos


SOLVERS = {"Arrays": arrays, "Records": records, "Files": files,
           "模块结构图": charts, "跟踪表": trace, "Linked list": linked,
           "Stack": stack, "Circular queue": circular}


class ProgrammingItemsTest(unittest.TestCase):
    def test_prompt_oracles(self):
        self.assertEqual(BUILDERS.keys(),SOLVERS.keys())
        for topic,solve in SOLVERS.items():
            self.assertIn(CHAPTERS[topic], (10,12))
            seen = Counter()
            answers = defaultdict(set)
            prompts = set()
            for seed in range(512):
                item = make(topic,str(seed))
                self.assertEqual(item,make(topic,str(seed)))
                variant, value = solve(item.prompt)
                self.assertEqual(str(value),item.answer,item.prompt)
                self.assertTrue(check(item,str(value)))
                self.assertFalse(check(item,str(value%len(item.options)+1 if item.options else value+1)))
                if item.options:
                    with self.assertRaises(ValueError):
                        check(item,str(len(item.options)+1))
                self.assertLessEqual(len(item.prompt),230)
                self.assertRegex(item.prompt,r"[a-zA-Z]")
                self.assertRegex(item.hint, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.hint, r"[\u4e00-\u9fff]")
                self.assertRegex(item.explanation, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.explanation, r"[\u4e00-\u9fff]")
                self.assertIn(str(value),item.explanation)
                self.assertTrue(item.unit.strip())
                seen[variant]+=1
                answers[variant].add(value)
                prompts.add(item.prompt)
            self.assertEqual(len(seen),4,topic)
            self.assertGreater(len(prompts),300,topic)
            self.assertTrue(all(len(values)>=3 for values in answers.values()),topic)

    def test_variation_for_retry(self):
        for name,builder in BUILDERS.items():
            examples = [builder(Random(i)) for i in range(128)]
            for i,item in enumerate(examples[:64]):
                self.assertTrue(any(x.prompt!=item.prompt and x.answer!=item.answer
                                    for x in examples[i+1:i+65]),name)
