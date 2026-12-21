"""Independent solvers for the visible pseudocode and the stated input data."""

from collections import defaultdict
from datetime import date, datetime, timedelta
from math import ceil, log2
import random
import re
from unittest import TestCase

from daily_items import check
from daily_logic import BUILDERS
from learning_links import CHAPTERS, LINKS


def _numbers(line):
    return list(map(int,re.findall(r"-?\d+",line)))


def _options(p):
    return {name:int(n) for n,name in re.findall(r"^([1-4])\. (.+)$",p,re.M)}


def _constructs(p):
    if "construct" in p:
        op = ("FOR" if p.startswith("Process") else "WHILE" if p.startswith("Test")
              else "REPEAT" if p.startswith("Run") else "IF")
        return "choice",_options(p)[op]
    if "WHILE" in p:
        n, = _numbers(p)
        sequence = [True]*n+[False]
        return "pre",sequence.index(False)+1
    if "REPEAT" in p:
        n, = _numbers(p)
        return "post",p.count("CALL Tick()")*n
    low,high = _numbers(p)
    return "hoist",sum(1 for _ in range(low,high+1))-1


def _expressions(p):
    if "DIV" in p:
        n,d = _numbers(p)
        return "quotient",n//d+n%d
    if "3 bits" in p:
        a,b,divisor,rem,threshold = _numbers(p.splitlines()[0])
        bits = a<=b,a%divisor==rem,b>threshold
        p,q,r = map(int,bits)
        return "logic",f"{p & (1 ^ q)}{q | r}{1 ^ (p | r)}"
    if "MOD" in p:
        a,b,k,d = _numbers(p)
        value = (a+b)*k
        return "remainder",value-(value//d)*d
    a,b,c = _numbers(p)
    return "order",a+sum([b]*c)


def _branches(p):
    if "CASE OF" in p:
        n,lo1,hi1,out1,lo2,hi2,out2,other = _numbers(p)
        outputs = {v:out1 for v in range(lo1,hi1+1)}
        outputs.update({v:out2 for v in range(lo2,hi2+1)})
        return "switch",outputs.get(n,other)
    if "AND" in p:
        x,y,cut,div,rem,yes,no = _numbers(p)
        return "joint",no if x<cut or y%div!=rem else yes
    if "ELSE" in p:
        n,cut,low,match,equal,high = _numbers(p)
        return "nested",low if n<cut else high if n!=match else equal
    n,cut,plus,cut2,factor = _numbers(p)
    if n<cut:
        n += plus
    if n>=cut2:
        n *= factor
    return "separate",n


def _loops(p):
    if "FOR" in p:
        a,b,d = _numbers(p)
        return ("up" if d>0 else "down"),abs(a-b)//abs(d)+1
    if "WHILE" in p:
        n,target,base = _numbers(p)
        assert base==2
        return "double",ceil(log2(target/n))
    n,d,target = _numbers(p)
    repeats = 1
    n -= d
    while n>target:
        repeats += 1
        n -= d
    return "post",repeats


def _totals(p):
    lines = p.splitlines()
    if "WHILE" in p:
        start, = _numbers(lines[1])
        stop, = _numbers(lines[3])
        for value in _numbers(lines[0]):
            if value==stop:
                break
            start += value
        return "sentinel",start
    a = [None]+_numbers(lines[0].split("holds ")[1])
    if "Best" in p:
        best = a[1]
        for v in a[2:]:
            if v>best:
                best=v
        return "best",best
    start, = _numbers(lines[1])
    if "STEP" in p:
        lo,hi,k = _numbers(lines[2])
        for i in range(lo,hi+1,k):
            start += a[i]
        return "step",start
    cut, = _numbers(lines[3])
    return "count",start+len(a)-1-sum(v<cut for v in a[1:])


def _strings(p):
    text = p.split('"')[1]
    if "MID" in p:
        index,length = _numbers(p)[:2]
        return "middle",text[index-1:index+length-1][-1]
    if "LEFT" in p:
        n,m,pos,_ = _numbers(p)
        return "join",(text[:n]+text[-m:])[pos-1]
    if "uppercase" in p:
        return "case",text.count("Z")
    _,before,after = re.findall(r'"([^"]+)"',p)
    return "replace",len(text.replace(before,after))


def _interfaces(p):
    if "FUNCTION Diff" in p:
        x,y = _numbers(p)
        return "args",y-x
    options = _options(p)
    if "RETURNS ?" in p:
        clues = {"truth":"BOOLEAN","fractional":"REAL","text":"STRING","count stored":"INTEGER"}
        ans, = [name for clue,name in clues.items() if clue in p]
        return "type",options[ans]
    if "PROCEDURE PrintRow" in p:
        value = re.search(r"with (\d+)\?",p)[1]
        return "procedure",options[f"CALL PrintRow({value})"]
    required = re.search(r"increased by (\d+)",p)[1]
    return "return",options["RETURN N + "+required]


def _scope(p):
    if "CALL Add" in p:
        step,original = _numbers(p)
        for _ in range(p.count("CALL Add")):
            x = original+step
            if "BYREF" in p:
                original = x
        return ("ref" if "BYREF" in p else "val"),original
    original,delta,n = _numbers(p)
    if "G is global" in p:
        return "global",sum([delta]*n,original)
    value = None
    for _ in range(n):
        value = original
        value += delta
    return "local",value


def _validation(p):
    if p.startswith("Digits"):
        code = re.search(r"Digits (\d{4})",p)[1]
        weights = _numbers(p.split("weights ")[1])[:4]
        partial = sum(int(d)*w for d,w in zip(code,weights))
        result, = [n for n in range(10) if (partial+n)%10==0]
        return "weight",result
    if "parity" in p:
        bits = re.search(r"\binput ([01?]{8}) ",p)[1]
        answer, = [bit for bit in "01" if int(bits.replace("?",bit),2).bit_count()%2 == ("odd" in p)]
        return "bit",answer
    if "month" in p:
        last,*data = _numbers(p.splitlines()[0])
        return "calendar",sum(n in range(1,last+1) for n in data)
    lo,hi = _numbers(p.splitlines()[0])
    for n in _numbers(p.splitlines()[1]):
        if (lo<n<hi) != (lo<=n<=hi):
            return "boundary",n
    raise AssertionError("missing rejected value")


def _time(p):
    if "24-hour" in p:
        _,h,m,offset = _numbers(p)[:4]
        return "hour",(datetime(2000,1,1,h,m)+timedelta(minutes=offset)).hour
    if "countdown" in p:
        m,s,elapsed = _numbers(p)[:3]
        return "seconds",(datetime(2000,1,1,0,m,s)-timedelta(seconds=elapsed)).second
    if "Sunday" in p:
        first,target = _numbers(p)[:2]
        return "week",list(range(first,29,7))[target-1]
    day,limit,n = _numbers(p)
    y,m = {28:(2023,2),29:(2024,2),30:(2024,4),31:(2024,1)}[limit]
    return "month",(date(y,m,day)+timedelta(days=n)).day


_SOLVERS = {
    "Constructs and loops":_constructs,
    "表达式求值":_expressions,
    "条件分支":_branches,
    "循环控制":_loops,
    "累计与统计":_totals,
    "字符串处理":_strings,
    "子程序接口":_interfaces,
    "参数传递与作用域":_scope,
    "输入检查与校验":_validation,
    "日期与时间运算":_time,
}


class DailyLogicTest(TestCase):
    def test_solve_from_visible_data(self):
        self.assertEqual(_SOLVERS.keys(),BUILDERS.keys())
        for topic,builder in BUILDERS.items():
            examples = defaultdict(set)
            for seed in range(320):
                item = builder(random.Random(seed))
                case,expected = _SOLVERS[topic](item.prompt)
                self.assertEqual(item.answer,str(expected),item.prompt)
                self.assertTrue(check(item,str(expected)))
                self.assertIn(item.answer,item.explanation)
                self.assertRegex(item.hint, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.hint, r"[\u4e00-\u9fff]")
                self.assertRegex(item.explanation, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.explanation, r"[\u4e00-\u9fff]")
                self.assertRegex(item.prompt,"[a-zA-Z]")
                self.assertTrue(item.unit.strip())
                self.assertLessEqual(len(item.prompt),230)
                self.assertLessEqual(len(item.answer),12)
                examples[case].add(item.answer)
            self.assertEqual(len(examples),4,topic)
            for case,answers in examples.items():
                self.assertGreaterEqual(len(answers),2 if case=="bit" else 3,(topic,case))

    def test_labels_and_replay(self):
        state = random.getstate()
        self.assertEqual({CHAPTERS[t] for t in BUILDERS},{9,11})
        for topic,builder in BUILDERS.items():
            self.assertTrue(LINKS[topic])
            for seed in range(30):
                item = builder(random.Random(seed))
                self.assertEqual(builder(random.Random(seed)),item)
                rng = random.Random(seed+1)
                self.assertTrue(any(x.prompt!=item.prompt and x.answer!=item.answer
                                    for x in (builder(rng) for _ in range(64))),topic)
        self.assertEqual(state,random.getstate())

    def test_tappable_choices_and_out_of_bounds(self):
        cases = set()
        for topic in ("Constructs and loops","子程序接口"):
            for seed in range(80):
                item = BUILDERS[topic](random.Random(seed))
                if item.unit!="option":
                    self.assertFalse(item.options)
                    continue
                case,answer = _SOLVERS[topic](item.prompt)
                cases.add(case)
                self.assertEqual(len(set(item.options)),4)
                self.assertTrue(item.stem)
                self.assertEqual(item.prompt,item.stem+"\n"+"\n".join(
                    f"{i}. {label}" for i,label in enumerate(item.options,1)))
                for n in range(1,5):
                    self.assertEqual(check(item,str(n)),n==answer)
                for bad in ("0","-1","5","1.5"):
                    with self.assertRaises(ValueError):
                        check(item,bad)
        self.assertEqual(cases,{"choice","type","procedure","return"})
