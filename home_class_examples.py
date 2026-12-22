"""Opt-in synthetic classmates for home_preview's disposable database only."""
from types import SimpleNamespace
from uuid import UUID, uuid4

import community
from revision import save_snapshot


# Use the same topic IDs as Chapter 1. The UI supplies their English labels.
CARDS = (
    ("数制与单位",
     "How do I stop mixing up BCD and binary for 42?",
     "I draw a box for each digit. In BCD, 4 and 2 fill separate boxes, 0100 0010. "
     "In ordinary binary I convert the whole number, so 42 becomes 0010 1010."),
    ("图像表示",
     "Why does a five-colour icon need at least three bits per pixel?",
     "I draw four paint pots labelled 00, 01, 10 and 11. There’s no label left for colour five! "
     "A third bit doubles the number of labels to eight."),
    ("声音采样",
     "Which way do I look on a sound diagram for sample rate and bit depth?",
     "I draw a grid. Across, a higher sample rate puts more samples in each second. "
     "Up, more bits per sample give more amplitude levels."),
)


async def add_class_examples(db, group, student, teacher):
    """Run once after creating the empty preview class and before issuing credentials."""
    async with db.transaction():
        fresh = await db.fetchval("""SELECT
            (SELECT count(*) FROM school_revision_profiles) = 1 AND
            EXISTS (SELECT FROM school_revision_profiles WHERE tenant_id=$1 AND learner_id=$2) AND
            NOT EXISTS (SELECT FROM school_tokens) AND NOT EXISTS (SELECT FROM school_accounts) AND
            NOT EXISTS (SELECT FROM school_attempts) AND NOT EXISTS (SELECT FROM school_community_posts)
        """, group, student)
        if not fresh:
            raise RuntimeError("Sample classmates require a fresh, disposable home preview.")

        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(local_names={})))
        classmates = [str(uuid4()) for _ in CARDS]
        posts = []
        for author, (topic, title, body) in zip(classmates, CARDS):
            await save_snapshot(db, group, author, dict(records=[], topics=[], materials=0))
            card = community.Contribution(kind="flashcard", title=title, body=body,
                                          topic=topic, request_id=uuid4())
            community._screen(request, card.title, card.body, card.topic)
            receipt = await community._submit(db, group, author, card)
            await community._moderate(request, db, group, teacher, UUID(receipt["id"]),
                                      community.Review(action="approve", revision=1))
            posts.append(receipt["id"])

        # Two distinct readers endorse a peer. The preview student is free to
        # choose any of the three cards for the final contribution this week.
        vote = community.Interaction(action="helpful", active=True)
        await community._interact(db, group, classmates[0], posts[1], vote)
        await community._interact(db, group, classmates[1], posts[2], vote)
    return tuple(classmates)


async def add_homework_examples(db, group, student, teacher, classmates):
    """Add three synthetic homework states before the local preview issues any credentials."""
    assigned = "9618_s24_13_q1"
    submitted = "9618_w21_11_q7"
    reviewed = "9618_w21_11_q8"
    async with db.transaction():
        fresh = await db.fetchval("""
            SELECT NOT EXISTS (SELECT FROM school_tokens)
               AND NOT EXISTS (SELECT FROM school_accounts)
               AND NOT EXISTS (SELECT FROM school_attempts)
               AND NOT EXISTS (SELECT FROM school_followups)
               AND (SELECT count(*) FROM school_revision_profiles) = 4
               AND (SELECT count(*) FROM school_revision_profiles
                    WHERE tenant_id=$1 AND learner_id=ANY($2::text[])) = 4
               AND (SELECT count(*) FROM school_questions
                    WHERE id=ANY($3::text[]) AND max_marks=9) = 2
               AND EXISTS (SELECT FROM school_questions WHERE id=$4 AND max_marks=8)
        """, group, [student, *classmates], [assigned, reviewed], submitted)
        if not fresh:
            raise RuntimeError("Sample work requires a fresh local sample class and the matching catalog.")
        await db.executemany("""
            INSERT INTO school_followups (tenant_id,teacher_id,learner_id,question_id,id,request_id,created_at)
            VALUES ($1,$2,$3,$4,$5,$6,now()-$7::integer*interval '1 day')
        """, [(group, teacher, student, q, uuid4(), uuid4(), days) for q, days in ((reviewed, 2), (submitted, 1), (assigned, 0))])
        pending = uuid4()
        await db.execute("""
            INSERT INTO school_attempts
                (id,tenant_id,learner_id,request_id,question_id,answer,practice_only,created_at)
            VALUES ($1,$2,$3,$4,$5,$6,false,now()-interval '6 hours')
        """, pending, group, student, uuid4(), submitted, "(a)(i) Sample rate is the number of samples taken each second.")
        await db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete','{}')", pending)
        for actor in (student, *classmates[:2]):
            aid = uuid4()
            await db.execute("""
                INSERT INTO school_attempts
                    (id,tenant_id,learner_id,request_id,question_id,answer,practice_only,created_at)
                VALUES ($1,$2,$3,$4,$5,$6,false,now()-interval '1 day')
            """, aid, group, actor, uuid4(), reviewed, "LAN because the rooms are in the same building.")
            await db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete','{}')", aid)
            await db.execute("""
                INSERT INTO school_reviews(attempt_id,reviewer,score,feedback,revision,part_scores)
                VALUES ($1,$2,2,$3,1,'{"(a)":2,"(b)":0,"(c)":0}'::jsonb)
            """, aid, teacher, "Good use of distance to identify a LAN. "
                              "For part (c), explain how a wireless network card handles incoming signals.")

        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(local_names={})))
        comments = ("I counted the computers first. Is the size of the site a better clue?",
                    "I sketch a boundary around the building before I choose a network type.")
        for author, body in zip(classmates, comments):
            post = community.Contribution(kind="solution", question_id=reviewed, title="Choosing a network",
                                          body=body, request_id=uuid4())
            community._screen(request, post.title, post.body, post.topic)
            receipt = await community._submit(db, group, author, post)
            await community._moderate(request, db, group, teacher, UUID(receipt["id"]),
                                      community.Review(action="approve", revision=1))
