"""Weekly class flashcard relay. No roster, grades or event stream in the response."""
from datetime import date, timedelta

from fastapi import HTTPException

from as_cards import TOPICS
from learning_links import CHAPTERS


ANCHOR = date(2026, 12, 14)
DAY = "SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date"
CHAPTER_TOPICS = {
    n: [topic for topic in TOPICS if CHAPTERS[topic] == n] for n in range(1, 13)
}


def week(day):
    start = day - timedelta(days=day.weekday())
    return start, start + timedelta(days=6), (start - ANCHOR).days // 7 % 12 + 1


def roster(state, tenant):
    slots = getattr(state, "local_slots", None)
    names = getattr(state, "local_names", {})
    if slots is None:
        return None
    return [s for t, s in slots if t == tenant and (t, s) in names]


# A profile may be usable without a token in the local classroom. An inactive
# account is never resurrected by a token or a leftover revision profile.
MEMBERS = """
WITH roster AS (
    SELECT learner_id FROM school_revision_profiles WHERE tenant_id=$1
    UNION
    SELECT subject_id FROM school_tokens
     WHERE tenant_id=$1 AND role='student' AND expires_at>now()
), members AS MATERIALIZED (
    SELECT r.learner_id FROM roster r LEFT JOIN school_accounts a
      ON a.tenant_id=$1 AND a.learner_id=r.learner_id
    WHERE a.active IS NOT FALSE AND ($2::text[] IS NULL OR r.learner_id=ANY($2))
)
"""

# One row per topic with only public content counts and the caller's own flags.
# Threshold private signals inside SQL. No list or count of readers leaves the DB.
PROGRESS = MEMBERS + """
, posts AS MATERIALIZED (
    SELECT p.id::text AS card,p.topic,p.author_id,p.state,p.created_at
    FROM school_community_posts p JOIN members m ON m.learner_id=p.author_id
    WHERE p.tenant_id=$1 AND p.kind='flashcard' AND p.topic=ANY($4::text[])
      AND p.created_at < (($6::date+1)::timestamp AT TIME ZONE 'Asia/Shanghai')
      AND (p.state='published' OR
           (p.author_id=$3 AND p.state IN ('pending','reported')))
), practice AS MATERIALIZED (
    SELECT DISTINCT c.learner_id, p.topic, p.author_id
    FROM posts p JOIN school_card_checks c ON c.tenant_id=$1 AND c.card_id=p.card
    JOIN members m ON m.learner_id=c.learner_id
    WHERE p.state='published' AND c.learner_id<>p.author_id
      AND c.checked_on >= (p.created_at AT TIME ZONE 'Asia/Shanghai')::date
      AND c.checked_on BETWEEN $5::date AND $6::date
), public AS (
    SELECT topic,author_id FROM posts
    WHERE state='published'
), gates AS (
    SELECT ($3::text IS NULL OR EXISTS(SELECT 1 FROM members WHERE learner_id=$3)) AS permitted,
           (SELECT count(DISTINCT author_id)>=2 FROM public) AS writers,
           CASE WHEN count(DISTINCT learner_id)>=3 THEN least(3,count(DISTINCT topic)) END AS practiced,
           count(DISTINCT learner_id) FILTER (WHERE author_id=$3)>=3 AS guide
    FROM practice
), published AS (
    SELECT topic, count(*) AS shared, bool_or(author_id=$3) AS own,
           count(*) FILTER (WHERE author_id<>$3) AS peers
    FROM public GROUP BY topic
)
SELECT t.topic,coalesce(p.shared,0) AS shared,coalesce(p.own,false) AS own,
       coalesce(p.peers,0) AS peers,
       EXISTS(SELECT 1 FROM posts WHERE topic=t.topic AND state<>'published' AND author_id=$3) AS pending,
       EXISTS(SELECT 1 FROM practice WHERE topic=t.topic AND learner_id=$3) AS checked,
       g.permitted,g.writers,g.practiced,g.guide
FROM unnest($4::text[]) WITH ORDINALITY t(topic,pos)
LEFT JOIN published p ON t.topic=p.topic CROSS JOIN gates g ORDER BY t.pos
"""


async def _snapshot(db, tenant, subject, allowed, day):
    start, end, chapter = week(day)
    rows = await db.fetch(PROGRESS, tenant, allowed, subject, CHAPTER_TOPICS[chapter], start, day)
    if not rows:
        raise HTTPException(403, "Class relay unavailable for this account.")
    signals = rows[0]
    if not signals["permitted"]:
        raise HTTPException(403, "Class relay unavailable for this account.")
    published = min(3, sum(row["shared"] > 0 for row in rows))
    practiced = signals["practiced"]
    team = dict(published=published, writers=signals["writers"], readers=practiced is not None,
                practiced=practiced, complete=signals["writers"] and published == 3 and practiced == 3)
    keys = ("topic", "shared")
    if subject is not None:
        keys += ("own", "pending", "peers", "checked")
    result = dict(day=day, start=start, end=end, chapter=chapter, team=team,
                  topics=[{key: row[key] for key in keys} for row in rows])
    if subject is not None:
        result["mine"] = dict(published=sum(row["own"] for row in rows),
                              practiced=sum(row["checked"] for row in rows), guide=signals["guide"])
    return result


async def read(db, tenant, subject, allowed=None, today=None):
    """Caller supplies one repeatable-read transaction and server-side identity."""
    today = today or await db.fetchval(DAY)
    current = await _snapshot(db, tenant, subject, allowed, today)
    last = await _snapshot(db, tenant, None, allowed, current["start"] - timedelta(days=1))
    current["previous"] = {k: last[k] for k in ("start", "end", "chapter")}
    current["previous"]["complete"] = last["team"]["complete"]
    return current


# Query the selected topic directly. The general feed's newest-200 preview
# must not hide the only available classmate card in an older chapter.
DECK = MEMBERS + """
SELECT p.id::text AS id,p.topic,p.title,p.body,false AS starter,
       coalesce(i.saved,false) AS saved,coalesce(i.helpful,false) AS helpful
FROM school_community_posts p
JOIN members author ON author.learner_id=p.author_id
LEFT JOIN school_community_interactions i ON i.tenant_id=p.tenant_id
    AND i.learner_id=$3 AND i.item_id=p.id::text
LEFT JOIN LATERAL (
    SELECT due_on FROM school_card_checks c
    WHERE c.tenant_id=p.tenant_id AND c.learner_id=$3 AND c.card_id=p.id::text
      AND c.checked_on<=$5::date
    ORDER BY seq DESC LIMIT 1
) seen ON true
WHERE p.tenant_id=$1 AND p.kind='flashcard' AND p.state='published'
  AND p.created_at < (($5::date+1)::timestamp AT TIME ZONE 'Asia/Shanghai')
  AND p.topic=$4 AND p.author_id<>$3
  AND EXISTS (SELECT 1 FROM members WHERE learner_id=$3)
ORDER BY CASE WHEN seen.due_on<=$5 THEN 0 WHEN seen.due_on IS NULL THEN 1 ELSE 2 END,
         seen.due_on,p.featured DESC,p.created_at DESC,p.id
LIMIT 8
"""


async def cards(db, tenant, subject, topic, allowed=None, today=None):
    day = today or await db.fetchval(DAY)
    rows = []
    if CHAPTERS.get(topic) == week(day)[2]:
        rows = await db.fetch(DECK, tenant, allowed, subject, topic, day)
    if not rows:
        raise HTTPException(404, "No class cards for this topic this week.")
    return dict(kind="relay",topic=topic,reason="Weekly class relay",cards=[dict(r) for r in rows])
