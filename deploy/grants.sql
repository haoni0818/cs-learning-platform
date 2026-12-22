GRANT USAGE ON SCHEMA public TO school_api, school_worker;
GRANT SELECT ON school_schema, school_tokens, school_questions, school_learning_evidence TO school_api;
GRANT SELECT ON school_revision_profiles TO school_api;
GRANT SELECT ON school_practice_sets, school_practice_items TO school_api;
GRANT SELECT,INSERT,UPDATE ON school_accounts TO school_api;
GRANT SELECT,INSERT,UPDATE,DELETE ON school_registration TO school_api;
GRANT SELECT,INSERT,DELETE ON school_login_sessions TO school_api;
GRANT SELECT,INSERT,UPDATE (published,changed_at) ON school_materials TO school_api;
GRANT SELECT,INSERT ON school_material_reads TO school_api;
GRANT SELECT,INSERT ON school_revision_checks TO school_api;
GRANT SELECT,INSERT,UPDATE (revisited,changed_at) ON school_revision_notes TO school_api;
GRANT SELECT, INSERT ON school_attempts, school_jobs, school_reviews, school_turns TO school_api;
-- Replays use ON CONFLICT DO UPDATE request_id and reviews lock a row.
GRANT UPDATE (request_id) ON school_attempts TO school_api;
GRANT SELECT, INSERT, UPDATE (topic_refs, revision, teacher_id, published_at)
ON school_question_topics TO school_api;
GRANT SELECT (id, tenant_id, learner_id, question_id, answer, ai_grading_consent, ai_grading_grant_version)
ON school_attempts TO school_worker;
REVOKE SELECT (accepted) ON school_questions FROM school_worker;
GRANT SELECT (id, prompt, rubric, max_marks, fingerprint) ON school_questions TO school_worker;
GRANT SELECT (attempt_id) ON school_reviews TO school_worker;
GRANT SELECT ON school_ai_permissions TO school_api, school_worker;
GRANT SELECT, UPDATE (state, result, lease_id, lease_until, next_run_at, tries) ON school_jobs TO school_worker;
-- The application may insert replies, but may never reparent an existing post.
REVOKE ALL ON school_question_ratings, school_community_posts FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT, UPDATE (stars,changed_at) ON school_question_ratings TO school_api;
GRANT SELECT,INSERT,UPDATE (state,featured,review_note,reviewer_id,revision,changed_at) ON school_community_posts TO school_api;
GRANT SELECT,INSERT,UPDATE (saved,helpful,reported,changed_at,helpful_since) ON school_community_interactions TO school_api;
GRANT SELECT, INSERT ON school_card_checks TO school_api;
GRANT SELECT, INSERT ON school_peer_checkpoints TO school_api;
GRANT SELECT, INSERT ON school_relay_lessons TO school_api;
GRANT SELECT, INSERT, UPDATE (revision,state,topic,title,body,submit_request_id,updated_at,parent_id)
ON school_card_drafts TO school_api;
-- Optional guide codes share their attempt's immutable, API-only permissions.
GRANT SELECT, INSERT ON school_daily_paths, school_daily_checks TO school_api;
GRANT SELECT, INSERT ON school_chapter_checks TO school_api;
-- Chapter 2 uses append-only receipts, separate from the Chapter 1 schedule.
REVOKE ALL ON school_network_checks FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT ON school_network_checks TO school_api;
GRANT SELECT, INSERT ON school_recall_checks TO school_api;
REVOKE ALL ON school_paper_checks FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT ON school_paper_checks TO school_api;
-- Checks on a teacher review are append-only and never enter grading.
REVOKE ALL ON school_feedback_checks FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT ON school_feedback_checks TO school_api;
-- Edits preserve the original submission. Only flags can be removed by the API.
REVOKE ALL ON school_homework_edits, school_question_flags FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT ON school_homework_edits TO school_api;
GRANT SELECT, INSERT, DELETE ON school_question_flags TO school_api;
-- Acknowledgements contain only the learner, attempt, teacher revision and time.
REVOKE ALL ON school_feedback_reads FROM PUBLIC, school_api, school_worker;
GRANT SELECT (tenant_id,learner_id,attempt_id,revision,read_at),
      INSERT (tenant_id,learner_id,attempt_id,revision), UPDATE (revision,read_at)
ON school_feedback_reads TO school_api;
-- Private homework saves do not enter marking, even after an assignment changes.
REVOKE ALL ON school_homework_drafts FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT, UPDATE (assignment_key,revision,answer,updated_at)
ON school_homework_drafts TO school_api;
-- The API owns autosaves and sealing. Workers receive only submitted attempts.
REVOKE ALL ON school_timed_sessions, school_timed_items, school_timed_marks
    FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT ON school_timed_sessions, school_timed_items, school_timed_marks TO school_api;
GRANT UPDATE (status, revision, position, closed_at) ON school_timed_sessions TO school_api;
GRANT UPDATE (answer, flagged) ON school_timed_items TO school_api;
GRANT SELECT, INSERT, UPDATE (cancelled_at) ON school_followups TO school_api;
REVOKE ALL ON school_quick_checks FROM PUBLIC, school_api, school_worker;
GRANT SELECT, INSERT, UPDATE (cancelled_at,answered_at,correct,answer_digest,answer_request_id)
ON school_quick_checks TO school_api;
