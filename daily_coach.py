"""Select daily warm-ups from current evidence. A short answer never revises an exam mark."""

from datetime import date

import daily_items
import learning_links
import skill_progress
import student_path
import study_map


class Practice:
    def __init__(self, today, bank, attempts, marks, tracking, *, plan=None):
        self.today, self.bank, self.attempts = today,bank,attempts
        self.plan = plan if plan is not None else study_map.Plan(bank, attempts, today, tracking, marks)
        self.seen, self.weak = {}, {}
        self.reserved=set()
        for q,row in attempts.items():
            self.seen.setdefault(study_map.family(q),q)
        for part in marks.cards():
            q,topic = part["question_id"],part["topic"]
            if (topic not in daily_items.PRACTICE_TOPICS or not part["weak"]
                    or part["pending_id"] or part["revisited"] or topic in self.plan.waiting
                    or self.seen.get(study_map.family(q),q)!=q):
                continue
            row = attempts.get(q)
            # An ungraded submission has no graded_day yet; treat it like
            # an imported observation instead of crashing on None.
            stamp = row["graded_day"] if row and row["graded_day"] else date.min
            # Prefer a current marked practice to an older imported observation.
            rank = (stamp == date.min, part["score"]/part["max_marks"], -stamp.toordinal(), q, part["part"])
            if topic not in self.weak or rank < self.weak[topic][0]:
                self.weak[topic] = rank,stamp,part
        self.due = {topic:s["due_on"] for topic,s in self.plan.schedules.items()
                    if s["due_on"] <= today}
        self.tracked = {topic for topic,(_,ids,flag) in self.plan.topics.items()
                        if flag and ids and not any(q in attempts for q in ids)}

    def candidate(self, topic, clean, last):
        """Return priority and reason only. Never store an exam ID, score or source on the daily path."""
        if topic in self.plan.waiting:
            return None
        gap = (self.today-clean.get(topic,date.min)).days
        if topic in self.weak:
            rank,stamp,part = self.weak[topic]
            # Leave three days after an unaided success unless a newer exam exposed a gap.
            if gap>=3 or stamp>clean.get(topic,date.min):
                return (0, last.get(topic,date.min), rank, topic), "小问巩固"
        if gap < 3:
            return None
        if topic in self.due:
            return (1, self.due[topic], (), topic), "到期考点热身"
        if topic in self.tracked:
            return (2, last.get(topic,date.min), (), topic), "知识点回练"
        return None

    def paper(self, topic):
        """Give a safe question reference, preferring the precise loss to a fresh sibling."""
        if topic in self.plan.waiting:
            return None
        if topic in self.weak:
            part = self.weak[topic][2]
            q = part["question_id"]
            return dict(question_id=q,focus=part["focus"],max_marks=self.bank[q]["max_marks"],
                        point={k:part[k] for k in ("part","source","score","max_marks")},kind="part")
        ids = [q for q in learning_links.LINKS.get(topic,()) if q in self.bank]
        fresh = next((q for q in ids if study_map.family(q) not in self.seen
                      and study_map.family(q) not in self.reserved),None)
        if not fresh:
            # Never suggest a submitted but ungraded answer or a stale parallel variant.
            ready = [q for q in ids if self.seen.get(study_map.family(q))==q
                     and self.attempts[q]["latest_id"]==self.attempts[q]["graded_id"]]
            if not ready:
                return None
            q = min(ready,key=lambda q:self.attempts[q]["created_at"])
        else:
            q = fresh
        return dict(question_id=q,focus=learning_links.FOCUS.get((topic,q),""),
                    max_marks=self.bank[q]["max_marks"],kind="fresh" if fresh else "again")


async def current(db, tenant, learner, day):
    bank,attempts,marks,_,tracking = await student_path.practice_records(db,tenant,learner)
    practice=Practice(day,bank,attempts,marks,tracking)
    progress=await skill_progress.for_plan(db,tenant,learner,day,bank,attempts,marks)
    practice.reserved=skill_progress.reserved(progress)
    return practice


def select(practice, practiced, clean, wrong, missed):
    """Up to two priority slots. Keep a Chapter 1 foundation slot throughout AS revision."""
    chosen = {}
    topics = daily_items.PRACTICE_TOPICS
    eligible = [t for t in topics if t not in practice.plan.waiting]
    if wrong:
        available = [t for t in eligible if t in wrong]
        if available:
            chosen[max(available,key=wrong.get)] = "最近的挑战答错过"
    priorities = sorted(item for t in eligible if t not in chosen
                        if (item:=practice.candidate(t, clean, practiced)))
    if priorities and priorities[0][0][0] == 0:
        rank,reason = priorities.pop(0)
        chosen[rank[-1]] = reason
    available = [t for t in eligible if t in missed and t not in chosen]
    if available and len(chosen)<2:
        chosen[max(available,key=missed.get)] = "闪卡标记了还没记住"
    for rank,reason in priorities:
        if len(chosen)>=2:
            break
        topic = rank[-1]
        # Spread the two exercises across papers when more evidence is available.
        if (chosen and topic in practice.weak and any(
                t in practice.weak and practice.weak[t][2]["question_id"]==
                practice.weak[topic][2]["question_id"] for t in chosen)):
            continue
        chosen[topic] = reason
    foundation = sorted(daily_items.TOPICS,key=lambda t:practiced.get(t,date.min))
    for t in foundation:
        if t not in chosen and t in eligible:
            chosen[t] = "间隔复习" if t in practiced else "初次练习"
            break
    pool = foundation
    if all(t in practiced for t in foundation):
        pool = sorted(topics,key=lambda t:(practiced.get(t,date.min),learning_links.CHAPTERS[t]))
    for t in [*pool,*eligible,*foundation]:
        if len(chosen)==3:
            break
        if t not in chosen and (t in eligible or len(eligible)<3):
            chosen[t] = "间隔复习" if t in practiced else "初次练习"
    # Select by need first. For a new plan, lead with just one available
    # foundation, preserving the remaining priority order and its reasons.
    # Persisted plans are read directly by daily_path._state and never reordered.
    order = list(chosen)
    lead = next((t for t in order if t in daily_items.TOPICS and t in eligible), None)
    if lead is not None:
        order.remove(lead)
        order.insert(0,lead)
    return dict(topics=order,reasons=[chosen[t] for t in order])


# Recap compares only actual first attempts on separate days. Late retries
# count as finishing today's task, never as an unaided recovery.
_PREVIOUS = """
SELECT DISTINCT ON (topic) topic,c.day,c.correct
FROM school_daily_checks c JOIN school_daily_paths p USING (tenant_id,learner_id,day)
CROSS JOIN LATERAL (SELECT p.topics[c.step_index+1] AS topic) label
WHERE c.tenant_id=$1 AND c.learner_id=$2 AND c.day<$3 AND c.attempt=1
  AND label.topic = ANY($4::text[])
ORDER BY topic,c.day DESC
"""


async def guide(db,tenant,learner,day,plan,practice):
    previous = {r["topic"]:r for r in await db.fetch(_PREVIOUS,tenant,learner,day,plan["topics"])}
    items = []
    for index,t in enumerate(plan["topics"]):
        if plan.get("start_variants",(0,0,0))[index]:
            # A new skill check conveys neither the source exam nor its mark.
            items.append(dict(topic=t,chapter=learning_links.CHAPTERS.get(t),paper=None,previous=None))
            continue
        prior = previous.get(t)
        items.append(dict(topic=t,chapter=learning_links.CHAPTERS.get(t),paper=practice.paper(t),
                          previous=dict(day=prior["day"].isoformat(),first_correct=prior["correct"]) if prior else None))
    return items
