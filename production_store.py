"""PostgreSQL storage for the ASGI service. Run migrations explicitly before serving."""
import hashlib
import json
import os
import secrets
from datetime import timedelta
from uuid import UUID

import asyncpg
from production_grading import process_batch

SCHEMA_VERSION = 34
SCHEMA = """
CREATE TABLE school_tokens(
    digest bytea PRIMARY KEY, tenant_id text NOT NULL, subject_id text NOT NULL,
    role text NOT NULL CHECK(role IN ('student','teacher')), expires_at timestamptz NOT NULL
);
CREATE TABLE school_questions(
    id text PRIMARY KEY, topic text NOT NULL, task_type text NOT NULL, paper smallint,
    prompt text NOT NULL, rubric text NOT NULL, max_marks integer NOT NULL CHECK(max_marks>0),
    accepted jsonb NOT NULL, provenance jsonb NOT NULL, fingerprint text NOT NULL
);
CREATE TABLE school_attempts(
    id uuid PRIMARY KEY, tenant_id text NOT NULL, learner_id text NOT NULL,
    request_id uuid NOT NULL, question_id text NOT NULL REFERENCES school_questions(id),
    answer text NOT NULL CHECK(length(answer) BETWEEN 1 AND 12000),
    created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,learner_id,request_id)
);
CREATE INDEX school_history ON school_attempts(tenant_id,learner_id,created_at DESC);
CREATE INDEX school_class_history ON school_attempts(tenant_id,created_at DESC);
CREATE TABLE school_jobs(
    attempt_id uuid PRIMARY KEY REFERENCES school_attempts(id),
    state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','complete')),
    result jsonb
);
CREATE INDEX school_queue ON school_jobs(attempt_id) WHERE state='pending';
CREATE TABLE school_turns(
    attempt_id uuid NOT NULL REFERENCES school_attempts(id), seq smallint NOT NULL CHECK(seq BETWEEN 1 AND 12),
    request_id uuid NOT NULL, question text NOT NULL, reply text NOT NULL,
    PRIMARY KEY(attempt_id,seq), UNIQUE(attempt_id,request_id)
);
CREATE TABLE school_reviews(
    attempt_id uuid NOT NULL REFERENCES school_attempts(id), revision integer NOT NULL,
    score integer NOT NULL CHECK(score>=0), feedback text NOT NULL, reviewer text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(attempt_id,revision)
);
"""

def db_url():
    return os.environ["DATABASE_URL"]

async def migrate(conn):
    from student_memory_exchange import MEMORY_SCHEMA
    from production_bank import TOPIC_MAPPING_SCHEMA
    from ai_permissions import GRANT_VERSION_SCHEMA, SCHEMA as PERMISSIONS_SCHEMA
    from production_grading import SCHEMA as GRADING_SCHEMA
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        await conn.execute("CREATE TABLE IF NOT EXISTS school_schema(version integer PRIMARY KEY)")
        version = await conn.fetchval("SELECT max(version) FROM school_schema")
        if version is None:
            await conn.execute(SCHEMA)
            await conn.execute(MEMORY_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(1)")
            version=1
        if version == 1:
            await conn.execute(TOPIC_MAPPING_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(2)")
            version=2
        if version == 2:
            await conn.execute("ALTER TABLE school_turns ADD COLUMN evidence_digest bytea")
            await conn.execute("INSERT INTO school_schema VALUES(3)")
            version=3
        if version == 3:
            await conn.execute(PERMISSIONS_SCHEMA)
            await conn.execute(GRADING_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(4)")
            version=4
        if version == 4:
            await conn.execute(GRANT_VERSION_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(5)")
            version=5
        if version == 5:
            # Earlier records have no proof of the grant valid at submission.
            await conn.execute("ALTER TABLE school_attempts ADD COLUMN ai_grading_grant_version uuid")
            await conn.execute("INSERT INTO school_schema VALUES(6)")
            version = 6
        if version == 6:
            from attempt_updates import SCHEMA as UPDATES_SCHEMA
            await conn.execute(UPDATES_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(7)")
            version=7
        if version == 7:
            from revision import SCHEMA as REVISION_SCHEMA
            await conn.execute(REVISION_SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(8)")
            version=8
        if version == 8:
            await conn.execute("""
                ALTER TABLE school_attempts ADD COLUMN practice_only boolean NOT NULL DEFAULT false;
                ALTER TABLE school_attempts ADD CONSTRAINT self_practice_no_grading CHECK
                    (NOT practice_only OR NOT ai_grading_consent);
                ALTER TABLE school_turns ADD COLUMN self_feedback_grant uuid;
                INSERT INTO school_schema VALUES(9);
            """)
            version=9
        if version == 9:
            # Practice controls who receives the attempt. Consent independently controls dispatch.
            # No historical answers are changed, queued again or made visible to a teacher.
            await conn.execute("""
                ALTER TABLE school_attempts DROP CONSTRAINT self_practice_no_grading;
                INSERT INTO school_schema VALUES(10);
            """)
            version=10
        if version == 10:
            from student_accounts import SCHEMA as ACCOUNTS
            from course_materials import SCHEMA as MATERIALS
            await conn.execute(ACCOUNTS)
            await conn.execute(MATERIALS)
            await conn.execute("INSERT INTO school_schema VALUES(11)")
            version=11
        if version == 11:
            from practice_sets import SCHEMA as PRACTICE_SETS
            await conn.execute(PRACTICE_SETS)
            await conn.execute("INSERT INTO school_schema VALUES(12)")
            version = 12
        if version == 12:
            from community import SCHEMA as community_schema
            from study_growth import SCHEMA as growth_schema
            await conn.execute(community_schema)
            await conn.execute(growth_schema)
            await conn.execute("INSERT INTO school_schema VALUES(13)")
            version = 13
        if version == 13:
            from daily_path import SCHEMA as challenge_schema
            await conn.execute(challenge_schema)
            await conn.execute("INSERT INTO school_schema VALUES(14)")
            version = 14
        if version == 14:
            from followups import SCHEMA as followup_schema
            await conn.execute(followup_schema)
            # A save or report can also update changed_at. Do not infer when
            # older reactions occurred from this unrelated timestamp.
            await conn.execute("ALTER TABLE school_community_interactions ADD COLUMN helpful_since timestamptz")
            await conn.execute("INSERT INTO school_schema VALUES(15)")
            version = 15
        if version == 15:
            # An optional study-map key, never a free-text note or a mark.
            # Earlier follow-ups remain whole-question assignments.
            await conn.execute("ALTER TABLE school_followups ADD COLUMN focus_topic text "
                               "CHECK (length(focus_topic) BETWEEN 1 AND 70)")
            await conn.execute("INSERT INTO school_schema VALUES(16)")
            version = 16
        if version == 16:
            # Existing reviews are whole-question scores. Part maxima come
            # from the verified question release, never from reviewer input.
            await conn.execute("""ALTER TABLE school_reviews ADD COLUMN part_scores jsonb
                CHECK (jsonb_typeof(part_scores)='object' AND part_scores<>'{}'::jsonb)""")
            await conn.execute("INSERT INTO school_schema VALUES(17)")
            version = 17
        if version == 17:
            # Keep the original bookmark IDs valid. Teacher-approved posts
            # still require their own foreign key and exact UUID text. The
            # API additionally requires a real ID in the immutable catalogue.
            await conn.execute("""
                ALTER TABLE school_community_interactions
                  DROP CONSTRAINT school_community_interactions_check,
                  ADD CONSTRAINT school_community_interactions_check CHECK (
                    CASE WHEN post_id IS NULL THEN
                      item_id ~ '^(ch1-[0-9]{2}|as-(0[2-9]|1[0-2])-[0-9]{2}-[1-4])$'
                      AND NOT helpful AND reported IS NULL
                    ELSE item_id=post_id::text END);
                INSERT INTO school_schema VALUES(18);
            """)
            version = 18
        if version == 18:
            # Only an explicit start links a prior peer-card receipt to a
            # question. Old receipts have no time of day and are not backfilled.
            await conn.execute("""
                CREATE TABLE school_peer_checkpoints(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    week_start date NOT NULL CHECK (isfinite(week_start)
                        AND extract(isodow FROM week_start) = 1),
                    topic text NOT NULL CHECK (length(topic) BETWEEN 1 AND 40),
                    question_id text NOT NULL REFERENCES school_questions(id),
                    card_request_id uuid NOT NULL,
                    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
                    PRIMARY KEY (tenant_id,learner_id,week_start,topic),
                    UNIQUE (tenant_id,learner_id,week_start,question_id),
                    FOREIGN KEY (tenant_id,learner_id,card_request_id)
                        REFERENCES school_card_checks(tenant_id,learner_id,request_id)
                );
                CREATE INDEX school_peer_checkpoints_started
                    ON school_peer_checkpoints(tenant_id,started_at);
                INSERT INTO school_schema VALUES(19);
            """)
            version = 19
        if version == 19:
            # An ordered selection of three immutable catalogue IDs, or an
            # empty selection for withdrawal. Freeze this migration's allowed
            # keys even if a future release adds more curriculum cards.
            ids = [f"ch1-{n:02}" for n in range(1, 25)]
            for chapter, count in enumerate((9, 12, 10, 7, 5, 4, 14, 6, 6, 9, 9), start=2):
                ids.extend(f"as-{chapter:02}-{topic:02}-{card}"
                           for topic in range(1, count+1) for card in range(1, 5))
            catalog = await conn.fetchval("SELECT quote_literal($1::text[])", ids)
            await conn.execute(f"""
                CREATE TABLE school_relay_lessons(
                    tenant_id text NOT NULL,
                    week_start date NOT NULL CHECK (isfinite(week_start)
                        AND extract(isodow FROM week_start) = 1),
                    revision integer NOT NULL CHECK (revision >= 1),
                    request_id uuid NOT NULL,
                    card_ids text[] NOT NULL CHECK (
                        cardinality(card_ids) = 0 OR (
                            array_ndims(card_ids) = 1 AND array_lower(card_ids,1) = 1
                            AND cardinality(card_ids) = 3
                            AND card_ids <@ {catalog}::text[]
                            AND card_ids[1] <> card_ids[2]
                            AND card_ids[1] <> card_ids[3]
                            AND card_ids[2] <> card_ids[3])),
                    created_at timestamptz NOT NULL DEFAULT now(),
                    PRIMARY KEY (tenant_id,week_start,revision),
                    UNIQUE (tenant_id,request_id)
                );
                INSERT INTO school_schema VALUES(20);
            """)
            version = 20
        if version == 20:
            # Keep only a content-free receipt after discard or submission.
            # The owner and draft keys are immutable under the API role.
            await conn.execute("""
                CREATE TABLE school_card_drafts(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    draft_id uuid NOT NULL,
                    revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
                    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','discarded','submitted')),
                    topic text NOT NULL CHECK (length(topic) <= 40),
                    title text NOT NULL CHECK (length(title) <= 120),
                    body text NOT NULL CHECK (length(body) <= 2000),
                    submit_request_id uuid,
                    updated_at timestamptz NOT NULL DEFAULT now(),
                    PRIMARY KEY (tenant_id,learner_id,draft_id),
                    UNIQUE (tenant_id,learner_id,submit_request_id),
                    CHECK ((state='submitted') = (submit_request_id IS NOT NULL)),
                    CHECK (CASE WHEN state='active'
                        THEN topic ~ '[^[:space:]]' AND (title ~ '[^[:space:]]' OR body ~ '[^[:space:]]')
                        ELSE topic='' AND title='' AND body='' END)
                );
                CREATE INDEX school_card_drafts_active
                    ON school_card_drafts(tenant_id,learner_id,updated_at DESC,draft_id)
                    WHERE state='active';
                INSERT INTO school_schema VALUES(21);
            """)
            version = 21
        if version == 21:
            # Links are opt-in from this release onward. Never infer the source
            # of an existing contribution or draft by matching student text.
            await conn.execute("""
                ALTER TABLE school_community_posts
                    ADD COLUMN parent_id uuid,
                    ADD CONSTRAINT school_community_owner UNIQUE (tenant_id,author_id,id),
                    ADD CONSTRAINT school_community_not_self CHECK (parent_id <> id);
                ALTER TABLE school_community_posts
                    ADD CONSTRAINT school_community_parent FOREIGN KEY (tenant_id,author_id,parent_id)
                        REFERENCES school_community_posts(tenant_id,author_id,id);
                CREATE UNIQUE INDEX school_community_one_successor
                    ON school_community_posts(tenant_id,parent_id) WHERE parent_id IS NOT NULL;
                ALTER TABLE school_card_drafts
                    ADD COLUMN parent_id uuid,
                    ADD CONSTRAINT school_draft_active_parent CHECK (parent_id IS NULL OR state='active'),
                    ADD CONSTRAINT school_draft_parent FOREIGN KEY (tenant_id,learner_id,parent_id)
                        REFERENCES school_community_posts(tenant_id,author_id,id);
                INSERT INTO school_schema VALUES(22);
            """)
            version = 22
        if version == 22:
            # Chapter 1 short answers use immutable receipts. The six practice
            # units have four steps each, the mixed review has six. Never infer
            # a pass from a daily exercise, exam score or peer card.
            await conn.execute("""
                CREATE TABLE school_chapter_checks(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    request_id uuid NOT NULL,
                    unit smallint NOT NULL CHECK (unit BETWEEN 1 AND 7),
                    step smallint NOT NULL CHECK (
                        step BETWEEN 0 AND CASE WHEN unit = 7 THEN 5 ELSE 3 END),
                    attempt integer NOT NULL CHECK (attempt > 0),
                    variant integer NOT NULL CHECK (variant >= 0),
                    correct boolean NOT NULL,
                    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest) = 32),
                    checked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
                    PRIMARY KEY (tenant_id,learner_id,request_id),
                    UNIQUE (tenant_id,learner_id,unit,step,attempt)
                );
                CREATE UNIQUE INDEX school_chapter_pass
                    ON school_chapter_checks(tenant_id,learner_id,unit,step) WHERE correct;
                CREATE INDEX school_chapter_latest
                    ON school_chapter_checks(tenant_id,learner_id,unit,step,attempt DESC)
                    INCLUDE (variant,correct,checked_at);
                INSERT INTO school_schema VALUES(23);
            """)
            version = 23
        if version == 23:
            # Preserve historical attempts as-is. Only newly recognised wrong
            # answers can carry a short, non-identifying teaching rule key.
            await conn.execute("""
                ALTER TABLE school_daily_checks
                    ADD COLUMN guide_code text,
                    ADD CONSTRAINT school_daily_guide CHECK (
                        guide_code IS NULL OR
                        (NOT correct AND guide_code COLLATE "C" ~ '^[a-z][a-z0-9_]{1,47}$'));
                ALTER TABLE school_chapter_checks
                    ADD COLUMN guide_code text,
                    ADD CONSTRAINT school_chapter_guide CHECK (
                        guide_code IS NULL OR
                        (NOT correct AND guide_code COLLATE "C" ~ '^[a-z][a-z0-9_]{1,47}$'));
                INSERT INTO school_schema VALUES(24);
            """)
            version = 24
        if version == 24:
            # source_id identifies a wrong chapter or daily receipt, selected
            # and checked in the caller's tenant and learner scope. Replays
            # read the immutable result, never the student's original text.
            await conn.execute("""
                CREATE TABLE school_recall_checks(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    request_id uuid NOT NULL,
                    topic text NOT NULL CHECK (length(topic) BETWEEN 1 AND 80 AND btrim(topic) <> ''),
                    skill smallint NOT NULL CHECK (skill BETWEEN 0 AND 4),
                    source_id uuid NOT NULL,
                    source_day date NOT NULL CHECK (isfinite(source_day)),
                    review_day date NOT NULL CHECK (isfinite(review_day) AND review_day > source_day),
                    variant integer NOT NULL CHECK (variant >= 0),
                    correct boolean NOT NULL,
                    stage smallint NOT NULL CHECK (
                        (correct AND stage BETWEEN 1 AND 3) OR (NOT correct AND stage = 0)),
                    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest) = 32),
                    guide_code text CHECK (
                        guide_code IS NULL OR
                        (NOT correct AND guide_code COLLATE "C" ~ '^[a-z][a-z0-9_]{1,47}$')),
                    PRIMARY KEY (tenant_id,learner_id,request_id)
                );
                CREATE UNIQUE INDEX school_recall_latest
                    ON school_recall_checks(tenant_id,learner_id,topic,skill,review_day DESC);
                CREATE INDEX school_daily_missed
                    ON school_daily_checks(tenant_id,learner_id,day DESC,step_index,variant DESC,attempt DESC)
                    INCLUDE (request_id)
                    WHERE NOT correct;
                INSERT INTO school_schema VALUES(25);
            """)
            version = 25
        if version == 25:
            # A short paper drill is never an exam submission. Preserve its
            # replay key and decision without storing the submitted text.
            await conn.execute("""
                CREATE TABLE school_paper_checks(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    request_id uuid NOT NULL,
                    drill_key text NOT NULL CHECK (drill_key COLLATE "C" ~ '^[!-~]{1,128}$'),
                    question_id text NOT NULL REFERENCES school_questions(id),
                    unit smallint NOT NULL CHECK (unit BETWEEN 1 AND 6),
                    attempt integer NOT NULL CHECK (attempt > 0),
                    correct boolean NOT NULL,
                    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest) = 32),
                    checked_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(checked_at)),
                    PRIMARY KEY (tenant_id,learner_id,request_id),
                    UNIQUE (tenant_id,learner_id,drill_key,attempt)
                );
                CREATE UNIQUE INDEX school_paper_pass
                    ON school_paper_checks(tenant_id,learner_id,drill_key) WHERE correct;
                INSERT INTO school_schema VALUES(26);
            """)
            version = 26
        if version == 26:
            import timed_paper
            import timed_marking
            await conn.execute(timed_paper.SCHEMA)
            await conn.execute(timed_marking.SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(27)")
            version = 27
        if version == 27:
            import quick_checks
            await conn.execute(quick_checks.SCHEMA)
            await conn.execute("INSERT INTO school_schema VALUES(28)")
            version = 28
        if version == 28:
            # Chapter 2 practice is distinct from the Chapter 1 park gate,
            # exam evidence and the teacher's independent checks.
            await conn.execute("""
                CREATE TABLE school_network_checks(
                    tenant_id text NOT NULL,
                    learner_id text NOT NULL,
                    request_id uuid NOT NULL,
                    unit smallint NOT NULL CHECK (unit BETWEEN 1 AND 10),
                    step smallint NOT NULL CHECK (
                        step BETWEEN 0 AND CASE WHEN unit=10 THEN 8 ELSE 2 END),
                    attempt integer NOT NULL CHECK (attempt > 0),
                    skill smallint NOT NULL CHECK (
                        skill BETWEEN 0 AND 2 AND (unit=10 OR skill=step)),
                    variant smallint NOT NULL CHECK (variant IN (0,1)),
                    version smallint NOT NULL DEFAULT 1 CHECK (version=1),
                    correct boolean NOT NULL,
                    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest)=32),
                    checked_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(checked_at)),
                    PRIMARY KEY (tenant_id,learner_id,request_id)
                );
                CREATE UNIQUE INDEX school_network_latest ON school_network_checks
                    (tenant_id,learner_id,unit,step,attempt DESC);
                CREATE UNIQUE INDEX school_network_pass ON school_network_checks
                    (tenant_id,learner_id,unit,step) WHERE correct;
                INSERT INTO school_schema VALUES(29);
            """)
            version = 29
        if version == 29:
            # Preserve Chapter 1 receipts and their keys. The API converts
            # Chapter 2 unit numbers 1..9 to a disjoint storage range.
            await conn.execute("""
                ALTER TABLE school_paper_checks
                    DROP CONSTRAINT school_paper_checks_unit_check,
                    ADD CONSTRAINT school_paper_checks_unit_check
                    CHECK (unit BETWEEN 1 AND 6 OR unit BETWEEN 101 AND 109);
                CREATE TABLE school_question_ratings(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    question_id text NOT NULL REFERENCES school_questions(id),
                    stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
                    changed_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(changed_at)),
                    PRIMARY KEY (tenant_id,learner_id,question_id)
                );
                CREATE INDEX school_rating_totals ON school_question_ratings(tenant_id,question_id)
                    INCLUDE (stars);
                ALTER TABLE school_community_posts
                    ADD COLUMN reply_to uuid,
                    ADD CONSTRAINT school_community_reply_target UNIQUE (tenant_id,id,question_id),
                    ADD CONSTRAINT school_community_reply_check CHECK (reply_to IS NULL OR
                        (question_id IS NOT NULL AND reply_to<>id AND reply_to IS DISTINCT FROM parent_id));
                -- parent_id tracks revisions by the same author. A reply can be
                -- by a classmate, but must refer to the same published question.
                ALTER TABLE school_community_posts
                    ADD CONSTRAINT school_community_reply FOREIGN KEY (tenant_id,reply_to,question_id)
                        REFERENCES school_community_posts(tenant_id,id,question_id);
                CREATE INDEX school_community_replies ON school_community_posts(tenant_id,reply_to,created_at,id)
                    WHERE reply_to IS NOT NULL;
                INSERT INTO school_schema VALUES(30);
            """)
            version = 30
        if version == 30:
            # The final v0.59 release had both reply links and ratings. Never
            # mark an earlier paper-only development snapshot as upgraded.
            await conn.execute("""
                SELECT p.reply_to,r.stars FROM school_community_posts p,school_question_ratings r
                    WHERE false;
                CREATE TABLE school_homework_drafts(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    question_id text NOT NULL REFERENCES school_questions(id),
                    assignment_key text NOT NULL CHECK (assignment_key ~ '^[0-9a-f]{64}$'),
                    revision bigint NOT NULL DEFAULT 1 CHECK (revision>=1),
                    answer text NOT NULL CHECK (char_length(answer)<=12000),
                    updated_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(updated_at)),
                    PRIMARY KEY (tenant_id,learner_id,question_id)
                );
                INSERT INTO school_schema VALUES(31);
            """)
            version = 31
        if version == 31:
            # Bind each marker to both the learner's own attempt and an
            # existing teacher revision. Leave historical reviews unchanged.
            await conn.execute("""
                CREATE UNIQUE INDEX school_attempt_owner ON school_attempts(tenant_id,learner_id,id);
                CREATE TABLE school_feedback_reads(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    attempt_id uuid NOT NULL, revision integer NOT NULL CHECK (revision>0),
                    read_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(read_at)),
                    PRIMARY KEY (tenant_id,learner_id,attempt_id),
                    FOREIGN KEY (tenant_id,learner_id,attempt_id)
                        REFERENCES school_attempts(tenant_id,learner_id,id),
                    FOREIGN KEY (attempt_id,revision)
                        REFERENCES school_reviews(attempt_id,revision)
                );
                INSERT INTO school_schema VALUES(32);
            """)
            version = 32
        if version == 32:
            # Practice receipts are separate from read markers and exam marks.
            # Ownership and revision are both enforced even for retried writes.
            await conn.execute("""
                CREATE TABLE school_feedback_checks(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    attempt_id uuid NOT NULL, revision integer NOT NULL CHECK (revision>0),
                    request_id uuid NOT NULL, check_key text NOT NULL CHECK (char_length(check_key) BETWEEN 1 AND 140),
                    try_no smallint NOT NULL CHECK (try_no BETWEEN 1 AND 3),
                    answer_digest bytea NOT NULL CHECK (octet_length(answer_digest)=32),
                    correct boolean NOT NULL,
                    created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(created_at)),
                    PRIMARY KEY (tenant_id,learner_id,attempt_id,revision,try_no),
                    UNIQUE (tenant_id,learner_id,request_id),
                    FOREIGN KEY (tenant_id,learner_id,attempt_id)
                        REFERENCES school_attempts(tenant_id,learner_id,id),
                    FOREIGN KEY (attempt_id,revision)
                        REFERENCES school_reviews(attempt_id,revision)
                );
                CREATE UNIQUE INDEX school_feedback_one_pass
                    ON school_feedback_checks(tenant_id,learner_id,attempt_id,revision) WHERE correct;
                INSERT INTO school_schema VALUES(33);
            """)
            version = 33
        if version == 33:
            # One optional targeted item in a frozen three-step plan. A zero
            # keeps the original choice of standard or short generator.
            await conn.execute("""
                ALTER TABLE school_daily_paths
                    ADD COLUMN start_variants integer[] NOT NULL DEFAULT ARRAY[0,0,0],
                    ADD CONSTRAINT school_daily_start_variants CHECK ((
                        array_ndims(start_variants)=1 AND array_lower(start_variants,1)=1
                        AND cardinality(start_variants)=3 AND (
                            start_variants=ARRAY[0,0,0]
                            OR (start_variants[1] BETWEEN 1073741824 AND 1073742847
                                AND start_variants[2]=0 AND start_variants[3]=0)
                            OR (start_variants[2] BETWEEN 1073741824 AND 1073742847
                                AND start_variants[1]=0 AND start_variants[3]=0)
                            OR (start_variants[3] BETWEEN 1073741824 AND 1073742847
                                AND start_variants[1]=0 AND start_variants[2]=0)
                        )
                    ) IS TRUE);
                CREATE TABLE school_homework_edits(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    attempt_id uuid NOT NULL, revision integer NOT NULL CHECK (revision>0),
                    request_id uuid NOT NULL, answer text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 12000),
                    created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(created_at)),
                    PRIMARY KEY (tenant_id,learner_id,attempt_id,revision),
                    UNIQUE (tenant_id,learner_id,request_id),
                    FOREIGN KEY (tenant_id,learner_id,attempt_id)
                        REFERENCES school_attempts(tenant_id,learner_id,id)
                );
                CREATE TABLE school_question_flags(
                    tenant_id text NOT NULL, learner_id text NOT NULL,
                    question_id text NOT NULL REFERENCES school_questions(id),
                    created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(created_at)),
                    PRIMARY KEY (tenant_id,learner_id,question_id)
                );
                INSERT INTO school_schema VALUES(34);
            """)
        elif version != SCHEMA_VERSION:
            raise ValueError("Unsupported database schema version")


async def rollback_schema_34(conn):
    """Require no edits, flags or targeted daily plans before removing schema 34."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        versions = await conn.fetchval("SELECT array_agg(version ORDER BY version DESC) FROM school_schema")
        if not versions or versions[:2] != [34, 33]:
            raise ValueError("Expected the schema 34 upgrade over schema 33")
        await conn.execute("""LOCK TABLE school_daily_paths,school_homework_edits,school_question_flags
                              IN ACCESS EXCLUSIVE MODE""")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_homework_edits)"):
            raise ValueError("Homework edits exist. Keep schema 34 and use the recovery plan.")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_question_flags)"):
            raise ValueError("Question flags exist. Keep schema 34 and use the recovery plan.")
        if await conn.fetchval("""SELECT EXISTS (
                SELECT FROM school_daily_paths WHERE start_variants IS DISTINCT FROM ARRAY[0,0,0])"""):
            raise ValueError("Targeted daily practice exists. Keep schema 34 and use the recovery plan.")
        await conn.execute("""
            DROP TABLE school_homework_edits,school_question_flags;
            ALTER TABLE school_daily_paths DROP COLUMN start_variants;
            DELETE FROM school_schema WHERE version=34;
        """)


async def rollback_schema_33(conn):
    """Remove the feedback practice table only when it contains no receipts."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        versions = await conn.fetchval("SELECT array_agg(version ORDER BY version DESC) FROM school_schema")
        if not versions or versions[:2] != [33, 32]:
            raise ValueError("Expected the schema 33 upgrade over schema 32")
        await conn.execute("LOCK TABLE school_feedback_checks IN ACCESS EXCLUSIVE MODE")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_feedback_checks)"):
            raise ValueError("Feedback check receipts exist. Keep schema 33 and use the recovery plan.")
        await conn.execute("""
            DROP TABLE school_feedback_checks;
            DELETE FROM school_schema WHERE version=33;
        """)


async def rollback_schema_32(conn):
    """Revert schema 32 only before the first review acknowledgement."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        versions = await conn.fetchval("SELECT array_agg(version ORDER BY version DESC) FROM school_schema")
        if not versions or versions[:2] != [32, 31]:
            raise ValueError("Expected the schema 32 upgrade over schema 31")
        await conn.execute("LOCK TABLE school_feedback_reads IN ACCESS EXCLUSIVE MODE")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_feedback_reads)"):
            raise ValueError("Feedback read records exist. Keep schema 32 and use the recovery plan.")
        await conn.execute("""
            DROP TABLE school_feedback_reads;
            DROP INDEX school_attempt_owner;
            DELETE FROM school_schema WHERE version=32;
        """)


async def rollback_schema_31(conn):
    """Revert schema 31 only if no homework draft, even a cleared one, exists."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        versions = await conn.fetchval("SELECT array_agg(version ORDER BY version DESC) FROM school_schema")
        if not versions or versions[:2] != [31, 30]:
            raise ValueError("Expected the schema 31 upgrade over schema 30")
        await conn.execute("LOCK TABLE school_homework_drafts IN ACCESS EXCLUSIVE MODE")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_homework_drafts)"):
            raise ValueError("Homework draft records exist. Keep schema 31 and use the recovery plan.")
        await conn.execute("""
            DROP TABLE school_homework_drafts;
            DELETE FROM school_schema WHERE version=31;
        """)


async def rollback_schema_30(conn):
    """Revert schema 30 only if all new data structures are unused."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618022)")
        versions = await conn.fetchval("SELECT array_agg(version ORDER BY version DESC) FROM school_schema")
        if not versions or versions[:2] != [30, 29]:
            raise ValueError("Expected the schema 30 upgrade over schema 29")
        await conn.execute("""LOCK TABLE school_paper_checks, school_community_posts,
            school_question_ratings IN ACCESS EXCLUSIVE MODE""")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_paper_checks WHERE unit > 6)"):
            raise ValueError("Chapter 2 paper receipts exist. Keep schema 30 and use the recovery plan.")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_question_ratings)"):
            raise ValueError("Question ratings exist. Keep schema 30 and use the recovery plan.")
        if await conn.fetchval("SELECT EXISTS (SELECT FROM school_community_posts WHERE reply_to IS NOT NULL)"):
            raise ValueError("Question replies exist. Keep schema 30 and use the recovery plan.")
        await conn.execute("""
            ALTER TABLE school_community_posts DROP CONSTRAINT school_community_reply;
            ALTER TABLE school_community_posts
                DROP COLUMN reply_to, DROP CONSTRAINT school_community_reply_target;
            DROP TABLE school_question_ratings;
            ALTER TABLE school_paper_checks
                DROP CONSTRAINT school_paper_checks_unit_check,
                ADD CONSTRAINT school_paper_checks_unit_check CHECK (unit BETWEEN 1 AND 6);
            DELETE FROM school_schema WHERE version=30;
        """)


async def issue_token(conn, tenant, subject, role, hours):
    if role not in ('student', 'teacher') or not 0 < hours <= 168:
        raise ValueError("Invalid role or token lifetime")
    tenant_id,subject_id=UUID(tenant),UUID(subject)
    if tenant_id.version!=4 or subject_id.version!=4:
        raise ValueError("Use school-assigned random UUIDv4 identifiers")
    token = secrets.token_urlsafe(32)
    await conn.execute("""INSERT INTO school_tokens VALUES($1,$2,$3,$4,now()+$5::interval)""",
                       hashlib.sha256(token.encode()).digest(), str(tenant_id), str(subject_id),
                       role, timedelta(hours=hours))
    return token

async def import_questions(conn, items):
    """One transaction. Conflicting revisions require a new ID before any import can commit."""
    inserted = unchanged = 0
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(9618023)")
        for item in items:
            body = {k:item[k] for k in ('id','topic','prompt','rubric','max_marks')}
            if any(not isinstance(body[k], str) or not body[k].strip() for k in ('id','topic','prompt','rubric')):
                raise ValueError("Incomplete question")
            if type(body['max_marks']) is not int or not 1 <= body['max_marks'] <= 100:
                raise ValueError("Invalid mark total")
            body.update(task_type=item.get('task_type','short_answer'), paper=item.get('paper'),
                        accepted=item.get('accepted_exact',[]), provenance=item.get('provenance',{}))
            if not isinstance(body['accepted'],list) or not all(isinstance(s,str) for s in body['accepted']):
                raise ValueError('Invalid accepted answers')
            # Readers cast provenance flags with ::boolean and compare paper
            # strictly; non-bool flags ("yes", 1) would read as published or
            # crash the detail view, so reject them at the import boundary.
            if not isinstance(body['task_type'],str) or not body['task_type'].strip() or len(body['task_type'])>64:
                raise ValueError('Invalid task type')
            if body['paper'] is not None and (type(body['paper']) is not int or body['paper'] not in (1,2,3,4)):
                raise ValueError('Invalid paper')
            if not isinstance(body['provenance'],dict) or any(
                    k in body['provenance'] and type(body['provenance'][k]) is not bool
                    for k in ('question_image','full_bank')):
                raise ValueError('Invalid provenance')
            fingerprint = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()).hexdigest()
            old = await conn.fetchval("SELECT fingerprint FROM school_questions WHERE id=$1", body['id'])
            if old and old != fingerprint:
                raise ValueError(f"Existing immutable question changed: {body['id']}")
            if old:
                unchanged += 1
                continue
            await conn.execute("""INSERT INTO school_questions
                (id,topic,task_type,paper,prompt,rubric,max_marks,accepted,provenance,fingerprint)
                VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)""",
                body['id'],body['topic'],body['task_type'],body['paper'],body['prompt'],body['rubric'],
                body['max_marks'],json.dumps(body['accepted']),json.dumps(body['provenance'], allow_nan=False),fingerprint)
            inserted += 1
    return {'inserted':inserted,'unchanged':unchanged}

async def connect():
    return await asyncpg.connect(db_url(), command_timeout=10)

