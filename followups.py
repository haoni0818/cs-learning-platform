"""Teacher-assigned bank questions, independent of each learner's practice set."""
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from learning_progress import SCORED_ATTEMPTS_SQL
from student_accounts import account_slot
import learning_links


# Keep the student label consistent across Today, Homework and the paper.
# A label is not a teacher instruction. Mixed questions keep their chapter.
def _single_topics():
    linked = {}
    for topic, question in learning_links.FOCUS:
        linked.setdefault(question, set()).add(topic)
    return {qid: next(iter(topics)) for qid, topics in linked.items() if len(topics) == 1}


_SINGLE_TOPIC = _single_topics()


SCHEMA = """
CREATE TABLE school_followups (
    tenant_id text NOT NULL, teacher_id text NOT NULL, learner_id text NOT NULL,
    question_id text NOT NULL REFERENCES school_questions(id),
    id uuid NOT NULL, request_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    cancelled_at timestamptz CHECK (cancelled_at>=created_at),
    PRIMARY KEY (tenant_id,id,learner_id),
    UNIQUE (tenant_id,teacher_id,request_id,learner_id),
    FOREIGN KEY (tenant_id,learner_id) REFERENCES school_revision_profiles(tenant_id,learner_id)
);
CREATE INDEX school_followup_history ON school_followups(tenant_id,learner_id,question_id,created_at,id);
CREATE FUNCTION school_followup_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    -- Wake only this learner and teachers of this class, after commit. Clients
    -- still have to re-authorize to load any part of a student's assignment.
    PERFORM pg_notify('school_attempt_changed',
        encode(sha256(convert_to(NEW.tenant_id, 'UTF8')), 'hex') || ':' ||
        encode(sha256(convert_to(NEW.tenant_id || '/' || NEW.learner_id, 'UTF8')), 'hex'));
    RETURN NULL;
END
$$;
CREATE TRIGGER school_followup_change AFTER INSERT OR UPDATE OF cancelled_at ON school_followups
    FOR EACH ROW EXECUTE FUNCTION school_followup_changed();
"""
GRANTS = "GRANT SELECT, INSERT, UPDATE (cancelled_at) ON school_followups TO school_api;"


class Assignment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question_id: str = Field(pattern=r"^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$")
    focus_topic: str | None = Field(default=None, min_length=1, max_length=70)
    verify_topic: str | None = Field(default=None, min_length=1, max_length=70)
    views: list[Annotated[str, Field(min_length=1,max_length=70)]] = Field(min_length=1,max_length=500)
    request_id: UUID

    @field_validator("views")
    @classmethod
    def unique_views(cls, views):
        if len(set(views))!=len(views):
            raise ValueError("Select each student once.")
        return views


# Bound the interval *before* filtering by issuer. A later batch from another
# teacher also closes this one. Revoking an AI grade cannot reopen old batches.
# Use submission time throughout, so late grading stays with the original work.
READ_SQL = """
WITH batches AS (
    SELECT f.*, lead(created_at) OVER (
        PARTITION BY learner_id,question_id ORDER BY created_at,id
    ) AS next_at
    FROM school_followups f
    WHERE tenant_id=$1 AND learner_id=ANY($3::text[])
      AND ($4::text IS NULL OR question_id=$4)
), scored AS (
    SELECT id, learner_id, question_id, created_at,
           CASE WHEN score BETWEEN 0 AND max_marks THEN score END AS mark
    FROM (""" + SCORED_ATTEMPTS_SQL + """) a
    WHERE learner_id=ANY($3::text[]) AND ($4::text IS NULL OR question_id=$4)
      AND (NOT practice_only OR score BETWEEN 0 AND max_marks)
), results AS (
    SELECT f.id,f.learner_id,f.question_id,f.created_at,q.max_marks,f.focus_topic,
           f.cancelled_at IS NOT NULL AS cancelled, f.next_at IS NOT NULL AS superseded,
           count(a.id) FILTER (WHERE a.created_at>=f.created_at)>0 AS attempted,
           (array_agg(a.id ORDER BY (a.mark IS NOT NULL) DESC, a.created_at DESC,a.id DESC)
             FILTER (WHERE a.created_at>=f.created_at))[1] AS attempt_id,
           (array_agg(a.mark ORDER BY a.created_at DESC,a.id DESC)
             FILTER (WHERE a.mark IS NOT NULL AND a.created_at<f.created_at))[1] AS previous,
           (array_agg(a.mark ORDER BY a.created_at,a.id)
             FILTER (WHERE a.mark IS NOT NULL AND a.created_at>=f.created_at))[1] AS score,
           (array_agg(a.mark ORDER BY a.created_at DESC,a.id DESC)
             FILTER (WHERE a.mark IS NOT NULL AND a.created_at>=f.created_at))[1] AS latest
    FROM batches f JOIN school_questions q ON q.id=f.question_id
    LEFT JOIN scored a ON a.learner_id=f.learner_id AND a.question_id=f.question_id
        AND a.created_at<least(f.cancelled_at,f.next_at,'infinity'::timestamptz)
    WHERE ($5::text IS NULL OR f.teacher_id=$5)
    GROUP BY f.id,f.learner_id,f.question_id,f.created_at,q.max_marks,f.cancelled_at,f.next_at,f.focus_topic
)
SELECT *, NOT cancelled AND NOT superseded AND score IS NULL AS active
FROM results ORDER BY created_at DESC,id,learner_id
"""


async def _roster(db, state, tenant, learner=None):
    """Match the teacher's revision roster without reading names or evidence."""
    slots = getattr(state,"local_slots",None)
    names = getattr(state,"local_names",{})
    profiles = await db.fetch("""SELECT learner_id FROM school_revision_profiles
        WHERE tenant_id=$1 AND ($2::text IS NULL OR learner_id=$2)""",tenant,learner)
    visible = {}
    for row in profiles:
        key = tenant,row["learner_id"]
        if slots is None:
            visible[key[1]] = account_slot(*key)
        elif key in slots and key in names:
            visible[key[1]] = slots[key]
    if len(set(visible.values()))!=len(visible):
        raise HTTPException(409,"Duplicate roster ID. Check local settings.")
    return visible


async def _practice(db, tenant, attempts, learner=None):
    """Only current review revisions in an already authorized assignment snapshot."""
    if not attempts:
        return {}
    import feedback_items
    rows = await db.fetch("""
        SELECT DISTINCT ON (c.attempt_id) c.attempt_id,c.try_no,c.correct,c.check_key
        FROM school_feedback_checks c
        JOIN school_attempts a ON a.id=c.attempt_id AND a.tenant_id=c.tenant_id
            AND a.learner_id=c.learner_id
        JOIN school_questions q ON q.id=a.question_id
        JOIN LATERAL (
            SELECT revision,score FROM school_reviews
            WHERE attempt_id=a.id ORDER BY revision DESC LIMIT 1
        ) r ON r.revision=c.revision
        WHERE c.tenant_id=$1 AND c.attempt_id=ANY($2::uuid[])
            AND ($3::text IS NULL OR c.learner_id=$3)
            AND NOT a.practice_only AND r.score>=0 AND r.score<q.max_marks
        ORDER BY c.attempt_id,c.try_no DESC
    """, tenant, attempts, learner)
    progress = {}
    for row in rows:
        status = "passed" if row["correct"] else "exhausted" if row["try_no"]==3 else "retry"
        try:
            skill = feedback_items.describe(row["check_key"])
        except (ValueError, KeyError):
            continue  # Retired mappings must never prevent access to homework.
        progress[row["attempt_id"]] = dict(status=status, tries=row["try_no"], skill=skill)
    return progress


async def _list(db, state, who, *, teacher):
    tenant = who["tenant_id"]
    learner = None if teacher else who["subject_id"]
    issuer = who["subject_id"] if teacher else None
    roster = await _roster(db,state,tenant,learner)
    if not roster:
        return {"items":[]}
    rows = await db.fetch(READ_SQL,tenant,learner,list(roster),None,issuer)
    if teacher:
        checks = await _practice(db, tenant, [r["attempt_id"] for r in rows
            if not r["cancelled"] and not r["superseded"] and r["latest"] is not None])
    items = []
    for row in rows:
        item = dict(row)
        subject = item.pop("learner_id")
        key = item.pop("focus_topic")
        focus = learning_links.FOCUS.get((key,item["question_id"]))
        if focus:
            item.update(focus_topic=key,focus=focus)
        if teacher:
            practice = checks.get(item.pop("attempt_id"))
            if practice:
                item["feedback_check"] = practice
            item["view"] = roster[subject]
        else:
            if item["attempt_id"]:
                item["attempt_id"] = str(item["attempt_id"])
            if not focus and item["question_id"] in _SINGLE_TOPIC:
                item["topic"] = _SINGLE_TOPIC[item["question_id"]]
        items.append(item)
    return {"items":items}


async def _lock(db, tenant):
    # Completion is computed from live grades. Serialize each class's small
    # assignment transactions, including overlapping lists and cancellations.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,9618029))",tenant)


async def _assign(db, state, who, body):
    tenant, teacher = who["tenant_id"],who["subject_id"]
    await _lock(db,tenant)
    roster = await _roster(db,state,tenant)
    views = {view:learner for learner,view in roster.items()}
    if not set(body.views).issubset(views):
        raise HTTPException(404,"Student not in your class.")
    learners = sorted(views[view] for view in body.views)
    if body.verify_topic and body.verify_topic!=body.focus_topic:
        raise HTTPException(422,"Choose the same topic for a skill check.")
    previous = await db.fetch("""SELECT id,question_id,learner_id,focus_topic FROM school_followups
        WHERE tenant_id=$1 AND teacher_id=$2 AND request_id=$3""",tenant,teacher,body.request_id)
    if previous:
        if (previous[0]["question_id"]!=body.question_id or
                previous[0]["focus_topic"]!=body.focus_topic or
                sorted(row["learner_id"] for row in previous)!=learners):
            raise HTTPException(409,"Use a new request ID for a different task.")
        return dict(id=previous[0]["id"],count=len(previous))
    if body.focus_topic is not None and (body.focus_topic,body.question_id) not in learning_links.FOCUS:
        raise HTTPException(422,"This question has no verified link to the topic.")
    if not await db.fetchval("SELECT 1 FROM school_questions WHERE id=$1",body.question_id):
        raise HTTPException(404,"This question is unpublished.")
    rows = await db.fetch(READ_SQL,tenant,None,learners,body.question_id,None)
    if any(row["active"] for row in rows):
        raise HTTPException(409,"At least one student has this task open. Nothing assigned.")
    if body.verify_topic:
        import skill_progress
        # _lock serializes us against new submissions. Rebuild the intersection
        # here rather than relying on a preview made before the confirmation.
        report=await skill_progress._read(db,who,state,staff=True,only=learners)
        eligible={r["view"] for t in report["topics"] if t["topic"]==body.verify_topic
                  for r in t["rows"] if r["due"] and body.question_id in r["options"]}
        if not set(body.views)<=eligible:
            raise HTTPException(409,"Progress changed. Select another question for this group. Nothing assigned.")
    batch = uuid4()
    await db.execute("""INSERT INTO school_followups
        (tenant_id,teacher_id,learner_id,question_id,id,request_id,focus_topic)
        SELECT $1,$2,learner,$3,$4,$5,$7 FROM unnest($6::text[]) AS learner""",
        tenant,teacher,body.question_id,batch,body.request_id,learners,body.focus_topic)
    return dict(id=batch,count=len(learners))


async def _cancel(db, state, who, batch):
    tenant, teacher = who["tenant_id"],who["subject_id"]
    await _lock(db,tenant)
    roster = await _roster(db,state,tenant)
    rows = await db.fetch("""SELECT learner_id FROM school_followups
        WHERE tenant_id=$1 AND teacher_id=$2 AND id=$3""",tenant,teacher,batch)
    if not rows or any(row["learner_id"] not in roster for row in rows):
        raise HTTPException(404,"No assignment to withdraw.")
    await db.execute("""UPDATE school_followups SET cancelled_at=statement_timestamp()
        WHERE tenant_id=$1 AND teacher_id=$2 AND id=$3 AND cancelled_at IS NULL""",
        tenant,teacher,batch)
    return dict(ok=True,id=batch,count=len(rows))


def routes(student, teacher, budget):
    router = APIRouter()

    @router.get("/v1/followups")
    async def personal(request: Request, checks: bool=False, who=Depends(student)):
        await budget(request,who,"followups",90)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            result = await _list(db,state,who,teacher=False)
            if checks:
                import quick_checks
                import practice_sets
                import homework_drafts
                import feedback_reads
                result["practice_set"] = await practice_sets.current(db,who["tenant_id"],who["subject_id"])
                result["draft_ids"] = await homework_drafts.draft_ids(db,state,who["tenant_id"],who["subject_id"])
                result["unread_feedback"] = await feedback_reads.unread(db,who["tenant_id"],who["subject_id"],result)
                checks_by_id = await _practice(db,who["tenant_id"],feedback_reads._displayed(result),who["subject_id"])
                if checks_by_id:
                    result["feedback_checks"] = {str(k):v["status"] for k,v in checks_by_id.items()}
                result["check"] = await quick_checks.pending(db,who["tenant_id"],who["subject_id"])
            return result

    @router.get("/v1/teacher/followups")
    async def assigned(request: Request, who=Depends(teacher)):
        await budget(request,who,"assigned-followups",60)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            return await _list(db,state,who,teacher=True)

    @router.post("/v1/teacher/followups")
    async def assign(body: Assignment, request: Request, who=Depends(teacher)):
        await budget(request,who,"assign-followups",20)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction():
            return await _assign(db,state,who,body)

    @router.put("/v1/teacher/followups/{batch}/cancel")
    async def cancel(batch: UUID, request: Request, who=Depends(teacher)):
        await budget(request,who,"cancel-followups",20)
        state = request.app.state
        async with state.pool.acquire() as db, db.transaction():
            return await _cancel(db,state,who,batch)

    return router
