"""Class-only, opt-in learning contributions. No generation or answer transport."""
from hashlib import sha256
import re
from typing import Literal
import unicodedata
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from learning_progress import SCORED_ATTEMPTS_SQL
import learning_links
import class_relay
from openai_responses import SensitiveText, ensure_deidentified, screen_local_names


SCHEMA = """
CREATE TABLE school_community_posts(
    tenant_id text NOT NULL, id uuid NOT NULL, author_id text NOT NULL,
    request_id uuid NOT NULL, content_key bytea NOT NULL,
    kind text NOT NULL CHECK(kind IN ('flashcard','solution','pitfall')),
    question_id text REFERENCES school_questions(id),
    title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
    body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
    topic text NOT NULL CHECK(length(topic)<=40),
    state text NOT NULL DEFAULT 'pending'
        CHECK(state IN ('pending','published','rejected','reported','removed','withdrawn')),
    featured boolean NOT NULL DEFAULT false,
    reviewer_id text, review_note text CHECK(length(review_note)<=200),
    revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
    created_at timestamptz NOT NULL DEFAULT now(), changed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,author_id,request_id),
    CHECK((kind='flashcard')=(question_id IS NULL)),
    CHECK(NOT featured OR state='published')
);
CREATE UNIQUE INDEX school_community_unique_live ON school_community_posts(tenant_id,author_id,content_key)
    WHERE state IN ('pending','published','reported');
CREATE INDEX school_community_feed ON school_community_posts(tenant_id,state,featured DESC,created_at DESC,id);
CREATE INDEX school_community_question ON school_community_posts(tenant_id,question_id,state);
CREATE TABLE school_community_interactions(
    tenant_id text NOT NULL, learner_id text NOT NULL, item_id text NOT NULL,
    post_id uuid, saved boolean NOT NULL DEFAULT false, helpful boolean NOT NULL DEFAULT false,
    reported integer CHECK(reported>0), changed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(tenant_id,learner_id,item_id),
    FOREIGN KEY(tenant_id,post_id) REFERENCES school_community_posts(tenant_id,id),
    CHECK(CASE WHEN post_id IS NULL THEN item_id ~ '^ch1-[0-9]{2}$' AND NOT helpful AND reported IS NULL
               ELSE item_id=post_id::text END)
);
CREATE INDEX school_community_votes ON school_community_interactions(tenant_id,post_id)
    WHERE helpful OR reported IS NOT NULL;
"""

GRANTS = """
GRANT SELECT,INSERT,UPDATE (state,featured,review_note,reviewer_id,revision,changed_at) ON school_community_posts TO school_api;
GRANT SELECT,INSERT,UPDATE (saved,helpful,reported,changed_at,helpful_since) ON school_community_interactions TO school_api;
"""

Kind = Literal["solution", "pitfall", "flashcard"]
QID = r"^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$"
CARD_LIMIT = 200
TOPIC_LIMIT = 12


class Contribution(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Kind
    question_id: str | None = Field(None, pattern=QID)
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=2000)
    topic: str = Field("", max_length=40)
    request_id: UUID
    parent_id: UUID | None = None
    reply_to: UUID | None = None


class QuestionRating(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    question_id: str = Field(pattern=QID)
    stars: int = Field(ge=1, le=5)


class Interaction(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: Literal["save", "helpful", "withdraw", "report"]
    active: bool


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action: Literal["approve", "feature", "unfeature", "reject", "remove"]
    reason: str | None = Field(None, max_length=200)
    revision: int | None = Field(None, strict=True, ge=1, le=2147483647)


# Plain text only. Detect identity fragments split across fields, and check again
# against the local class directory before making anything public.
_EXTRA_IDENTIFIERS = re.compile(
    r"@|(?:https?|ftp|file|javascript|data)\s*://|www\.|(?:[a-z0-9-]+\.)+(?:com|net|org|cn|edu|io|me|co|uk|info)\b|"
    r"(?:微信|手机号|电话号码|学号|身份证号|联系方式|联系我|加我|学生姓名)|"
    r"\b(?:whatsapp|wechat|telegram|discord|qq|call me|contact me)\b|"
    r"(?<!\d)(?:\+\d{1,3}[- \.]*)?\d{3}[- \.]\d{3,4}[- \.]\d{4}(?!\d)|"
    r"</?[a-z][a-z0-9]*\b[^>\n]*>", re.I)


def _screen(request, *fields):
    try:
        text = "\n".join(fields)
        ensure_deidentified(text)
        screen_local_names(text, getattr(request.app.state, "local_names", {}).values())
        normalized = unicodedata.normalize("NFKC", text)
        if _EXTRA_IDENTIFIERS.search(normalized) or _EXTRA_IDENTIFIERS.search(re.sub(r"\s+", "", normalized)):
            raise SensitiveText()
    except SensitiveText:
        raise HTTPException(422, "Remove names, contact details, account IDs, links and HTML.") from None


def _starter():
    from as_cards import BY_ID
    return BY_ID


async def _builtins(db, tenant_id, subject_id, *, saved_only=False):
    saved = {row["item_id"] for row in await db.fetch("""
        SELECT item_id FROM school_community_interactions
        WHERE tenant_id=$1 AND learner_id=$2 AND post_id IS NULL AND saved
    """,tenant_id,subject_id)}
    return [dict(id=key, kind="flashcard", question_id=None, title=x["front"], body=x["back"],
                 topic=x["topic"], starter=True, status="published", created_at=None, featured=False,
                 mine=False, saved=key in saved, helpful=False, helpful_count=0, reported=False, reason=None)
            for key,x in _starter().items() if not saved_only or key in saved]


# Apply the very same teacher-priority, validated AI and revocation checks as
# personal learning progress. The query never returns the score or the answer.
_ELIGIBLE = """
WITH eligible AS MATERIALIZED (
  SELECT DISTINCT question_id FROM (""" + SCORED_ATTEMPTS_SQL + """) scored
  WHERE score BETWEEN 0 AND max_marks
)
"""
_HAS_ACCESS = "(p.question_id IS NULL OR p.question_id IN (SELECT question_id FROM eligible))"
# A reply is only as visible as its original post. This also covers an
# already published reply while a report on the original is under review.
_THREAD_ROOT = """FROM school_community_posts root
    WHERE root.tenant_id=p.tenant_id AND root.id=p.reply_to AND root.question_id=p.question_id
      AND root.reply_to IS NULL AND root.state='published'"""
_THREAD_VISIBLE = "(p.reply_to IS NULL OR EXISTS (SELECT " + _THREAD_ROOT + "))"
_PUBLIC = "p.state='published' AND " + _HAS_ACCESS + " AND " + _THREAD_VISIBLE
_REPLY_FIELDS = "p.reply_to::text AS reply_to,(SELECT root.title " + _THREAD_ROOT + ") AS reply_title"

_FIELDS = """
SELECT p.id::text AS id,p.kind,p.question_id,p.title,p.body,p.topic,
       """ + _REPLY_FIELDS + """,
       CASE WHEN p.author_id=$2 THEN p.created_at END AS created_at,
       CASE WHEN p.state='reported' THEN 'pending' ELSE p.state END AS status,
       p.featured,p.revision,false AS starter,
       (p.author_id=$2) AS mine,coalesce(i.saved,false) AS saved,
       coalesce(i.helpful,false) AS helpful,i.reported IS NOT NULL AS reported,
       CASE WHEN p.author_id=$2 THEN p.review_note END AS reason,
       (SELECT count(*) FROM school_community_interactions v
          WHERE v.tenant_id=p.tenant_id AND v.post_id=p.id AND v.helpful) AS helpful_count
"""
_FROM = """
 FROM school_community_posts p
 LEFT JOIN school_community_interactions i ON i.tenant_id=p.tenant_id AND i.learner_id=$2 AND i.item_id=p.id::text
 WHERE p.tenant_id=$1
"""


# The preview is bounded, but publishing a new card must never displace a
# classmate's scheduled review. Re-check the current publication state even
# for past receipts. Every projection below uses the same statement snapshot.
SHARED_CARDS_SQL = """
WITH recent AS (
  SELECT p.id
  FROM school_community_posts p
  LEFT JOIN school_community_interactions i ON i.tenant_id=p.tenant_id
    AND i.learner_id=$2 AND i.item_id=p.id::text
  WHERE p.tenant_id=$1 AND p.kind='flashcard' AND p.state='published'
  ORDER BY coalesce(i.saved,false) DESC,p.featured DESC,p.created_at DESC,p.id
  LIMIT $3
), latest_check AS (
  SELECT DISTINCT ON (card_id) card_id,due_on FROM school_card_checks
  WHERE tenant_id=$1 AND learner_id=$2 ORDER BY card_id,seq DESC
), eligible AS (
  SELECT id FROM recent
  UNION
  SELECT p.id FROM school_community_posts p
  JOIN latest_check c ON c.card_id=p.id::text
  WHERE p.tenant_id=$1 AND p.kind='flashcard' AND p.state='published' AND c.due_on<=$4::date
)
"""


async def fetch_cards(db, tenant_id, subject_id, *, saved_only=False, today=None):
    """Built-ins plus 200 recent/prioritized class cards and any older due ones."""
    cards = await _builtins(db, tenant_id, subject_id,saved_only=saved_only)
    if today is None:
        today=await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    items = await db.fetch(SHARED_CARDS_SQL + _FIELDS + _FROM + """
        AND p.id IN (SELECT id FROM eligible) AND (NOT $5::boolean OR i.saved)
        ORDER BY coalesce(i.saved,false) DESC,p.featured DESC,p.created_at DESC,p.id
    """, tenant_id,subject_id,CARD_LIMIT,today,saved_only)
    return cards + [dict(item) for item in items]


async def lock_card(db, tenant_id, card_id):
    """Check a single practice target, independent of the deck's display limit."""
    if card_id in _starter():
        return True
    try:
        pid = UUID(card_id)
    except ValueError:
        return False
    # Receipts store text keys. An alternate spelling must not earn a second award.
    if str(pid) != card_id:
        return False
    # Keep the publication visible until the caller commits its practice event.
    return bool(await db.fetchval("""SELECT 1 FROM school_community_posts
        WHERE tenant_id=$1 AND id=$2 AND kind='flashcard' AND state='published'
        FOR SHARE""", tenant_id, pid))


async def _summary(db, tenant, subject):
    # Compute reputation from live, moderated content. Withdrawing or removing
    # a post reverses its awards. One peer has at most one vote per post.
    row = await db.fetchrow(_ELIGIBLE + """
        , my_posts AS (
          SELECT p.id,p.featured,count(v.learner_id) AS votes
          FROM school_community_posts p LEFT JOIN school_community_interactions v
            ON v.tenant_id=p.tenant_id AND v.post_id=p.id AND v.helpful AND v.learner_id<>p.author_id
          WHERE p.tenant_id=$1 AND p.author_id=$2 AND p.state='published' AND """ + _THREAD_VISIBLE + """
          GROUP BY p.id,p.featured
        )
        SELECT count(*) AS published, count(*) FILTER (WHERE featured) AS featured_count,
            coalesce(sum(votes),0)::int AS helpful_received,
            coalesce(sum(10+20*featured::int+2*least(votes,5)),0)::int AS reputation,
            (SELECT count(*) FROM school_community_interactions i
             LEFT JOIN school_community_posts p ON p.id=i.post_id AND p.tenant_id=i.tenant_id
             WHERE i.tenant_id=$1 AND i.learner_id=$2 AND i.saved AND
               ((i.post_id IS NULL AND i.item_id=ANY($3::text[])) OR (""" + _PUBLIC + """))
            ) AS saved_count
        FROM my_posts
    """, tenant,subject,list(_starter()))
    return dict(row)


async def _contributions(db, tenant, subject):
    """Private milestones. Suppress small cohorts before any results leave SQL."""
    # Each signal spans all the author's live work. Per-post numbers or a
    # combined audience size would allow small-group comparisons by subtraction.
    # v0.32 legacy first-chapter contribution goal. Cross-chapter coverage
    # has a separate projection in card_studio.
    from starter_cards import CARDS
    topics = list(dict.fromkeys(card["topic"] for card in CARDS))
    row = await db.fetchrow("""
        WITH mine AS MATERIALIZED (
            SELECT id,kind,topic,state FROM school_community_posts p
            WHERE tenant_id=$1 AND author_id=$2 AND state<>'withdrawn' AND """ + _THREAD_VISIBLE + """
        ), live AS (
            SELECT id,kind FROM mine WHERE state='published'
        )
        SELECT
            ARRAY(SELECT DISTINCT topic FROM mine WHERE kind='flashcard'
                  AND state='published' AND topic=ANY($3::text[])) AS topics,
            ARRAY(SELECT DISTINCT topic FROM mine WHERE kind='flashcard'
                  AND state IN ('pending','reported') AND topic=ANY($3::text[])) AS pending_topics,
            (SELECT count(*) FROM mine WHERE state IN ('rejected','removed')) AS returned,
            (SELECT count(DISTINCT i.learner_id)>=3 FROM live
             JOIN school_community_interactions i ON i.post_id=live.id
             WHERE i.tenant_id=$1 AND i.learner_id<>$2 AND i.saved) AS saved_by_class,
            (SELECT count(DISTINCT c.learner_id)>=3 FROM live
             JOIN school_card_checks c ON c.card_id=live.id::text
             WHERE live.kind='flashcard' AND c.tenant_id=$1 AND c.learner_id<>$2) AS practiced_by_class
    """,tenant,subject,topics)
    # A revision badge follows the currently published work. A withdrawal
    # followed by a fresh submission is not feedback from a teacher.
    if await db.fetchval("""SELECT EXISTS(
            SELECT FROM school_community_posts p JOIN school_community_posts old
              ON (old.tenant_id,old.author_id,old.id)=(p.tenant_id,p.author_id,p.parent_id)
            WHERE p.tenant_id=$1 AND p.author_id=$2 AND p.state='published'
              AND old.state IN ('rejected','removed') AND """ + _THREAD_VISIBLE + ")",tenant,subject):
        row = dict(row,revised_published=True)
    return dict(row,topics=[t for t in topics if t in row["topics"]],
                pending_topics=[t for t in topics if t in row["pending_topics"] and t not in row["topics"]])


async def _card_retention(db, tenant, subject, allowed=None):
    """Return one private milestone across all the author's live flashcards."""
    # checked_on is the server's Shanghai day. A success strictly after the
    # latest miss implies the first check that day was a success. Any later
    # miss resets this card, even when followed by a same-day retry. Without
    # a prior miss the comparison is NULL, so easy first attempts don't count.
    earned = await db.fetchval("""
        WITH members AS (
            SELECT learner_id FROM school_revision_profiles WHERE tenant_id=$1
            UNION
            SELECT subject_id FROM school_tokens
            WHERE tenant_id=$1 AND role='student' AND expires_at>now()
        ), qualified AS (
            SELECT c.learner_id,c.card_id
            FROM school_community_posts p
            JOIN school_card_checks c ON c.tenant_id=p.tenant_id AND c.card_id=p.id::text
            JOIN members m ON m.learner_id=c.learner_id
            LEFT JOIN school_accounts a ON a.tenant_id=c.tenant_id AND a.learner_id=c.learner_id
            WHERE p.tenant_id=$1 AND p.author_id=$2 AND p.kind='flashcard' AND p.state='published'
              AND c.learner_id<>$2 AND a.active IS NOT FALSE
              AND ($3::text[] IS NULL OR c.learner_id=ANY($3))
              AND c.checked_on<=(current_timestamp AT TIME ZONE 'Asia/Shanghai')::date
            GROUP BY c.learner_id,c.card_id
            HAVING max(c.checked_on) FILTER (WHERE c.stage>0)
                 > max(c.checked_on) FILTER (WHERE c.stage=0)
        )
        SELECT count(DISTINCT learner_id)>=3 FROM qualified
    """,tenant,subject,allowed)
    return dict(earned=earned)


async def _by_topic(db, tenant, subject, topic, count_only):
    """A short, live selection, with identical eligibility for badges and reading.

    A self-supplied tag cannot move a solution to a different topic or disclose
    an ungraded question. Only a flashcard's own topic is authoritative.
    """
    ids = learning_links.LINKS.get(topic)
    if ids is None:
        raise HTTPException(422, "Choose a topic from the map.")
    params = tenant, subject, topic, list(ids), TOPIC_LIMIT
    clause = _FROM + " AND " + _PUBLIC + """
        AND ((p.kind='flashcard' AND p.topic=$3)
             OR (p.kind IN ('pitfall','solution') AND p.question_id=ANY($4::text[])))
    """
    if count_only:
        # The challenge should not prefetch the contents of a post or a list
        # of paper IDs. Count only the items that the student can open.
        count = await db.fetchval(_ELIGIBLE + "SELECT count(*) FROM (SELECT 1" +
                                  clause + " LIMIT $5) visible", *params)
        return dict(topic=topic,total=count)
    rows = await db.fetch(_ELIGIBLE + _FIELDS + clause + """
        ORDER BY p.featured DESC,p.created_at DESC,p.id LIMIT $5
    """, *params)
    return dict(topic=topic,total=len(rows),items=[dict(row) for row in rows])


_OPEN_RETURN = """p.state IN ('rejected','removed') AND NOT EXISTS (
    SELECT FROM school_community_posts r WHERE r.tenant_id=p.tenant_id AND r.parent_id=p.id)"""


async def _revision_info(db, tenant, items, *, owner):
    """Bulk comparison for author history or the moderator only, never the class.

    Use the immediate parent even on a third or later submission. There is no
    join to drafts in moderation, nor any need to replicate the original text.
    """
    if not items:
        return
    by_id = {i["id"]:i for i in items}
    rows = await db.fetch("""
        SELECT p.id::text AS id, old.title,old.body,old.topic,old.review_note AS reason,
               child.id IS NOT NULL AS has_revision
          FROM school_community_posts p
          LEFT JOIN school_community_posts old
            ON (old.tenant_id,old.author_id,old.id)=(p.tenant_id,p.author_id,p.parent_id)
          LEFT JOIN school_community_posts child
            ON (child.tenant_id,child.author_id,child.parent_id)=(p.tenant_id,p.author_id,p.id)
         WHERE p.tenant_id=$1 AND p.id=ANY($2::uuid[]) AND ($3::text IS NULL OR p.author_id=$3)
           AND (old.id IS NOT NULL OR child.id IS NOT NULL)
    """,tenant,[UUID(i) for i in by_id],owner)
    for r in rows:
        item = by_id[r["id"]]
        if r["title"] is not None:
            item["previous"] = {k:r[k] for k in ("title","body","topic","reason")}
        if r["has_revision"]:
            item["has_revision"] = True
    if owner is not None:
        # The author can resume the latest saved edit from the feedback itself.
        # Several saved copies may exist after a two-window conflict.
        candidates = [UUID(i["id"]) for i in items if i["kind"]=="flashcard"
                      and i["status"] in ("rejected","removed","withdrawn")
                      and not i.get("has_revision")]
        if candidates:
            for draft in await db.fetch("""
                SELECT DISTINCT ON (parent_id) parent_id::text AS source,draft_id::text AS draft
                FROM school_card_drafts
                WHERE tenant_id=$1 AND learner_id=$2 AND state='active' AND parent_id=ANY($3::uuid[])
                ORDER BY parent_id,updated_at DESC,draft_id
            """,tenant,owner,candidates):
                by_id[draft["source"]]["draft_id"] = draft["draft"]


async def _rating(db, tenant, subject, question_id):
    # The existing scored-attempt projection handles teacher overrides and
    # revoked AI consent. Count each still-eligible learner once, even after
    # several attempts. A locked viewer cannot see whether anyone has voted.
    row = await db.fetchrow("""
        WITH qualified AS MATERIALIZED (
            SELECT DISTINCT learner_id FROM (""" + SCORED_ATTEMPTS_SQL + """) scored
            WHERE question_id=$3 AND score BETWEEN 0 AND max_marks
        )
        SELECT max(r.stars) FILTER (WHERE r.learner_id=$4) AS mine,
               count(*) AS count, avg(r.stars)::double precision AS average
        FROM school_question_ratings r JOIN qualified USING (learner_id)
        WHERE r.tenant_id=$1 AND r.question_id=$3
        HAVING EXISTS (SELECT FROM qualified WHERE learner_id=$4)
    """, tenant, None, question_id, subject)
    return dict(row) if row else None


async def _rate(db, tenant, subject, rating):
    changed = await db.fetchval(_ELIGIBLE + """
        INSERT INTO school_question_ratings AS r(tenant_id,learner_id,question_id,stars)
        SELECT $1,$2,question_id,$4 FROM eligible WHERE question_id=$3
        ON CONFLICT (tenant_id,learner_id,question_id) DO UPDATE
        SET stars=EXCLUDED.stars,changed_at=clock_timestamp()
        WHERE r.stars IS DISTINCT FROM EXCLUDED.stars
        RETURNING true
    """, tenant, subject, rating.question_id, rating.stars)
    result = await _rating(db, tenant, subject, rating.question_id)
    if result is None:
        raise HTTPException(403, "Get a valid mark on this question first.")
    if changed:
        await _alert(db, tenant, subject, public=True)
    return result


async def _page(db, tenant, subject, view, kind, qid, offset, limit):
    params = tenant,subject,kind,qid
    first = []
    if view=="saved" and not qid and kind in (None,"flashcard"):
        first = await _builtins(db, tenant, subject,saved_only=True)
    where = {"mine":"p.author_id=$2","saved":_PUBLIC+" AND i.saved","feed":_PUBLIC,
             "returned":"p.author_id=$2 AND p.state IN ('rejected','removed')"}[view]
    if view in ("mine","returned"):
        # A private history entry must not expose another author's title
        # after the original disappears or the viewer loses eligibility.
        where += " AND " + _THREAD_VISIBLE + " AND (p.reply_to IS NULL OR " + _HAS_ACCESS + ")"
    clause = _FROM + """
       AND ($3::text IS NULL OR p.kind=$3)
       AND ($4::text IS NULL OR p.question_id=$4) AND """ + where
    total = len(first) + await db.fetchval(_ELIGIBLE+"SELECT count(*)"+clause,*params)
    items = first[offset:offset+limit]
    if len(items)<limit and total>max(offset,len(first)):
        order = {"mine":"p.created_at DESC,p.id","returned":"("+_OPEN_RETURN+") DESC,p.changed_at DESC,p.id"}.get(
            view,"p.featured DESC,p.created_at DESC,p.id")
        rows = await db.fetch(_ELIGIBLE + _FIELDS + clause + " ORDER BY "+order+" OFFSET $5 LIMIT $6",
                              *params,max(0,offset-len(first)),limit-len(items))
        items.extend(dict(row) for row in rows)
    page = dict(items=items,total=total,**await _summary(db,tenant,subject))
    if qid:
        page["rating"] = await _rating(db, tenant, subject, qid)
    if view in ("mine","returned"):
        await _revision_info(db,tenant,items,owner=subject)
        page["revision_task_count"] = await db.fetchval(_ELIGIBLE +
            "SELECT count(*) FROM school_community_posts p WHERE p.tenant_id=$1 AND p.author_id=$2 AND "
            + _OPEN_RETURN + " AND " + _THREAD_VISIBLE + " AND (p.reply_to IS NULL OR " + _HAS_ACCESS + ")",
            tenant,subject)
    return page

def _not_found():
    return HTTPException(404, "Post unavailable.")


async def _alert(db,tenant,author,*,public):
    # A public availability change refreshes the class. A private submission
    # or reply wakes only its author and teachers. NOTIFY runs on commit.
    from student_presence import scope_id
    room=sha256(tenant.encode()).hexdigest()
    target="c"+room if public else room+":"+scope_id(tenant,author)
    await db.execute("SELECT pg_notify('school_community_changed',$1)",target)


def _compact(value):
    return "".join(unicodedata.normalize("NFKC", value).casefold().split())


def _card_quality(title, body):
    front, back = _compact(title), _compact(body)
    if not front or not back or front == back:
        raise HTTPException(422, "Put a question on the front and an explanation on the back.")
    if any(_compact(c["front"]) == front and _compact(c["back"]) == back
           for c in _starter().values()):
        raise HTTPException(422, "This matches a built-in card. Try an original example in your own words.")


async def _receipt(db, tenant, subject, x):
    row = await db.fetchrow("""
        SELECT id,state FROM school_community_posts
        WHERE tenant_id=$1 AND author_id=$2 AND request_id=$3 AND kind=$4
          AND question_id IS NOT DISTINCT FROM $5 AND title=$6 AND body=$7 AND topic=$8
          AND parent_id IS NOT DISTINCT FROM $9 AND reply_to IS NOT DISTINCT FROM $10
    """,tenant,subject,x.request_id,x.kind,x.question_id,x.title,x.body,x.topic,x.parent_id,x.reply_to)
    if not row:
        raise HTTPException(409, "Already submitted. Check My contributions.")
    return dict(ok=True,id=str(row["id"]),status="pending" if row["state"]=="reported" else row["state"])


async def _revision_source(db,tenant,subject,parent_id,kind,question_id):
    # Serialise a direct submit, a draft send and a withdrawal on one parent.
    # The unique index also protects inserts outside this application.
    row = await db.fetchrow("""SELECT state,kind,question_id,title,body,reply_to FROM school_community_posts
        WHERE tenant_id=$1 AND author_id=$2 AND id=$3 FOR UPDATE""",tenant,subject,parent_id)
    if not row:
        raise _not_found()
    if row["state"] not in ("rejected","removed","withdrawn"):
        raise HTTPException(409, "This version cannot be edited. Check My posts.")
    if row["kind"]!=kind or row["question_id"]!=question_id:
        raise HTTPException(422, "Keep the original post type and exam question.")
    return row


async def _reply_target(db, tenant, question_id, reply_to):
    # Hold the approved original through commit, including when a teacher
    # approves a reply concurrently with a withdrawal or report.
    return await db.fetchval("""
        SELECT true FROM school_community_posts
        WHERE tenant_id=$1 AND question_id=$2 AND id=$3
          AND reply_to IS NULL AND state='published' FOR SHARE
    """, tenant, question_id, reply_to)


async def _submit(db, tenant, subject, x, *, allow_replay=True):
    if (x.kind=="flashcard") != (x.question_id is None):
        raise HTTPException(422, "Submit flashcards separately. Solutions and common mistakes need a linked question.")
    if x.kind=="flashcard":
        if x.reply_to:
            raise HTTPException(422, "Only question discussions support replies.")
        _card_quality(x.title,x.body)
    if x.parent_id:
        old = await _revision_source(db,tenant,subject,x.parent_id,x.kind,x.question_id)
        if x.reply_to and x.reply_to != old["reply_to"]:
            raise HTTPException(422, "Keep your reply in the original discussion.")
        if old["reply_to"]:
            x = x.model_copy(update={"reply_to":old["reply_to"]})
        if (_compact(old["title"]),_compact(old["body"])) == (_compact(x.title),_compact(x.body)):
            raise HTTPException(422, "Edit the title or body. A topic, spacing or case change alone does not count.")
    if x.question_id and not await db.fetchval(
            _ELIGIBLE + "SELECT 1 FROM eligible WHERE question_id=$3",tenant,subject,x.question_id):
        raise HTTPException(403, "Get a valid mark on this question first.")
    if x.reply_to and not await _reply_target(db,tenant,x.question_id,x.reply_to):
        raise _not_found()
    # Tags and whitespace changes don't earn duplicate points.
    key = "\0".join((x.kind,x.question_id or "",x.title,x.body))
    digest = sha256("".join(unicodedata.normalize("NFKC",key).casefold().split()).encode()).digest()
    result = await db.fetchrow("""
        INSERT INTO school_community_posts(tenant_id,id,author_id,request_id,content_key,
                                            kind,question_id,title,body,topic,parent_id,reply_to)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT DO NOTHING RETURNING id,state
    """,tenant,uuid4(),subject,x.request_id,digest,x.kind,x.question_id,x.title,x.body,x.topic,x.parent_id,x.reply_to)
    if not result:
        if not allow_replay:
            raise HTTPException(409, "Already submitted. Check My contributions.")
        return await _receipt(db,tenant,subject,x)
    await _alert(db,tenant,subject,public=False)
    return dict(ok=True,id=str(result["id"]),status="pending" if result["state"]=="reported" else result["state"])


async def _toggle(db, tenant, subject, key, post, action, active):
    if action=="helpful":
        await db.execute("""
            INSERT INTO school_community_interactions AS old
                (tenant_id,learner_id,item_id,post_id,helpful,helpful_since)
            VALUES($1,$2,$3,$4,$5,CASE WHEN $5 THEN clock_timestamp() END)
            ON CONFLICT(tenant_id,learner_id,item_id) DO UPDATE
              SET helpful=EXCLUDED.helpful,helpful_since=EXCLUDED.helpful_since,changed_at=now()
              WHERE old.helpful IS DISTINCT FROM EXCLUDED.helpful
        """,tenant,subject,key,post,active)
        return
    await db.execute("""
        INSERT INTO school_community_interactions(tenant_id,learner_id,item_id,post_id,saved)
        VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(tenant_id,learner_id,item_id) DO UPDATE
          SET saved=EXCLUDED.saved,changed_at=now()
    """,tenant,subject,key,post,active)


async def _interact(db, tenant, subject, item, x):
    if x.action in ("report","withdraw") and not x.active:
        raise HTTPException(422, "This action cannot be undone.")
    if item in _starter():
        if x.action!="save":
            raise HTTPException(422, "Built-in cards can only be saved.")
        await _toggle(db,tenant,subject,item,None,x.action,x.active)
        return
    try:
        pid = UUID(item)
    except ValueError:
        raise _not_found() from None
    # All mutations lock the post first, including teacher actions. A stale
    # reaction cannot make content visible again or award points after removal.
    row = await db.fetchrow("""SELECT state,revision,question_id,author_id,reply_to FROM school_community_posts
        WHERE tenant_id=$1 AND id=$2 FOR UPDATE""",tenant,pid)
    if row is None:
        raise _not_found()
    mine = row["author_id"] == subject
    if x.action=="withdraw":
        if not mine:
            raise _not_found()
        if row["state"] in ("removed","rejected") and await db.fetchval("""
               SELECT EXISTS (SELECT FROM school_community_posts
               WHERE tenant_id=$1 AND author_id=$2 AND parent_id=$3)
            """,tenant,subject,pid):
            raise HTTPException(409, "Withdraw the latest version instead.")
        if row["state"]!="withdrawn":
            await db.execute("""UPDATE school_community_posts SET state='withdrawn',featured=false,
               revision=revision+1,changed_at=now() WHERE tenant_id=$1 AND id=$2""",tenant,pid)
            await _alert(db,tenant,subject,public=row["state"]=="published")
        return
    if row["reply_to"] and not await _reply_target(db,tenant,row["question_id"],row["reply_to"]):
        raise _not_found()
    if row["state"]!="published":
        if x.action=="report" and row["state"]=="reported" and await db.fetchval("""
            SELECT 1 FROM school_community_interactions WHERE tenant_id=$1 AND learner_id=$2
            AND post_id=$3 AND reported=$4
        """,tenant,subject,pid,row["revision"]):
            return
        raise _not_found()
    if row["question_id"] and not await db.fetchval(
            _ELIGIBLE + "SELECT 1 FROM eligible WHERE question_id=$3",tenant,subject,row["question_id"]):
        raise _not_found()
    if mine and x.action!="save":
        raise HTTPException(403, "You can withdraw your own post but cannot vote on it or report it.")
    if x.action!="report":
        await _toggle(db,tenant,subject,str(pid),pid,x.action,x.active)
        return
    # A report is a one-shot per reader. Record the review round, so a past
    # report is never counted against a subsequent teacher decision.
    accepted = await db.fetchval("""
        INSERT INTO school_community_interactions AS i(tenant_id,learner_id,item_id,post_id,reported)
        VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(tenant_id,learner_id,item_id) DO UPDATE SET reported=EXCLUDED.reported,changed_at=now()
        WHERE i.reported IS NULL RETURNING true
    """,tenant,subject,str(pid),pid,row["revision"]+1)
    if accepted:
        await db.execute("""UPDATE school_community_posts SET state='reported',featured=false,
              revision=revision+1,changed_at=now() WHERE tenant_id=$1 AND id=$2""",tenant,pid)
        await _alert(db,tenant,row["author_id"],public=True)


_VIEWS = {"pending":["pending"], "reported":["reported"], "published":["published"],
          "archived":["rejected","removed","withdrawn"]}


async def _moderation_page(db,tenant,view,offset,limit):
    states = _VIEWS[view]
    counts = await db.fetchrow("""
        SELECT count(*) FILTER(WHERE state=ANY($2::text[])) AS total,
               count(*) FILTER(WHERE state='pending') AS pending_count,
               count(*) FILTER(WHERE state='reported') AS reported_count
        FROM school_community_posts WHERE tenant_id=$1
    """,tenant,states)
    items = await db.fetch("""
        SELECT p.id::text AS id,p.kind,p.question_id,p.title,p.body,p.topic,p.created_at,
               """ + _REPLY_FIELDS + """,
               CASE WHEN p.state='reported' THEN 'pending' ELSE p.state END AS status,
               p.featured,p.revision,false AS starter,false AS mine,false AS saved,
               false AS helpful,p.state='reported' AS reported,p.review_note AS reason,
               count(i.learner_id) FILTER(WHERE i.helpful) AS helpful_count,
               count(i.learner_id) FILTER(WHERE p.state='reported' AND i.reported=p.revision) AS report_count
        FROM school_community_posts p LEFT JOIN school_community_interactions i
          ON i.tenant_id=p.tenant_id AND i.post_id=p.id AND (i.helpful OR i.reported IS NOT NULL)
        WHERE p.tenant_id=$1 AND p.state=ANY($2::text[])
        GROUP BY p.tenant_id,p.id ORDER BY p.changed_at DESC,p.id OFFSET $3 LIMIT $4
    """,tenant,states,offset,limit)
    result = [dict(item) for item in items]
    await _revision_info(db,tenant,result,owner=None)
    return dict(items=result,**dict(counts))


async def _moderate(request,db,tenant,reviewer,pid,x):
    row = await db.fetchrow("""SELECT state,revision,featured,title,body,topic,author_id,question_id,reply_to
                            FROM school_community_posts
                            WHERE tenant_id=$1 AND id=$2 FOR UPDATE""",tenant,pid)
    if not row:
        raise _not_found()
    sources, target, feature = {
        "approve": (("pending","reported"),"published",False),
        "feature": (("published",),"published",True),
        "unfeature": (("published",),"published",False),
        "reject": (("pending",),"rejected",False),
        "remove": (("published","reported"),"removed",False),
    }[x.action]
    if row["state"] not in sources or x.revision is not None and x.revision!=row["revision"]:
        raise HTTPException(409, "Review status changed. Check the latest queue.")
    reason = x.reason or None
    if target=="published":
        if row["reply_to"] and not await _reply_target(db,tenant,row["question_id"],row["reply_to"]):
            raise HTTPException(409, "The original comment is no longer visible.")
        _screen(request,row["title"],row["body"],row["topic"])
        reason = None
    elif reason:
        _screen(request,reason)
    if row["state"]==target and feature==row["featured"]:
        return
    await db.execute("""UPDATE school_community_posts SET state=$3,featured=$4,
         review_note=$5,reviewer_id=$6,revision=revision+1,changed_at=now()
         WHERE tenant_id=$1 AND id=$2""",tenant,pid,target,feature,reason,reviewer)
    await _alert(db,tenant,row["author_id"],public="published" in (target,row["state"]))


def routes(student, teacher, budget):
    router = APIRouter()

    async def relay(request, who, subject):
        await budget(request, who, "class-relay", 90)
        state = request.app.state
        tenant = who["tenant_id"]
        allowed = class_relay.roster(state, tenant)
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read", readonly=True):
            return await class_relay.read(db, tenant, subject, allowed)

    @router.get("/v1/community/relay")
    async def student_relay(request:Request, who=Depends(student)):
        return await relay(request, who, who["subject_id"])

    @router.get("/v1/teacher/community/relay")
    async def teacher_relay(request:Request, who=Depends(teacher)):
        return await relay(request, who, None)

    @router.get("/v1/community")
    async def browse(request:Request, who=Depends(student),
                     view:Literal["feed","mine","saved","returned"]="feed",kind:Kind | None=None,
                     question_id:str | None=Query(None,pattern=QID),
                     offset:int=Query(0,ge=0,le=1_000_000),limit:int=Query(30,ge=1,le=100)):
        await budget(request,who,"community_read",120)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _page(db,who["tenant_id"],who["subject_id"],view,kind,question_id,offset,limit)

    @router.get("/v1/community/by-topic")
    async def by_topic(request:Request, topic:str=Query(min_length=1,max_length=40),
                       count_only:bool=False, who=Depends(student)):
        await budget(request,who,"community_read",120)
        async with request.app.state.pool.acquire() as db:
            return await _by_topic(db,who["tenant_id"],who["subject_id"],topic,count_only)

    @router.get("/v1/community/active-cards")
    async def available(request:Request, ids:list[UUID]=Query(min_length=1,max_length=48),
                        who=Depends(student)):
        await budget(request,who,"community_visible",90)
        count=await request.app.state.pool.fetchval("""SELECT count(*) FROM school_community_posts
            WHERE tenant_id=$1 AND id=ANY($2::uuid[]) AND kind='flashcard' AND state='published'""",
            who["tenant_id"],ids)
        return dict(available=count==len(set(ids)))

    @router.get("/v1/community/creator")
    async def creator(request:Request, who=Depends(student)):
        import card_studio
        await budget(request,who,"community_creator",45)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await card_studio.read(db,who)

    @router.get("/v1/community/card-retention")
    async def card_retention(request:Request, who=Depends(student)):
        await budget(request,who,"community_read",120)
        state = request.app.state
        tenant = who["tenant_id"]
        allowed = class_relay.roster(state, tenant)
        async with state.pool.acquire() as db:
            return await _card_retention(db,tenant,who["subject_id"],allowed)

    @router.get("/v1/community/contributions")
    async def contributions(request:Request, who=Depends(student)):
        await budget(request,who,"community_read",120)
        async with request.app.state.pool.acquire() as db:
            return await _contributions(db,who["tenant_id"],who["subject_id"])

    @router.post("/v1/community")
    async def submit(request:Request, body:Contribution,who=Depends(student)):
        await budget(request,who,"community_post",12)
        _screen(request,body.title,body.body,body.topic)
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _submit(db,who["tenant_id"],who["subject_id"],body)

    @router.post("/v1/community/rating")
    async def rate(request:Request, body:QuestionRating, who=Depends(student)):
        await budget(request,who,"community_actions",80)
        if request.query_params:
            raise HTTPException(422, "Send the question and stars in the request body only.")
        async with request.app.state.pool.acquire() as db, db.transaction():
            return await _rate(db,who["tenant_id"],who["subject_id"],body)

    @router.put("/v1/community/{item}/action")
    async def react(item:str,request:Request,body:Interaction,who=Depends(student)):
        await budget(request,who,"community_actions",80)
        async with request.app.state.pool.acquire() as db, db.transaction():
            await _interact(db,who["tenant_id"],who["subject_id"],item,body)
        return {"ok":True}

    @router.get("/v1/teacher/community")
    async def pending(request:Request,who=Depends(teacher),
                      view:Literal["pending","published","reported","archived"]="pending",
                      offset:int=Query(0,ge=0,le=1_000_000),limit:int=Query(30,ge=1,le=100)):
        await budget(request,who,"moderation_read",120)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _moderation_page(db,who["tenant_id"],view,offset,limit)

    @router.put("/v1/teacher/community/{pid}")
    async def moderate(pid:UUID,request:Request,body:Review,who=Depends(teacher)):
        await budget(request,who,"moderation_actions",100)
        async with request.app.state.pool.acquire() as db, db.transaction():
            await _moderate(request,db,who["tenant_id"],who["subject_id"],pid,body)
        return {"ok":True}
    return router
