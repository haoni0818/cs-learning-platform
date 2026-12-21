"""Deck contract and independent dry runs for the AS programming cards."""
from datetime import datetime, timedelta
from calendar import isleap
from itertools import groupby
from math import prod
import re
import unittest

from card_prompts import catalog
from cards_programming import CARDS


NUMBER_WORDS = ("zero", "one", "two", "three", "four")

DECK = {card["id"][3:]: card for card in CARDS}


class ProgrammingCards(unittest.TestCase):
    def check(self, key, *facts):
        with self.subTest(card=key):
            for fact in facts:
                self.assertIn(str(fact), DECK[key]["back"])

    def test_stable_slots_and_public_text(self):
        topics = [row for row in catalog() if 9 <= row["chapter"] <= 12]
        expected = [
            (f"as-{chapter:02}-{num:02}-{slot}", row["topic"])
            for chapter, rows in groupby(topics, lambda t: t["chapter"])
            for num, row in enumerate(rows, 1)
            for slot in range(1, 5)
        ]
        self.assertEqual([(c["id"], c["topic"]) for c in CARDS], expected)
        self.assertEqual(len(DECK), 120)
        for field in ("front", "back"):
            self.assertEqual(len({c[field] for c in CARDS}), 120)
        for card in CARDS:
            with self.subTest(card=card["id"]):
                self.assertEqual(set(card), {"id", "topic", "front", "back"})
                for value in card.values():
                    self.assertTrue(value.isprintable() and value.strip() == value)
                self.assertLessEqual(len(card["front"]), 140)
                self.assertLessEqual(len(card["back"]), 200)
                self.assertRegex(card["front"], "[a-zA-Z]")
                self.assertNotRegex(card["front"], "[一-龥]")
                self.assertRegex(card["back"], r"[A-Za-z]{2,}")
                self.assertNotRegex(card["back"], r"[\u4e00-\u9fff]")

    def test_design_examples(self):
        temperatures = list(map(int, re.findall(r"\b\d+\b", DECK["09-01-3"]["front"].split("wins for ")[1])))
        self.assertEqual(temperatures.count(max(temperatures)), 2)
        self.check("09-01-3", f"Day {temperatures.index(max(temperatures))+1} wins", "Temp[I] > Temp[Best]")
        self.check("09-02-3", f"S = {sum(x for x in (3,6,9,4) if x%2==0)}")
        self.check("09-03-3", f"{30*60//60} minutes")
        self.check("09-04-3", f"{3*40} cents")
        self.check("09-05-3", f"{72.5*4:g} seconds")
        self.check("09-05-4", f"1500 ms with 2 × 1000 = {2*1000} ms", "FALSE")
        self.check("09-06-3", f"All {NUMBER_WORDS[len([8,3,6,2])]} elements are compared", "no match is found")
        self.assertTrue(all((3-2*i)%2 for i in range(10)))
        self.check("09-06-4", "N <= 0")

    def test_linked_list_preserves_all_nodes(self):
        def chain(head, links):
            result = []
            while head != -1:
                self.assertIn(head, range(len(links)))
                self.assertNotIn(head, result)
                result.append(head)
                head = links[head]
            return "→".join(map(str, result+["−1"]))

        links = [3, 2, -1, -1]
        free = 1
        node, free = free, links[free]
        links[node], links[0] = links[0], node
        self.check("10-01-3", f"Free ← {free}", f"Next[1] ← {links[1]}", f"Next[0] ← {links[0]}", chain(0,links))
        self.assertEqual(chain(free,links), "2→−1")

        links = [-1,3,0,-1]
        head, free = 2, 1
        old, head = head, links[head]
        links[old], free = free, old
        self.check("10-01-4", f"Head ← {head}", chain(free,links))
        self.assertEqual(chain(head,links), "0→−1")

    def test_queue_and_stack_pointer_conventions(self):
        front, rear, count = 2, 3, 1
        cells = [None, None, "A", None]
        writes = []
        for item in ("X","Y"):
            writes.append(rear)
            cells[rear] = item
            rear = (rear+1)%len(cells)
            count += 1
        front = (front+1)%len(cells)
        count -= 1
        self.check("10-02-3", f"Write X at {writes[0]} and Y at {writes[1]}", f"Front = {front}", f"Rear = {rear}", f"Count = {count}")
        self.assertEqual([cells[(front+i)%4] for i in range(count)], ["X","Y"])
        self.assertEqual([r%5+1 for r in range(1,6)], [2,3,4,5,1])
        self.check("10-02-4", "MOD(Rear, 5) + 1", "4→5", "5→1")
        stack = [8,5]
        popped = stack.pop()
        stack.append(2)
        self.check("10-03-3", f"POP returns {popped}", f"Top = {len(stack)}", f"S[{len(stack)}] = {stack[-1]}")
        self.check("10-03-4", "S[−1]", "underflow")

    def test_array_record_and_file_values(self):
        self.check("10-04-3", f"{prod([len(range(2,6)),len(range(4))])} elements",
                   f"totalling {sum(30+c for c in range(4))}")
        self.check("10-04-4", f"maximum is {max([-8,-2,-9,-5])}".replace("-", "−"))
        rows = ["E","","OK","E"]
        self.check("10-05-3", f"{NUMBER_WORDS[len(rows)].capitalize()} reads", " and ".join(str(i) for i,s in enumerate(rows,1) if s=="E"))
        self.check("10-06-3", "Stock[4].Quantity * Stock[4].CostCents", f"{7*25} cents")

    def test_expressions_and_control(self):
        q, r = divmod(29, 6)
        self.check("11-01-1", f"integer quotient {q}", f"remainder {r}")
        self.check("11-01-3", f"= {18-4*3+2}.", f"= {(18-4)*(3+2)}.")
        fees = [2 if m<=100 else 4 if m<=500 else 7 for m in (100,101,500)]
        self.check("11-02-3", f"{fees[0]}, {fees[1]} and {fees[2]}")
        self.check("11-03-3", "{}, {} and {}".format(*range(6,-1,-3)))
        positive = [v for v in (8,0,5,2,-1) if v>0]
        self.check("11-04-3", f"Count = {len(positive)}", f"÷ {len(positive)} = {sum(positive)/len(positive):g}")
        self.check("11-05-1", "PLANET"[1:4])
        for word in ("aBAca","aBAca".lower()):
            indices = [i for i,s in enumerate(word,1) if s=="a"]
            self.check("11-05-3", ", ".join(map(str, indices[:-1])) + f" and {indices[-1]} match for a count of {len(indices)}")
        self.check("11-06-3", "RETURNS INTEGER", f"{4*35} cents")
        self.check("11-07-3", "A stays 2", f"B becomes {5+(2+3)}")
        bits = "1011011"
        self.check("11-08-3", bits + str(bits.count("1")%2))
        self.check("11-09-2", f"{2*3600+3*60+9} seconds")
        end = datetime(2026,6,1,23,58,47)+timedelta(seconds=138)
        self.assertEqual(end.day, 2)
        self.check("11-09-3", end.strftime("%H:%M:%S") + " on the next day")
        for year in (1900,2000):
            self.check("11-09-4", f"{year} was"+("." if isleap(year) else " not a leap year"))

    def test_dry_runs_and_boundaries(self):
        state, states, outputs = "A", [], []
        for event in "xyxx":
            if event=="x":
                outputs.append("1" if state=="A" else "0")
                state="B" if state=="A" else "A"
            else:
                outputs.append("2")
            states.append(state)
        self.check("12-01-3", ", ".join(states), ", ".join(outputs), f"final state is {state}")
        self.check("12-02-3", "ReadQty → Main → Cost carries Qty", "Cost → Main → ShowTotal carries Total")
        flag, trace, result = False, [], ""
        for ch in "a#b#c":
            if ch=="#":
                flag = not flag
            elif flag:
                result+=ch
            trace.append(str(flag).upper())
        self.check("12-03-3", ", ".join(trace), f"Only {result} is appended")
        for n in (0,1,2,7,8,9):
            decision = "Accept" if 1 <= n <= 8 else "Reject"
            self.assertRegex(DECK["12-04-3"]["back"], rf"\b{decision} (?:\d+ and )?{n}\b")
        self.check("12-05-3", "−1, 0 and 1")
        self.check("12-06-3", f"giving {sum([4,5])}", f"obtain {sum([4,5,6])}")
        self.check("12-07-3", f"Total becomes {12+7}")
        match, = [s for s in ["MAP","MOP"] if s.casefold()=="map"]
        self.check("12-08-3", "return only "+match)
        self.check("12-09-3", "Perfective", f"{(8-2)/8:.0%}")
