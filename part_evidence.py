"""Local, read-only joins between verified mark allocations and one learner's grades."""
from collections import defaultdict
from decimal import Decimal
import json

import diagnostics
import learning_links
from learning_progress import PASS_PERCENT
import part_marks


def _sheet(raw, source, caps, total):
    if not raw or not caps:
        return {}
    try:
        value = json.loads(raw)
        if source == "ai":
            if not isinstance(value,list) or len(value) != len(caps):
                return {}
            if any(not isinstance(pair,list) or len(pair)!=2 or type(pair[0]) is not str for pair in value):
                return {}
            value = dict(value)
        return part_marks.validated(value,caps,total)
    except (ValueError,TypeError,RecursionError):
        return {}


def _mark(part, score, cap, source, previous=None):
    row = dict(part=part,score=score,max_marks=cap,source=source,weak=score*100<cap*PASS_PERCENT)
    if previous is not None:
        row["previous"] = previous
    return row


class Evidence:
    """No scores are persisted. Recompute after a consent change, revision or withdrawal.

    Never backfill a newer total-only grade with old part scores. Historical marks
    can seed comparison and review suggestions but cannot create practice days.
    """
    def __init__(self,bank,attempts,history,memory):
        self.attempts = attempts
        self.caps, self.current = {}, {}
        self.timeline = defaultdict(list)
        self.links = defaultdict(list)
        self.revisited = set()
        self.refs = {}
        self.losses = {}
        for topic, ids in learning_links.LINKS.items():
            for q in ids:
                self.links[q].append(topic)
        legacy = defaultdict(dict)
        for row in history:
            point = diagnostics._point(row)
            if not point:
                continue
            q = row["question_id"]
            earned,cap = map(Decimal,point["score"].split("/"))
            if earned<cap and not row["revisited"]:
                self.losses[q] = None
            part = part_marks.normalize(row["part"],q)
            if part and earned == int(earned) and cap == int(cap):
                legacy[q].setdefault(part,set()).add((int(earned),int(cap),"history"))
                if row["revisited"]:
                    self.revisited.add((q,part))
        for row in memory:
            if row["ref"] is not None:
                continue
            q = row["question_id"]
            if row["score"]<row["cap"]:
                self.losses[q] = None
            part = part_marks.normalize(row["part"],q)
            if part:
                legacy[q].setdefault(part,set()).add((row["score"],row["cap"],"memory"))
        for q in (legacy.keys() | attempts.keys()) & bank.keys():
            days = attempts[q]["days"] or () if q in attempts else ()
            if q not in legacy and not any(event[5] for event in days):
                continue
            caps = part_marks.limits(q,bank[q]["fingerprint"],bank[q]["max_marks"])
            if not caps:
                continue
            self.caps[q] = caps
            for topic in self.links[q]:
                scope = part_marks.labels(topic,q)
                if scope and caps.keys() >= set(scope):
                    self.refs[topic,q] = scope
            marks = {}
            for part,items in legacy.get(q,{}).items():
                # Multiple sources may repeat an observation, or disagree.
                if len({(s,c) for s,c,_ in items}) != 1:
                    continue
                score,cap,source = max(items)
                if caps.get(part)==cap and 0<=score<=cap:
                    marks[part] = _mark(part,score,cap,source)
            for day,at,aid,score,source,raw in days:
                values = _sheet(raw,source,caps,score)
                marks = {k:_mark(k,values[k],v,source,marks.get(k,{}).get("score"))
                         for k,v in caps.items() if k in values}
                self.timeline[q].append((day,at,aid,score,marks))
            if marks:
                self.current[q] = marks

    def parts(self,topic,q):
        marks = self.current.get(q,{})
        return [marks[k] for k in self.refs.get((topic,q),()) if k in marks]

    def target(self,q,*,history=False):
        """Choose the lowest ratio, then use the published order for ties."""
        marks = self.current.get(q,{})
        candidates = [p for p in marks.values() if p["weak"] and
                      (not history or (q,p["part"]) not in self.revisited)]
        if not candidates:
            return None,None
        point = min(candidates,key=lambda p:p["score"]/p["max_marks"])
        return self.topic(q,point["part"]),point

    def topic(self,q,part):
        return next((t for t in self.links[q] if part in self.refs.get((t,q),())),None)

    def events(self,topic,q):
        """Keep whole-question timing only where no precise scope is available."""
        row = self.attempts[q]
        scope = self.refs.get((topic,q))
        if not scope:
            for day,at,aid,score,_,_ in row["days"] or ():
                passed = score*100 >= row["max_marks"]*PASS_PERCENT
                yield day,at,aid,passed,not passed,q
            return
        for day,at,aid,score,marks in self.timeline[q]:
            passed = (not any(marks[k]["weak"] for k in scope) if marks
                      else score*100 >= row["max_marks"]*PASS_PERCENT)
            yield day,at,aid,passed,not passed,q

    def correction(self,topic,q):
        """Only a recovery on this topic can schedule a targeted transfer."""
        row = self.attempts[q]
        if not self.parts(topic,q):
            if row["score"] is not None and row["score"]*100 >= row["max_marks"]*PASS_PERCENT:
                return row["corrected_at"],row["corrected_day"]
            return None,None
        previous = None
        at = day = None
        scope = self.refs[topic,q]
        for d,t,_,_,marks in self.timeline[q]:
            if not marks:
                previous = at = day = None
                continue
            passed = not any(marks[k]["weak"] for k in scope)
            if not passed:
                at = day = None
            elif previous is False:
                at,day = t,d
            previous = passed
        return at,day

    def cards(self):
        for q in sorted(self.current):
            row = self.attempts.get(q)
            pending = row and row["latest_id"] != row["graded_id"]
            for p in self.current[q].values():
                part = p["part"]
                topic = self.topic(q,part)
                yield dict(**p,question_id=q,topic=topic,focus=learning_links.FOCUS.get((topic,q),""),
                           revisited=(q,part) in self.revisited and p["source"]=="history",
                           attempt_id=str(row["graded_id"]) if row and row["graded_id"] else None,
                           pending_id=str(row["latest_id"]) if pending else None)

    def summary(self):
        cards = list(self.cards())
        return dict(part_count=len(cards),
                    weak_parts=sum(p["weak"] and not p["pending_id"] and not p["revisited"] for p in cards),
                    improved_parts=sum(p["score"]>p.get("previous",p["score"]) for p in cards))
