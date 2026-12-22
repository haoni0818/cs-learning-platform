"""Synthetic revisits for the isolated home preview. Never called by the school API."""
from datetime import datetime, time, timedelta, timezone
from hashlib import sha256
from uuid import uuid4

import chapter_run
import recall


async def add_examples(db, group, student):
    """One complete chapter group with a due, an upcoming and a mastered skill."""
    today = await db.fetchval(recall.TODAY_SQL)
    zone = timezone(timedelta(hours=8))
    topic = chapter_run.TOPICS[0]
    # Dates are relative to the school's calendar, independent of the host timezone.
    async with db.transaction():
        if await db.fetchval("""SELECT EXISTS(SELECT FROM school_tokens)
            OR EXISTS(SELECT FROM school_chapter_checks)
            OR EXISTS(SELECT FROM school_network_checks)
            OR EXISTS(SELECT FROM school_recall_checks)
            OR EXISTS(SELECT FROM school_questions WHERE id NOT LIKE 'demo-%')"""):
            raise RuntimeError("Example data requires a fresh synthetic home preview.")
        for step, age, rounds in ((0, 13, 3), (1, 2, 1), (2, 1, 0), (3, 1, 0)):
            day = today - timedelta(days=age)
            q = chapter_run.item_for(group,student,1,step)
            original = uuid4()
            for attempt, correct in enumerate(([False, True] if step < 3 else [True]),1):
                req = uuid4() if correct else original
                digest = sha256(req.bytes+(q.answer if correct else "0").encode()).digest()
                stamp = datetime.combine(day,time(16,step*5+attempt),tzinfo=zone)
                await db.execute("""INSERT INTO school_chapter_checks
                    (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,checked_at)
                    VALUES ($1,$2,$3,1,$4,$5,0,$6,$7,$8)""",
                    group,student,req,step,attempt,correct,digest,stamp)
            previous = q
            for stage, elapsed in enumerate((1,4,11)[:rounds],1):
                review_day = day + timedelta(days=elapsed)
                for variant in range(256):
                    item = recall.item_for(group,student,topic,step,review_day,variant)
                    if recall._changed(item, [q,previous]):
                        break
                else:
                    raise RuntimeError("No distinct example for this skill")
                request = uuid4()
                await db.execute("""INSERT INTO school_recall_checks
                    (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,
                     variant,correct,stage,answer_digest)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11)""",
                    group,student,request,topic,step,original,day,review_day,variant,stage,
                    sha256(request.bytes+item.answer.encode()).digest())
                previous = item
