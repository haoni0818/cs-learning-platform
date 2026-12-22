"""Private Chapter 2 checks on a single field of a verified original paper.

The checked field is a practice target, never a mark for the whole part. Keys
and bank order are persisted by receipts. A changed target needs a new key.
"""
from dataclasses import dataclass, field
from functools import cache
from random import Random
import re
import unicodedata

import daily_items
from network_items import TOPICS, TITLES


@dataclass(frozen=True, slots=True)
class Drill:
    key: str
    unit: int
    topic: str
    question_id: str
    part: str
    start: float
    end: float
    task: str
    format: str
    values: tuple[str, ...] = field(repr=False)
    hint: str
    explanation: str = field(repr=False)
    image_sha256: str
    skill: int | None


def _target(unit,qid,part,start,end,task,values,hint,explanation,image,skill,fmt):
    suffix = "-".join(re.findall("[a-z]+",part.lower()))
    key = f"net1-{unit}-{qid}-{suffix}"
    return Drill(key,unit,TOPICS[unit-1],"9618_"+qid,part,start,end,task,fmt,
                 tuple(values),hint,explanation,image,skill)


def field_check(unit,qid,part,start,end,task,values,hint,explanation,image,*,skill=None):
    return _target(unit,qid,part,start,end,task,values,hint,explanation,image,skill,"term")


def choice_check(unit,qid,part,start,end,task,values,hint,explanation,image,*,skill=None):
    return _target(unit,qid,part,start,end,task,values,hint,explanation,image,skill,"choice")


@cache
def catalog():
    # Build only after the constructors are defined, including when a data
    # module is imported first by the offline verifier.
    import network_papers_a
    import network_papers_b
    return tuple(network_papers_a.DRILLS) + tuple(network_papers_b.DRILLS)


def selection(d,tenant,learner):
    # Keep exactly the same option order across devices and retries. Never
    # serialize the source ordering or the index of the correct option.
    options = list(d.values)
    Random(f"9618-net-paper-v1:{len(tenant)}:{tenant}:{learner}:{d.key}").shuffle(options)
    return options


def _term(s):
    value = unicodedata.normalize("NFKC",s).casefold().strip()
    if not value or any(unicodedata.category(c).startswith("C") for c in value):
        raise ValueError("Enter a term on one line.")
    value = value.removesuffix(".").strip()
    if re.fullmatch(r"[a-z](?:\.[a-z]){1,5}",value):
        value = value.replace(".","")
    if not value:
        raise ValueError("Enter a term on one line.")
    return " ".join(value.split())


def check(d,tenant,learner,value):
    if d.format == "choice":
        return chosen(value)==selection(d,tenant,learner).index(d.values[0])+1
    return _term(value) in {_term(v) for v in d.values}


def chosen(value):
    if value not in ("1","2","3"):
        raise ValueError("Select one of the three options.")
    return int(value)


def _followup(d):
    # A numbered paper can exercise different skills in different units.
    if d.unit<=5:
        from network_transfer_a import TRANSFER
    else:
        from network_transfer_b import TRANSFER
    return TRANSFER[d.question_id.removeprefix("9618_")]


def label(d):
    return _followup(d)[0]


def make(d,seed,slot=None):
    # Slots 0..2 are the three review stages. Slot 3 also supplies a spare
    # when extra practice must avoid the previous and reserved questions.
    cases = _followup(d)[1]
    r = Random("9618-net-transfer-v1:"+seed)
    stem,correct,b,c,hint,worked = cases[r.randrange(len(cases)) if slot is None else slot]
    options = [correct,b,c]
    r.shuffle(options)
    prompt = stem+"\n"+"\n".join(f"{n}. {v}" for n,v in enumerate(options,1))
    return daily_items.Item(prompt,"",hint,worked,str(options.index(correct)+1),
                            "choice",stem,tuple(options))
