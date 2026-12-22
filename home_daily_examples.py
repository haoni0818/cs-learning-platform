"""Daily three examples for the empty loopback sample, before any logins exist."""
from datetime import timedelta
from uuid import uuid4

import daily_items
import daily_path
import mistake_guide
from revision import save_snapshot


PREFIX = daily_items.TOPICS[0]
MEDIA = daily_items.TOPICS[3:]


class _PreviewDay:
    """Run the real answer handler against a historical Shanghai day in this transaction."""

    def __init__(self, db, day):
        self.db, self.day = db, day

    async def fetchval(self, sql, *args):
        if sql == daily_path.TODAY_SQL:
            return self.day
        return await self.db.fetchval(sql, *args)

    def __getattr__(self, key):
        return getattr(self.db, key)


def _prefix_learner(group, day, *, switch):
    # Pick a synthetic identity whose first generated question has the desired
    # error pattern. Never change the signed-in learner or the generator seed.
    for _ in range(192):
        learner = str(uuid4())
        args = group, learner, day, PREFIX
        variant, item = daily_path._current(*args, None, quick=True)
        if mistake_guide.identify(item, "0") != "same_prefix":
            continue
        if switch:
            last = dict(variant=variant, attempt=2, correct=False)
            next_variant, _ = daily_path._current(*args, last, quick=True)
            if daily_items.skill_for(PREFIX, daily_path.item_seed(*args, next_variant)) == 0:
                continue
        return learner
    raise RuntimeError("No matching synthetic Daily three question.")


async def _play(db, group, learner, day, topics, mode):
    clock = _PreviewDay(db, day)
    await db.execute("""INSERT INTO school_daily_paths
        (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
        group, learner, day, topics, ["间隔复习"]*3)
    first = {"clean": (True,), "retry": (False,True), "replace": (False,False,True),
             "open": (False,), "one": (True,)}[mode]
    actions = (first,) if mode in ("open", "one") else (first, (True,), (True,))
    for index, outcomes in enumerate(actions):
        topic, last = topics[index], None
        for tries, correct in enumerate(outcomes):
            variant, item = daily_path._current(group, learner, day, topic, last, quick=True)
            answer = item.answer
            if not correct:
                # These opening topics use integer answers. Prefer a recognised
                # misconception so the history can show a useful reminder.
                answer = "0" if topic == PREFIX else next(
                    (value for _,value in item._mistakes if mistake_guide.identify(item,value)),
                    "1" if item.answer=="0" else "0")
            body = daily_path.Check(day=day, index=index, topic=topic, tries=tries,
                                    request_id=uuid4(), answer=answer, quick=True)
            result = await daily_path._check(clock, group, learner, body)
            if result["correct"] != correct:
                raise RuntimeError("Unexpected synthetic Daily three result.")
            last = dict(variant=variant,attempt=tries+1,correct=correct)


async def add_daily_examples(db, group, student, classmates):
    """Accept only the synthetic class just created by home_preview.seed."""
    async with db.transaction():
        fresh = await db.fetchval("""
            SELECT current_database()='postgres' AND current_schema()='public'
              AND (SELECT count(*)=4 AND bool_and(id LIKE 'demo-%') FROM school_questions)
              AND (SELECT count(*)=4 AND bool_and(tenant_id=$1 AND learner_id=ANY($2::text[]))
                   FROM school_revision_profiles)
              AND (SELECT count(*)=3 AND bool_and(tenant_id=$1 AND author_id=ANY($3::text[]))
                   FROM school_community_posts)
              AND NOT EXISTS (SELECT FROM school_tokens)
              AND NOT EXISTS (SELECT FROM school_accounts)
              AND NOT EXISTS (SELECT FROM school_attempts)
              AND NOT EXISTS (SELECT FROM school_daily_paths)
        """, group, [student,*classmates], list(classmates))
        if not fresh or len(set(classmates)) != 3:
            raise RuntimeError("Daily examples require a fresh, disposable sample class.")
        today = await db.fetchval(daily_path.TODAY_SQL)
        # These three new learners make the same skill visible in three states.
        # Two share an initial mistake. One passes a different replacement skill.
        for mode in ("replace", "retry", "clean"):
            learner = _prefix_learner(group, today, switch=mode=="replace")
            await save_snapshot(db, group, learner, dict(records=[], topics=[], materials=0))
            await _play(db, group, learner, today, daily_items.TOPICS[:3], mode)

        # Keep one of the original card authors idle and the main learner's
        # current challenge completely unplanned. Existing Chapter 1 recall
        # examples cover another topic, so these dates cannot reset them.
        for i, mode in enumerate(("clean","one")):
            await _play(db, group, classmates[i], today-timedelta(days=i+1), MEDIA, mode)
        for age, mode in ((20,"clean"), (12,"retry"), (8,"clean"), (6,"clean"),
                          (5,"retry"), (3,"open"), (2,"clean"), (1,"replace")):
            offset = age % len(MEDIA)
            topics = MEDIA[offset:] + MEDIA[:offset]
            await _play(db, group, student, today-timedelta(days=age), topics, mode)
