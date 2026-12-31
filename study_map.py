"""Student-only AS practice map, reconstructed from effective scores.

Verified subparts guide scheduling where the focus matches their exact labels.
A single whole question can be linked to multiple topics,
so counts of questions are based on unique families, never sums of topic rows.
"""
from collections import defaultdict
from datetime import date, datetime, timedelta

import learning_links
from learning_progress import PASS_PERCENT

INTERVALS = (1, 3, 7, 14, 30)

# Optional concept connections. These are study suggestions, never gates.
RELATED = {
    "IP 地址与子网": ("数制与单位", "Use binary to separate the network ID and host ID."),
    "逻辑电路与表达式": ("逻辑门的功能", "Identify each gate before tracing the whole circuit."),
    "真值表推演": ("逻辑电路与表达式", "Calculate one intermediate column at a time."),
    "真值表反推与纠错": ("真值表推演", "Trace the output for each input combination."),
    "取指执行与寄存器传送": ("寄存器与主存", "Identify the temporary contents of each register."),
    "汇编程序跟踪": ("指令与寻址方式", "Locate the operand before tracing register changes."),
    "移位与按位操作": ("数制与单位", "Trace each bit within the fixed word length."),
    "监测、控制与反馈": ("传感器与执行器", "Relate the inputs and outputs to the way the system responds."),
    "补码运算": ("数制与单位", "Review place values and base conversions before signed ranges."),
    "字符编码": ("数制与单位", "Cross-check binary and hexadecimal character codes."),
    "图像表示": ("数制与单位", "Convert bits to bytes when finding image size."),
    "声音采样": ("数制与单位", "Convert the sampled data to the requested units."),
    "数据压缩": ("图像表示", "Compare the storage needed before and after compression."),
    "Linked list": ("Records", "Use a record to separate node data and links."),
    "Circular queue": ("Arrays", "Trace array indices as the rear pointer wraps around."),
    "Stack": ("Arrays", "Trace each storage location using a one-dimensional array."),
    "Files": ("Records", "Each record may contain fields of different types."),
    "Stepwise refinement": ("Decomposition", "Break the task into steps, then refine each step."),
    "规范化设计": ("范式判断", "Identify dependencies that violate the target normal form."),
    "实体关系图": ("主键、外键与表关系", "Use table keys to verify entity relationships."),
    "SQL 建表与约束": ("数据字典与管理工具", "Read field names, types and restrictions in the data dictionary."),
    "参数传递与作用域": ("子程序接口", "Find the call and declaration, then trace parameter changes."),
    "累计与统计": ("循环控制", "Count loop iterations before tracing totals."),
    "跟踪表": ("Constructs and loops", "Mark branches and loop boundaries before filling each row."),
    "错误定位与修正": ("跟踪表", "Find the first difference between expected and actual output."),
    "测试数据与测试计划": ("输入检查与校验", "Identify boundary cases from input constraints."),
}

def family(qid):
    if isinstance(qid, str):
        return learning_links.FAMILY.get(qid, qid)
    try:
        hash(qid)
    except TypeError:
        return None
    return qid


def schedule(events, today):
    """Count at most one successful interval per Shanghai practice date.

    The final valid mark decides whether a date passed. Any miss during the
    date restarts the cadence. Early passes do not push back a scheduled date.
    Events are (day, timestamp, UUID, passed, any_miss, question_id).
    """
    if isinstance(today, datetime):
        today = today.date()
    if not isinstance(today, date):
        return None
    by_day = {}
    missed = set()
    if isinstance(events, (str, bytes, dict)):
        return None
    try:
        events = list(events)
    except TypeError:
        return None
    for event in events:
        if not isinstance(event, (list, tuple)) or len(event) < 6:
            continue
        day = event[0].date() if isinstance(event[0], datetime) else event[0]
        if not isinstance(day, date) or day > today:
            continue
        event = (day, *event[1:])
        if event[4]:
            missed.add(day)
        if day not in by_day:
            by_day[day] = event
        else:
            try:
                later = event[1:3] > by_day[day][1:3]
            except TypeError:
                later = False
            if later:
                by_day[day] = event
    due = anchor = origin = None
    step = -1
    for day, event in sorted(by_day.items()):
        if day in missed or not event[3]:
            due = anchor = origin = None
            step = -1
        if event[3] and (due is None or day >= due):
            step = min(step + 1, len(INTERVALS) - 1)
            anchor, origin = day, event[5]
            try:
                due = day + timedelta(days=INTERVALS[step])
            except OverflowError:
                due = date.max
    if due is None:
        return None
    return dict(due_on=due,anchor_on=anchor,prior_question_id=origin,interval=INTERVALS[step])


class Plan:
    def __init__(self, bank, attempts, today, tracking, marks):
        self.marks = marks
        self.progress,self.overview = {},{}
        self.bank, self.attempts, self.today = bank, attempts, today
        self.waiting, self.schedules, self.topics = set(), {}, {}
        self._seen = defaultdict(list)
        self.mapped = set()
        for qid in attempts:
            if qid in bank:
                self._seen[family(qid)].append(qid)
        tracked = {}
        if isinstance(tracking, (list, tuple)):
            for row in tracking:
                try:
                    topic, status = row["topic"], row["status"]
                except (TypeError, KeyError, IndexError):
                    continue
                if isinstance(topic, str):
                    tracked[topic.strip()] = status
        for topic, catalog in learning_links.LINKS.items():
            chapter = learning_links.CHAPTERS.get(topic)
            if not chapter:
                continue
            ids = []
            for ref in catalog:
                variants = self._seen.get(family(ref), ())
                if ref in bank:
                    ids.append(ref)
                    self.mapped.add(family(ref))
                # Show a previously graded sibling with its actual ID. Do not
                # claim the representative's subpart numbers for that sibling.
                ids.extend(q for q in variants if q != ref)
            seen = [q for q in ids if q in attempts]
            if seen:
                latest = max((attempts[q] for q in seen),key=lambda a:(a["created_at"],a["latest_id"]))
                if latest["latest_id"] != latest["graded_id"]:
                    self.waiting.add(topic)
                else:
                    result = schedule((e for q in seen for e in marks.events(topic,q)), today)
                    if result:
                        result["basis"] = "parts" if marks.parts(topic,result["prior_question_id"]) else "whole"
                        self.schedules[topic] = result
            self.topics[topic] = (chapter, ids, tracked.get(topic) == "Needs Review")

    def enqueue(self, queue):
        """Keep explicit tasks, ungraded submissions and corrections ahead of reminders."""
        used_origins = {family(x["prior_question_id"]) for x in queue.items if x["prior_question_id"]}
        for topic, data in sorted(self.schedules.items(), key=lambda entry:entry[1]["due_on"]):
            source = data["prior_question_id"]
            if (data["due_on"] > self.today or topic in queue.covered
                    or family(source) in used_origins or source not in self.bank):
                continue
            check = self.progress.get(topic)
            reserve = check and check["next_on"] and not check["due"] and check["options"]
            target = None if reserve else queue.fresh(learning_links.LINKS[topic])
            if target:
                action = "Try another question on this topic."
            else:
                eligible = [q for q in self.topics[topic][1] if q in self.attempts and q not in queue.used
                            and self.attempts[q]["latest_id"] == self.attempts[q]["graded_id"]]
                if not eligible:
                    continue
                target = min(eligible,key=lambda q:self.attempts[q]["created_at"])
                action = ("Revisit an old question to keep the new one for a skill check." if reserve
                          else "Try this familiar question without help.")
            elapsed = (self.today-data["anchor_on"]).days
            queue.add(target,"spaced",f"{elapsed} days since the last practice. {action}",topic,source)
            used_origins.add(family(source))

    def summary(self):
        soon = [v["due_on"] for v in self.schedules.values() if v["due_on"] > self.today]
        graded = {family(q) for q,r in self.attempts.items() if r["score"] is not None}
        return dict(day=self.today,due=sum(v["due_on"]<=self.today for v in self.schedules.values()),
                    next_on=min(soon,default=None),mapped=len(self.mapped),graded=len(self.mapped & graded),
                    topic_count=sum(bool(ids) for _,ids,_ in self.topics.values()),
                    progress=self.overview,**self.marks.summary())

    def _entry(self, topic, qid):
        record = self.attempts.get(qid)
        item = dict(question_id=qid, max_marks=self.bank[qid]["max_marks"],
                    parts=self.marks.parts(topic,qid),
                    focus=learning_links.FOCUS.get((topic,qid),""),
                    sibling=family(qid)!=qid, seen=bool(self._seen.get(family(qid))))
        if record is not None:
            if record["latest_id"]!=record["graded_id"]:
                item["pending_id"] = str(record["latest_id"])
            if record["graded_id"]:
                item.update(score=record["score"], source=record["source"],
                            attempt_id=str(record["graded_id"]), day=record["graded_day"],
                            discussion_count=record["discussions"])
        return item

    def detail(self, queue):
        rows = []
        for topic,(chapter,ids,needs_review) in self.topics.items():
            entries = [self._entry(topic,q) for q in ids]
            assigned = next((r for r in queue.items if r["question_id"] in ids and
                             (r["topic"]==topic or r["kind"]=="set" or
                              (r["kind"]=="retry" and r["question_id"] not in self.marks.current) or
                              (r["kind"]=="assigned" and not r["focus"]))),None)
            related = self.schedules.get(topic)
            failed = next((r for r in entries if r.get("score") is not None and not r.get("pending_id")
                           and (any(p["weak"] for p in r["parts"]) if r["parts"]
                                else r["score"]*100<r["max_marks"]*PASS_PERCENT)),None)
            historic = next((r for r in entries if not r["seen"] and
                any(p["weak"] and (r["question_id"],p["part"]) not in self.marks.revisited for p in r["parts"])),None)
            if assigned and assigned["kind"] in ("assigned","set"):
                status = "task"
            elif topic in self.waiting:
                status = "pending"
            elif failed:
                status = "retry"
            elif related:
                status = "due" if related["due_on"]<=self.today else "scheduled"
            elif not entries:
                status = "unavailable"
            elif historic or needs_review or assigned and assigned["kind"]=="history":
                status = "history"
            else:
                status = "new"
            fresh = next((r for r in entries if not r["seen"]),None)
            prior = min((r for r in entries if r.get("attempt_id") and not r.get("pending_id")),
                        key=lambda r:r["day"], default=None)
            check=self.progress.get(topic)
            reserve=check and check["next_on"] and not check["due"] and check["options"]
            verify=check and check["due"] and check["target"]
            choice = assigned or verify or failed or historic or (prior if reserve else fresh) or prior
            if status=="pending":
                choice = None
            neighbor,why = RELATED.get(topic,(None,None))
            link = dict(topic=neighbor,why=why) if neighbor in self.topics and self.topics[neighbor][1] else None
            rows.append(dict(topic=topic,chapter=chapter,status=status,tracked=needs_review,related=link,
                             progress={k:check[k] for k in ("stage","due","next_on","target")} if check else None,
                             review=related,target=choice["question_id"] if choice else None,
                             kind=assigned["kind"] if assigned and choice else None, questions=entries))
        return dict(**self.summary(),intervals=INTERVALS,topics=rows,parts=list(self.marks.cards()))
