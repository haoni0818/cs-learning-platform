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
