"""Independent answer checks using just the visible English prompts."""

from collections import defaultdict
from ipaddress import IPv4Network
from itertools import product
from math import ceil
import random
import re
import sqlite3
from unittest import TestCase

from daily_items import check
from daily_theory import BUILDERS
from learning_links import CHAPTERS, LINKS


def _integers(text):
    return list(map(int,re.findall(r"\d+",text)))


def _bits(text, width):
    return re.findall(r"\b[01]{"+str(width)+r"}\b",text)


def _ip(prompt):
    if "192.0.2." in prompt:
        address = re.search(r"192\.0\.2\.\d+/\d+",prompt)[0]
        addr = IPv4Network(address,strict=False).network_address
        return "network",addr.packed[3]
    base = IPv4Network("192.0.2.0/24")
    prefix = int(re.findall(r"/(\d+)",prompt)[-1])
    if "subnets" in prompt:
        return "split",len(list(base.subnets(new_prefix=prefix)))
    net = IPv4Network((base.network_address,prefix))
    if "mask" in prompt:
        return "mask",net.netmask.packed[3]
    return "hosts",len(list(net.hosts()))


def _op(name,a,b):
    return {"AND":a & b,"OR":a | b,"XOR":a ^ b,
            "NAND":int(not (a & b)), "NOR":int(not (a | b))}[name]


def _lookup(prompt, name):
    return int(re.search(r"\b([1-5]) "+name+r"\b",prompt)[1])


def _one(values):
    only, = values
    return only


def _gate(prompt):
    pairs = _bits(prompt,2)
    if "receives" in prompt:
        op = prompt.split()[2]
        return "forward","".join(str(_op(op,int(a),int(b))) for a,b in pairs)
    if "exactly" in prompt:
        mode = "target set"
        is_high = "HIGH" in prompt
        observed = {p:int((p in pairs) == is_high) for p in ("00","01","10","11")}
    else:
        mode = "reverse"
        observed = dict(zip(pairs,map(int,_one(_bits(prompt,4)))))
    options = re.findall(r"\b[1-5] ([A-Z]+)\b",prompt)
    answer = _one(name for name in options if all(_op(name,int(a),int(b))==value
                                                  for (a,b),value in observed.items()))
    return mode,_lookup(prompt,answer)


def _circuit(prompt):
    form = ("NOT" if "NOT" in prompt else "chain" if "Y = X" in prompt else "branch")
    wires = {name:int(n) for name,n in re.findall(r"([ABC])=(\d)",prompt)}
    pattern = r"([XYZ]) = (\(NOT .\)|\w) (\w+) (\w)\."
    for target, lhs, gate, rhs in re.findall(pattern,prompt):
        bit = 1-wires[lhs[-2]] if lhs.startswith("(") else wires[lhs]
        wires[target] = _op(gate,bit,wires[rhs])
    order = re.findall(r"\b[XYZ]\b",prompt.splitlines()[-1])
    return form,"".join(str(wires[x]) for x in order)


def _column(g1,g2):
    return "".join(str(_op(g2,_op(g1,a,b),c)) for a,b,c in product(range(2),repeat=3))


def _truth(prompt):
    g1,g2 = re.search(r"\(A (\w+) B\) (\w+) C",prompt).groups()
    values = _column(g1,g2)
    if "8-bit column" in prompt:
        return "column",values
    if "how many rows" in prompt:
        return "rows",sum(map(int,values))
    rank,target = re.search(r"number (\d+) of F=(\d)",prompt).groups()
    matches = [bits for bits,val in zip(product("01",repeat=3),values) if val==target]
    return "position","".join(matches[int(rank)-1])


def _reverse(prompt):
    g1,g2 = re.search(r"X = A (\S+) B. F = X (\S+) C",prompt).groups()
    expected = _bits(prompt,8)[-1]
    if "incorrect" in prompt:
        actual = _column(g1,g2)
        row = _one(i for i,value in enumerate(actual) if expected[i]!=value)
        return "error",format(row,"03b")
    options = re.findall(r"\b[1-5] ([A-Z]+)\b",prompt)
    valid = _one(name for name in options if
                 _column(g1.replace("?",name),g2.replace("?",name))==expected)
    return ("input" if g1=="?" else "output"),_lookup(prompt,valid)


def _buses(prompt):
    if "data bus per cycle" in prompt:
        width,size = _integers(prompt)
        return "transfers",ceil(size/(width/8))
    value = _integers(prompt)[0]
    if "minimum address" in prompt:
        return "bits",(value-1).bit_length()
    return "bytes",1 << value


def _performance(prompt):
    nums = _integers(prompt)
    if "cache hits" in prompt:
        total,hits,cached,uncached = nums
        return "cache",total*uncached-hits*(uncached-cached)
    if "jobs" in prompt:
        jobs,ms,n_cores = nums
        # Simulate a work queue, assigning each job to the first available core.
        ends = [0]*n_cores
        for _ in range(jobs):
            ends[ends.index(min(ends))] += ms
        return "jobs",max(ends)
    rate,ns = nums
    return "clock",rate*10**9*ns//10**9


def _address(prompt):
    operand,index = _integers(prompt)[:2]
    memory = {int(a):int(v) for a,v in re.findall(r"M\[(\d+)\]=(\d+)",prompt)}
    mode = re.search(r"LOAD uses (\w+)",prompt)[1]
    return mode,{"direct":memory[operand], "indexed":memory[operand+index],
                 "immediate":operand,"indirect":memory[memory[operand]]}[mode]


def _shift(prompt):
    bits = [int(s,2) for s in _bits(prompt,8)]
    if "bitwise" in prompt:
        name = prompt.split()[2]
        a,b = bits
        out = {"AND":a & b,"OR":a | b,"XOR":a ^ b}[name]
    else:
        count = int(re.search(r"by (\d+) places",prompt)[1])
        name = re.search(r"8-bit (\w+ \w+) shift",prompt)[1]
        value = bits[0]
        if name=="arithmetic right":
            value = int.from_bytes(bytes([value]),byteorder="big",signed=True)
        out = value<<count if name=="logical left" else value>>count
    return name,format(out % 256,"08b")


def _memory(prompt):
    if "pages" in prompt:
        qty,page = _integers(prompt)
        return "pages",len(range(0,qty,page))
    *blocks,need = _integers(prompt.split("KiB:")[1])
    options = [(size,i) for i,size in enumerate(blocks,1) if size>=need]
    if "first block" in prompt:
        return "first",options[0][1]
    return "smallest",min(options)[1]


def _validation(prompt):
    first,*data = prompt.splitlines()
    if "range check" in first:
        low,high = _integers(first)
        return "range",sum(x in range(low,high+1) for x in _integers(data[0]))
    if "Codes" in first:
        width = _one(_integers(first))
        return "length",len(re.findall(r"\b\d{"+str(width)+r"}\b",data[0]))
    pairs = zip(*map(_integers,data))
    return "double",sum(a!=b for a,b in pairs)


def _parity(prompt):
    parity = int("odd" in prompt)
    if "fails" in prompt:
        return "failure",_one(i for i,n in enumerate(_bits(prompt,8),1) if int(n,2).bit_count()%2!=parity)
    values = [int(n,2) for n in _bits(prompt,7)]
    if "column" in prompt:
        result = 127 if parity else 0
        for row in values:
            result ^= row
        return "block",format(result,"07b")
    return "bits","".join(str(n.bit_count()%2 ^ parity) for n in values)


def _licence(prompt):
    if "simultaneous" in prompt:
        cap,_,active = _integers(prompt)
        return "concurrent",cap-active
    if "devices" in prompt:
        size,n,_ = _integers(prompt)
        return "per device",len(range(0,n,size))
    covered,total,_ = _integers(prompt)
    return "named",total-covered


def _query(db, prompt):
    # Run the actual SELECT statement against the exact tiny fixture shown.
    lines = prompt.splitlines()
    sql = lines[-1]
    if not re.fullmatch(r"SELECT [A-Za-z0-9=><*()., ]+",sql):
        raise ValueError(sql)
    tables = {
        "Sale":"INSERT INTO Sale VALUES (?,?)",
        "P":"INSERT INTO P VALUES (?,?)",
        "S":"INSERT INTO S VALUES (?,?)",
    }
    if lines[0].startswith("Stock"):
        values = lines[0].split(": ")[1].split(".")[0].split(", ")
        db.execute("DELETE FROM Stock")
        db.executemany("INSERT INTO Stock VALUES (?)",
                       [(None if v=="NULL" else int(v),) for v in values])
    else:
        for table in (("Sale",) if "Sale" in sql else ("P","S")):
            line = next(s for s in lines if s.startswith(table+"("))
            rows = re.findall(r"\((\d+),(\d+)\)",line)
            db.execute("DELETE FROM "+table)
            db.executemany(tables[table],rows)
    results = db.execute(sql).fetchall()
    if "GROUP BY" not in sql:
        return sql.split(" FROM ")[0],_one(_one(results))
    if "What is n" in prompt:
        shop = int(re.search(r"for shop (\d+)",prompt)[1])
        return "aggregate",dict(results)[shop]
    return ("HAVING" if "HAVING" in sql else "WHERE"),len(results)


_SOLVERS = {
    "IP 地址与子网": _ip,
    "逻辑门的功能": _gate,
    "逻辑电路与表达式": _circuit,
    "真值表推演": _truth,
    "真值表反推与纠错": _reverse,
    "处理器结构与总线": _buses,
    "处理器性能": _performance,
    "指令与寻址方式": _address,
    "移位与按位操作": _shift,
    "进程与内存管理": _memory,
    "输入校验与核对": _validation,
    "传输检错": _parity,
    "软件许可与版权": _licence,
}
_SQL = {"SQL 条件查询与统计","SQL 多表查询","SQL 分组统计"}


class TheoryTest(TestCase):
    def test_all_answers_solved_from_prompts(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript("""
            CREATE TABLE Stock(qty INTEGER);
            CREATE TABLE Sale(shop INTEGER, qty INTEGER);
            CREATE TABLE P(id INTEGER PRIMARY KEY, flag INTEGER);
            CREATE TABLE S(id INTEGER,qty INTEGER);
        """)
        self.assertEqual(set(BUILDERS),_SOLVERS.keys()|_SQL)
        variants = {}
        for topic,builder in BUILDERS.items():
            seen = defaultdict(set)
            for seed in range(320):
                item = builder(random.Random(seed))
                case,expected = (_query(db,item.prompt) if topic in _SQL
                                 else _SOLVERS[topic](item.prompt))
                self.assertEqual(str(expected),item.answer,item.prompt)
                self.assertTrue(check(item,str(expected)))
                self.assertIn(item.answer,item.explanation)
                self.assertRegex(item.hint, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.hint, r"[\u4e00-\u9fff]")
                self.assertRegex(item.explanation, r"[A-Za-z]{2,}")
                self.assertNotRegex(item.explanation, r"[\u4e00-\u9fff]")
                self.assertRegex(item.prompt,"[A-Za-z]")
                self.assertLessEqual(len(item.prompt),230)
                self.assertLessEqual(len(item.answer),12)
                self.assertTrue(item.unit.strip())
                seen[case].add(item.answer)
            self.assertGreaterEqual(len(seen),3,topic)
            self.assertTrue(all(len(values)>=3 for values in seen.values()),topic)
            variants[topic]=len(seen)
        expected = dict.fromkeys(BUILDERS,3)
        expected.update({"IP 地址与子网":4, "指令与寻址方式":4, "移位与按位操作":6,
                         "SQL 条件查询与统计":4})
        self.assertEqual(variants,expected)

    def test_topics_and_replay(self):
        state = random.getstate()
        self.assertEqual({CHAPTERS[t] for t in BUILDERS},set(range(2,9)))
        for topic,builder in BUILDERS.items():
            self.assertTrue(LINKS[topic])
            for seed in range(20):
                rng = random.Random(seed)
                source = builder(rng)
                self.assertEqual(source,builder(random.Random(seed)))
                self.assertTrue(any(item.prompt!=source.prompt and item.answer!=source.answer
                                    for item in (builder(rng) for _ in range(64))),topic)
        self.assertEqual(state,random.getstate())

    def test_gate_choice_numbers_match_display_order(self):
        cases = set()
        for topic in ("逻辑门的功能","真值表反推与纠错"):
            for seed in range(80):
                item = BUILDERS[topic](random.Random(seed))
                if item.unit!="option":
                    self.assertFalse(item.options)
                    continue
                case,answer = _SOLVERS[topic](item.prompt)
                cases.add(case)
                self.assertEqual(set(item.options),{"NAND","NOR","XOR","AND","OR"})
                self.assertEqual(len(item.options),5)
                self.assertTrue(item.stem)
                self.assertTrue(item.prompt.startswith(item.stem))
                menu = ", ".join(f"{n} {name}" for n,name in enumerate(item.options,1))
                self.assertIn(menu,item.prompt[len(item.stem):])
                for n in range(1,6):
                    self.assertEqual(check(item,str(n)),n==answer)
                for bad in ("0","6","XOR"):
                    with self.assertRaises(ValueError):
                        check(item,bad)
        self.assertEqual(cases,{"target set","reverse","input","output"})
