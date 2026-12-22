# v0.65 school deployment and recovery

**v0.64 → v0.65 retains schema 34, grants and gateway rules.** Verify the encrypted backup in isolation. Deploy the API, worker and school assets together. Use the [release checks](#v065-release-checks) and retain the matching v0.64 images for [rollback](#roll-back-from-v065).

**v0.63 → v0.64 retains schema 34 and the same grants.** Keep the current images, gateway configuration and encrypted backup available. Verify an isolated restore. Deploy the matching API, web assets and worker together. Regenerate the [student gateway](internet/README.md) and verify **94 allowed method and path pairs and 266 denial checks**. Complete the [release checks](#v064-release-checks) before reopening either entrance. See [rollback to v0.63](#roll-back-from-v064).

The student can compare a flagged question with their previous work. Only an explicit comparison reads the previous answer and any published teacher feedback for this review. A retry in this workspace stays in page memory. Keep request and response capture off. The comparison uses existing student access checks and requires no new tables.

**v0.62 → v0.63 requires migration from schema 33 to 34.** Close both entrances, drain jobs and stop writes. Retain the old images, configuration, gateway, question bank and secret references. Verify an isolated restore of the encrypted backup. Allow time for a constraint scan of daily paths. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) to apply the migration and [grants](grants.sql). For an upgrade from schema 33, also complete the [schema 34 checks](#v063-release-checks) and read the [rollback safeguards](#roll-back-from-v063).

- The API can append and read revisions in `school_homework_edits`. Each edit belongs to one submission owner. The original answer and all edits are sensitive. Keep them out of analytics, request logs and external services.
- `school_question_flags` stores a student's own bookmarks. The API can read, insert and delete these rows. The worker and public roles have no privileges on either new table. Review retention, subject access and erasure procedures for both tables.
- Each daily path has three `start_variants`. Existing rows read as three zeros. One slot can instead begin with a short item selected after a missed feedback check. All-zero plans retain their previous behaviour. Keep the generator versions, topic keys and stored plan together during restore.

## Public code and private school data

Build from a reviewed commit in the [public GitHub repository](https://github.com/haoni0818/cs-learning-platform). The source and commit history include answers and explanations for 24 Chapter 1 and 18 Chapter 2 practice items. All 42 are open for revision. Exclude them from assessments requiring secrecy. Contributors can propose changes in this repository using synthetic data.

School IT controls deployment and accounts. Keep credentials, rosters, submissions, database backups, original exam papers, mark schemes and the licensed bank outside Git, including issue attachments and pull requests. Give public pull request jobs synthetic fixtures and no access to school credentials or live systems.

## Previous upgrades

**v0.61 → v0.62 requires migration from schema 32 to 33.** Close both entrances, drain jobs and stop writes. Preserve the previous images, gateway, bank, configuration and secret references. Verify an isolated restore of the encrypted backup. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) to apply the migration and [grants](grants.sql). Release the API, worker, matching practice items and web client together. The v0.62 gateway used 90 allowed method and path pairs and 210 denial checks. Complete the [release checks](#v062-release-checks) and review [rollback](#roll-back-from-v062) before admitting students.

Schema 33 adds `school_feedback_checks` for short practice after teacher feedback. Each receipt references the learner's own attempt and an existing teacher revision. Tries 1 through 3 have separate keys. Only one pass is allowed per attempt and revision. Each request identifier is unique within the learner's class account. `school_api` can read and append receipts. Deny updates, deletes, worker access and `PUBLIC` access. There is no backfill.

Receipts store a 32-byte answer digest and the result. Protect these as student records even though the table contains no raw response. Keep request URLs, tokens and request or response bodies out of logs and analytics. Include receipts in retention, backup and erasure plans before removing their referenced reviews or attempts. Practice and read acknowledgements are independent of marks.

**v0.60 → v0.61 requires migration from schema 31 to 32.** Close both entrances, drain jobs and stop writes. Preserve the previous images, gateway, bank, configuration and secret references. Verify an isolated restore of the encrypted backup. Allow time and disk space for a unique index on `school_attempts`. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) for migration and [grants](grants.sql). Deploy the matching API, worker and client. The archived v0.61 gateway had 88 allowed method and path pairs and 184 denial checks. Complete the [release checks](#v061-release-checks) and review [rollback](#roll-back-from-v061) before reopening.

Schema 32 adds `school_feedback_reads`. The database verifies that each attempt belongs to the specified class and learner and that the teacher revision exists. Pre-existing reviews and marks stay unchanged. No read history is inferred. Earlier eligible teacher feedback may therefore appear unread on first use. Treat timestamps and review identifiers as private student records. A read acknowledgement does not establish that the learner understood the feedback.

The API may select all five named columns, insert only `tenant_id`, `learner_id`, `attempt_id` and `revision`, and update only `revision` and `read_at`. The database sets the initial timestamp. No API deletes, worker access or `PUBLIC` access are needed. Keep request bodies and identifiers out of logs. Include these markers in school-approved retention and erasure plans before removing the referenced reviews or attempts.

**v0.59 → v0.60 requires migration from schema 30 to 31.** Confirm the final v0.59 schema includes both ratings and reply links. Close both entrances, drain jobs and stop writes. Retain the previous images, gateway, bank, configuration and secret references. Encrypt and restore the backup in isolation. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) for migration and [grants](grants.sql). Release the API, worker and editor together. The v0.60 gateway had 87 allowed method and path pairs and 174 denial checks. Complete the [release checks](#v060-release-checks) before reopening. Review [rollback](#roll-back-from-v060) before accepting drafts.

Schema 31 adds `school_homework_drafts` with one working copy per class, learner and question. There is no backfill. The assignment key and revision separate later assignments and prevent stale edits. The API can read, insert and update only `assignment_key`, `revision`, `answer` and `updated_at` on an existing row. Deny API deletes, worker access and `PUBLIC` access. Student ownership and active assignment checks run in the application. Student and teacher HTTP handlers share the API connection pool, so the database grants alone do not enforce account separation.

Protect draft text as private student work. Keep log capture of bodies, query strings and credentials off at all ingress, monitoring and tracing layers. The dedicated Compose database disables logging of bind parameters and uses terse error logs. Verify these settings on managed databases. Encrypt storage and backups, and set a retention policy for cancelled assignments, cleared records and archives. A cleared text field preserves the revision and does not erase previous backups.

**v0.58 → v0.59 requires migration from schema 29 to 30.** Close both entrances, drain jobs and stop writes. Preserve the previous images, gateway, configuration, question versions and secret references. Encrypt the backup and verify a restore in isolation. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) to apply the migration and [grants](grants.sql). Release the application, worker, web client and approved question files together. The archived v0.59 gateway had 85 allowed method and path pairs and 150 denial checks. Complete the [release checks](#v059-release-checks) before reopening. See [rollback](#roll-back-from-v059).

Schema 30 widens the unit check on private paper receipts. Reserve a maintenance window for exclusive locks, table validation and the new indexes on community posts. Existing Chapter 1 rows keep unit 1–6. Only the database uses 101–109 for Chapter 2. The API accepts Chapter 2 units 1–9 for answers. Existing receipt keys and role privileges stay unchanged. Protect answer digests as student data, including in backups.

Schema 30 also adds `school_question_ratings` and nullable `school_community_posts.reply_to`. A composite foreign key confines replies to the same class and question. A revision still uses `parent_id` independently. Each learner can rate a question once per class and replace that rating. The API may select and insert ratings and update only `stars` and `changed_at`. It may select and insert a reply link, but cannot change it. The worker and `PUBLIC` must have no access. Include ratings and replies in the school's retention and erasure procedures.

Use the reviewed v0.59 package with the matching application image digest. The earlier, unreleased paper-only build also used schema number 30. Do not reuse its test database or gateway. Start a fresh disposable instance or restore a verified schema 29 copy in isolation. Preserve any existing work for reconciliation.

### Previous upgrade

**v0.57 → v0.58 requires migration from schema 28 to 29.** Close both entrances, drain jobs and stop writes. Keep the previous images, question files, secrets and configuration. Encrypt the backup and verify a restore in isolation. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) to apply the migration and [grants](grants.sql). Deploy the API, worker and web app together. Regenerate the [student gateway](internet/README.md) with the two authenticated Chapter 2 routes. The archived v0.58 gateway had 84 allowed method and path pairs and 110 denial checks. Run the [release checks](#v058-release-checks) before reopening. See [rollback](#roll-back-from-v058).

Schema 29 adds the private `school_network_checks` table. Give `school_api` only `SELECT` and `INSERT` privileges and give neither `PUBLIC` nor `school_worker` any access. Receipts include class and learner identifiers, request ID, unit, step, attempt, skill, variant, version, result, answer digest and timestamp. The three choices make the answer recoverable from the digest and request ID. Apply the school's personal data controls to storage, logs, backups, retention and deletion. The pilot provisioning tool rejects databases containing these receipts.

**v0.56 → v0.57 retains schema 28, grants and the student gateway rules.** Close both entrances, drain jobs and stop writes. Verify an isolated restore of the encrypted backup. Replace the API, worker and web client together. Keep the existing student route and check that `GET /v1/recall?warmup=true` preserves the query string. Use the gateway checks for the target release. Run the [release checks](#v057-release-checks) before reopening. See [rollback](#roll-back-from-v057).

**v0.55 → v0.56 retains schema 28, grants and the student gateway rules.** Close both entrances, drain jobs and stop writes. Verify an isolated restore of the encrypted backup. Replace the API, worker and web client together. Keep `GET /v1/teacher/daily-review` behind the private teacher entrance. Use the access checks for the target release. See [rollback](#roll-back-from-v056).

**v0.54 → v0.55 retains schema 28 and database grants.** Close both entrances, drain jobs and stop writes. Verify an isolated restore of the encrypted backup. Replace the API, worker and web client together. Regenerate the [student gateway](internet/README.md) to permit authenticated reads of `GET /v1/daily-path/history`. Use the gateway checks for the target release. See [rollback](#roll-back-from-v055).

**v0.53 → v0.54 keeps schema 28, grants and gateway rules.** Close both entrances, drain jobs and stop writes. Encrypt the final backup and verify an isolated restore. Update the API, worker and web client together, including the matching review generators. Use the gateway checks for the target release. New scheduled reviews can make the data incompatible with v0.53. See [rollback](#roll-back-from-v054).

**v0.52 → v0.53 requires migration from schema 27 to 28.** Close both entrances, drain marking requests and stop writes. Keep the old images, configuration, secrets and question bank. Encrypt the final backup and verify an isolated restore. Follow [first start or in-place upgrade](#first-start-or-in-place-upgrade) to migrate and reapply [role grants](grants.sql) before starting the new API and worker. Deploy the matching web client and regenerate the [student gateway](internet/README.md) in the same maintenance window. Run the target release’s checks before reopening.

Schema 28 adds the private `school_quick_checks` table. Grant `school_api` only `SELECT`, `INSERT` and column-level `UPDATE` on `cancelled_at, answered_at, correct, answer_digest, answer_request_id`. Neither `PUBLIC` nor `school_worker` should have access. Treat assignment records, results and answer digests as personal data in backups and retention procedures. Short answers have few possible values. Keep request bodies out of logs.

**v0.51 → v0.52 retains schema 27.** Keep the same grants and gateway rules. Deploy the matching web client, API and worker together. The student progress query uses the existing transfer route with an opt-in query parameter. If upgrading from schema 26 or earlier, complete the migration below.

**v0.50 → v0.51 requires migration from schema 26 to 27.** Stop writes, encrypt the backup and verify an isolated restore. Retain the original images, configuration and question bank. Use the migration and [role grants](grants.sql) below. Deploy the web app, API, worker and student gateway together. The v0.51 proxy preflight covered 78 allowed method and path pairs and 44 denial checks. Keep ports 8000, 18050–18062 and 18086 local. See [school IT handover](../SCHOOL-IT.md) for identity and access requirements.

The API needs `SELECT` and `INSERT` on `school_timed_sessions`, `school_timed_items` and `school_timed_marks`. Grant `UPDATE` only on session columns `status, revision, position, closed_at` and item columns `answer, flagged`. The marking worker has no access to these three tables. Protect saved answers, flags and marking links under school backup, retention and deletion rules. The weekly class challenge reads existing community records.

**v0.49 → v0.50 kept schema 26 and existing grants.** The release included `paper_variants.py`, next-day review and `GET` and `POST` on `/v1/recall/practice`. Its proxy preflight covered 70 allowed pairs and 44 denial checks.

**v0.48 → v0.49 requires a migration from schema 25 to 26.** Keep the project name and existing volumes. Close ingress, let marking and writes finish, then stop the old API and worker. Encrypt the backup and verify recovery in a separate database. Retain the old code, question bank, configuration and images. Run the migration below and reapply the [grants](grants.sql). Update the web app, API, worker and student proxy configuration together. Complete acceptance checks before reopening access. For older releases, also review the historical changes below and use the target release's full migration program.

- This release adds `school_paper_checks` and the unique index `school_paper_pass` for successful attempts. The API needs only `SELECT` and `INSERT`. The marking role has no table privileges. Receipts contain the school account identifier, question, part, attempt count, correctness, request ID, answer digest and time. The set of possible answers is small, so treat digests as personal data. Include them in school backup, retention and deletion procedures.
- The source and its commit history are public. Anyone can read the 42 practice answers and explanations. Use separate confidential material for secure assessments. Deploy `paper_practice.py`, `paper_drills.py`, `web/school-ui/paper-drill.js` and `paper-drill.css` with the other changes. Verify the published question images and hashes against the matching version. If an image is missing or its version changes, inspect the catalogue first. Never bypass validation manually.
- The v0.49 student gateway added `GET /v1/paper-drill` and `POST /v1/paper-drill/check`. Its historical [proxy preflight](internet/README.md) covered 68 allowed method and path pairs and 44 denial checks. Use the v0.65 counts in the [release checks](#v065-release-checks) for this deployment. Teacher endpoints remain private.

**v0.47 → v0.48 keeps schema 25 and existing role grants.** Preserve the original project name, protected question bank, secrets and volumes. Back up and verify recovery before upgrading the application, worker and web assets. Keep existing student profiles intact. Teacher reports must use the private gateway. The student learning path uses the existing student endpoint, so the public allowlist stays unchanged.

**Upgrades from v0.46 or earlier must pass through schema 25.** Keep PostgreSQL 17. Close ingress, wait for writes to finish and stop the API and marking worker. Keep the previous images and configuration. Encrypt the database backup and verify recovery in a separate database. Follow the deployment procedure below to run the [migration](../production_store.py) and reapply the [role grants](grants.sql). For this upgrade step, confirm that `SELECT max(version) FROM school_schema` returns 25 before switching the API, worker and static files together. Never run old and new instances side by side. No additional model permissions or configuration variables are required.

- Schema 25 adds `school_recall_checks`, `school_recall_latest` and `school_daily_missed`. The API can only read and insert review receipts. The marking role has no access. Leave source records unchanged and do not backfill them. Deploy `recall.py` and all school web assets with the new service. Use the private teacher address for administration. Keep preview middleware off the public student gateway.
- [Pilot deployment and acceptance](../SCHOOL-IT.md) · [Start with empty profiles](PILOT.md) · [Student HTTPS gateway](internet/README.md)

### v0.46 self-check questions

- Schema 24 adds a nullable `guide_code` to both `school_chapter_checks` and `school_daily_checks`. Leave historical values null. Never backfill them automatically. The API can only read and insert. The marking worker cannot read or modify either column. Receipt digests and hints are private learning data.
- Deploy `mistake_guide.py`, `daily_items.py`, `chapter_run.py`, `daily_path.py`, `production_store.py`, `production_api.py`, `deploy/grants.sql`, `deploy/recovery_drill.py`, `web/school.html` and the school assets `mistake-guide.js`, `mistake-guide.css`, `chapter-run.js` and `daily.js` together. Preserve question type order and seed rules. Check that browsers have refreshed their caches.

### v0.45 Chapter 1 short practice

- `school_chapter_checks` records valid submissions for Chapter 1 short practice. The API has only `SELECT` and `INSERT` privileges. The marking process has none. Earlier exams, flashcards and daily challenges do not automatically count towards completion. Deploy `chapter_run.py`, `production_store.py`, `production_api.py`, `deploy/grants.sql`, `web/school.html`, `web/school.js` and the school assets `chapter-run.js`, `chapter-run.css`, `chapter-flag.svg` and `study-plan.js` together. Check static files and browser caches.

### v0.44 contribution revisions

- Two nullable `parent_id` columns link revisions to their originals. Composite foreign keys enforce the same class and author. `school_community_one_successor` permits at most one successor per original. Do not infer links between historical contributions. The API can read and insert contribution links and can read, insert and update draft links. The marking role cannot access either column.
- Keep `school_card_drafts`. Grant `school_api` only `SELECT`, `INSERT` and column-level updates to `revision,state,topic,title,body,submit_request_id,updated_at,parent_id`. Never grant deletion, ownership changes or draft ID changes. The marking worker should have no draft table privileges.
- For manual deployments, replace `production_store.py`, `production_api.py`, `community.py`, `card_drafts.py`, `deploy/grants.sql`, `web/school.html` and the files `community.js`, `card-drafts.js`, `card-drafts.css`, `resubmit.js` and `resubmit.css` in `web/school-ui/` together. Check that all other assets match the release. Check proxy and browser caches.

## Historical upgrades

For v0.40 and earlier, apply migrations in order through schema 20 before upgrading to 21. The version numbers below apply only to the historical steps indicated.

**v0.41 → v0.42 keeps schema 20.** Retain the previous images, configuration and question bank. Verify backup recovery. No new DDL, database grants, configuration variables or model permissions are needed. Switch the API, marking worker and web app together and clear caches. Before running upgrade checks, confirm that `SELECT max(version) FROM school_schema` still returns 20.

For manual packages, include [writer_impact.py](../writer_impact.py), [impact_evidence.py](../impact_evidence.py) and `writer-impact.js`, `writer-impact.css` and `impact.svg` from `web/school-ui/`. Update the API, web entry point, community scripts and deployment configuration together. Flashcard impact is recalculated on each read without storing copies of classmates' marks. Rolling back to v0.41 does not require a database restore.

**v0.40 → v0.41 requires a migration from schema 19 to 20.** Keep PostgreSQL 17. Pause ingress, finish active marking and stop writes. Keep v0.40 images, configuration and the question bank in a controlled location. Back up the entire schema 19 database as described below and verify recovery in a separate database. After migration and grants succeed, switch the API, worker and static files together and clear stale caches. You cannot switch directly back to v0.40 on schema 20.

The [migration](../production_store.py) adds `school_relay_lessons` to store each class's weekly card selection revisions. Teachers retain control of publication. Example cards reuse the built-in catalogue, flashcard self-checks and community events. No new configuration variables, scheduled jobs or model permissions are required. For manual packages, include [relay_lesson.py](../relay_lesson.py), `web/school-ui/relay-lesson.js` and `web/school-ui/relay-lesson.css`. Replace the API, migration, [role grants](grants.sql), web app, community scripts and class relay scripts together.

**v0.39 → v0.40 requires a migration from schema 18 to 19.** The [migration](../production_store.py) adds `school_peer_checkpoints` and an index for queries by class and start time. Older self-checks record only the date. Do not infer exact start times. The migration leaves historical checkpoints unfilled. For manual packages, include [peer_checkpoint.py](../peer_checkpoint.py) and `peer-checkpoint.js`, `peer-checkpoint.css` and `checkpoint.svg` from `web/school-ui/`. Replace the API, migration, [role grants](grants.sql), web entry point and related scripts together.

**v0.38 → v0.39 keeps schema 18.** Class relay reuses contribution and self-check records. No new tables, badge backfill or new grants are required. For manual packages, include `class_relay.py` and `class-relay.js`, `class-relay.css` and `relay.svg` from `web/school-ui/`. Replace `community.py`, `card_path.py`, `production_api.py`, the web entry point, community scripts and home scripts together. Clear stale proxy assets and confirm that signed-in students and teachers can open `/#relay`.

**v0.37 → v0.38 keeps schema 18.** No data migration, backfill or new grants are needed. Release the API, worker and web app together. For manual packages, include `today_focus.py` and `today-focus.js`, `today-focus.css` and `study-tools.svg` from `web/school-ui/`. Update the student path, flashcards, weekly report, badges, web entry point and navigation modules together. Clear stale proxy assets and confirm that the home page loads today's focus.

**v0.36 → v0.37 keeps schema 18.** Switch the application and web app together. For manual packages, include `exam_badges.py` and `exam-badges.js`, `exam-badges.css` and `medals.svg` from `web/school-ui/`. When rebuilding, replace all changed files, including question selection, student home, mark notifications and past-paper navigation.

**v0.35 → v0.39 requires a migration from schema 17 to 18.** Keep PostgreSQL 17. Stop writes and back up first. After a successful migration, switch the API, worker and web app together. Existing Chapter 1 bookmarks and self-checks, class card UUIDs, contributions, marks and current daily challenges remain usable without backfilling, remarking or reimporting profiles. The v0.35 API cannot take over schema 18 directly. Before upgrading, verify that the schema 17 archive can be restored independently. See [Practice and scoring rules](../README.md).

The schema 17 → 18 migration in [production_store.py](../production_store.py) replaces `school_community_interactions_check`. Built-in cards retain a null `post_id`. More card ID formats can be bookmarked, while helpful votes and reports remain disabled for these cards. Class cards still require a foreign key and an `item_id` equal to the contribution UUID as text. The constraint update locks the table and validates existing rows. Schedule a maintenance window. If migration fails, keep writes stopped while checking the current version, constraint name and error. Never delete data, skip validation or change the version number manually.

Apply older migrations in sequence. Schema 14 → 15 adds follow-up tasks, notification triggers and the interaction time `helpful_since`. Schema 15 → 16 adds the follow-up topic `focus_topic`. Schema 16 → 17 adds nullable `part_scores jsonb` to `school_reviews`. Never invent part marks for older reviews. Each new breakdown stores only part labels and awarded marks. Maximum marks come from the verified mark table for the corresponding question.

## Release and packaging

Replace the API, marking worker and static files together. Standard deployments use the original mark scheme without a second pass. The worker can use the school's marking policy and one automatic recheck as described in [Marking settings](../OPENAI_GRADING.md).

The `cs-learning-school:0.65` image packages the Python modules in the project root and the school web app according to the [Dockerfile](Dockerfile) and [build file list](Dockerfile.dockerignore). For manual upgrades, include `daily_network.py`, `homework_daily.py`, `homework_skills.py`, `homework_edits.py`, `question_flags.py`, `web/school-ui/flag-review.js`, `web/school-ui/flag-review.css`, `web/school-ui/navigation.js`, `feedback_checks.py`, `feedback_items.py`, `web/school-ui/feedback-check.js`, `web/school-ui/feedback-check.css`, `feedback_reads.py`, `followups.py`, `homework_drafts.py`, `web/school-ui/homework-editor.js`, `web/school-ui/homework-editor.css`, `community.py`, `network_papers.py`, `network_papers_a.py`, `network_papers_b.py`, `network_transfer_a.py`, `network_transfer_b.py`, `paper_practice.py`, `chapter_class.py`, `network_run.py`, `network_items.py`, `chapter_run.py`, `study_growth.py`, `production_store.py`, `production_api.py`, `web/school.html`, `web/school.js` and all matching school assets including `network-run.js`, `network-run.css` and `signal-hill.svg`. Include `teacher_daily.py`, `teacher_lessons.py` and the `daily-brief.js`, `daily-brief.css`, `class-screen.js` and `class-screen.css` files in `web/school-ui/`. Include the matching `recall.py`, `student_path.py`, `daily_path.py`, `daily_history.py`, `daily_quick.py`, `daily_quick_other.py`, `quick_checks.py`, `quick_check_items.py` and school assets. Manual upgrades from v0.35 require the flashcard impact, example card, past-paper checkpoint, relay, daily focus and badge files listed above. Also include `as_cards.py`, `cards_systems.py`, `cards_software.py`, `cards_programming.py`, `card_path.py` and `card-trail.js`, `card-trail.css` and `trek.svg` from `web/school-ui/`. Replace all modified files together. Update `starter_cards.py`, `web/school-ui/community.js`, `web/school-ui/community.css`, the creation studio, topic catalogue and all daily challenge modules. Never route requests to old and new API versions at the same time.

PostgreSQL 17 stores learning records and account sessions. Ordinary study has no shared student seat limit. Redis 8 enforces rate limits and manages private voice tickets and leases. The private service allows five simultaneous calls across all workers and one call per learner. The server uses the OpenAI Responses API for text tutoring and suggested marks, and the Realtime API for two-way voice. PostgreSQL and Redis listen only on the internal network. The API and marking worker can reach OpenAI through the `ai_egress` network. School network policy can restrict model traffic to `api.openai.com:443`.

## First start or in-place upgrade

Run Compose from the project source root on a Linux host. HAProxy forwards host address `127.0.0.1:8000` to the internal ASGI service for the school's HTTPS reverse proxy on the same host. The default project name `cs-learning` keeps existing volumes in use. Back up and verify recovery before upgrading. For separate acceptance tests or drills, choose a different project name with `-p` or `COMPOSE_PROJECT_NAME`. Set separate values for `SCHOOL_API_PORT` and `SCHOOL_SECRET_DIR` to keep existing volumes and services isolated.

Set `SCHOOL_SECRET_DIR` to a protected absolute path outside the source tree. For a new deployment, the school's secrets manager can inject the real `OPENAI_API_KEY` into the deployment process. Run `python3 deploy/prepare_secrets.py "$SCHOOL_SECRET_DIR"`. The script creates a new directory with mode `0700`, generates PostgreSQL and Redis credentials and writes the project key to `openai_project`. Without an injected API key, the file remains empty so you can verify the private manual marking workflow. When upgrading an existing secrets directory, retain the database and Redis credentials and add a separate `openai_project` file mounted only in the API and worker. Recreate the affected containers after updating files or rotating credentials. See [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets).

First select `CATALOG_DIR` or `CATALOG_FILE` as described in the question bank and accounts section below. Keep the published question bank path. Run all commands below in the same shell. Use this function to preserve mounts. Omit the second `-f` and its filename only for a new, empty environment without a question bank.

```sh
compose_school_catalog() {
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml "$@"
}
compose_school_catalog config --quiet
```

**For an existing deployment, schedule a maintenance window.** Save the previous image digests, code, question bank and configuration. Verify that a backup can be restored. In the old project, pause ingress, close existing connections and allow dispatched marking jobs to finish. Confirm that no outbound requests are in progress or awaiting verification. Stop the old API and worker, keep PostgreSQL available and take a final backup while writes are stopped. Retain this pre-upgrade archive for rollback.

```sh
compose_school_catalog stop ingress api worker &&
  sh deploy/backup.sh "$BACKUP_DIR"
```

**For first startup or after a successful backup with writes stopped**, confirm the project name, secrets directory, image and mounts from the v0.65 source root. Then run the following commands. For a new deployment, keep external and student access closed until the question bank is published and accounts are configured. After an upgrade, stay in maintenance mode until the upgrade checks below are complete.

```sh
compose_school_catalog config --quiet &&
  compose_school_catalog up -d --build --wait &&
  compose_school_catalog ps -a
curl --fail "http://127.0.0.1:${SCHOOL_API_PORT:-8000}/health/ready"
```

The base stack has six services. The migration container uses `school_owner` to create tables and apply grants, then exits. The API and worker use separate database roles. Readiness checks cover PostgreSQL and Redis. Verify the OpenAI account, model permissions and live output separately. Adjust API processes and connection pool size with `SCHOOL_API_WORKERS` and `SCHOOL_PG_POOL_SIZE`. After Redis restarts, a 35-second safety window applies before voice sessions can be re-established.

The Compose `migrate` service runs the [migration](../production_store.py) and [role grants](grants.sql) in one transaction. For manual deployments, complete both steps as the owner before starting the application. On `school_reviews`, the API role can only read and insert rows. The marking worker can read only `attempt_id`. Internal roles must never serve as student or teacher database logins.

On `school_relay_lessons`, only the application role `school_api` receives `SELECT` and `INSERT` privileges. The marking worker has no access. The application verifies teacher roles. The primary key is `(tenant_id, week_start, revision)`. Each `request_id` must be unique within its class. Submissions only append new revisions. The database constrains Monday dates and card ID arrays. The API also checks that cards belong to the current week's chapter and cover distinct topics. The table stores no personal student or teacher fields or card text. When extending the built-in card catalogue, update the database card ID constraint at the same time.

On `school_peer_checkpoints`, `school_api` has only `SELECT` and `INSERT` privileges. The marking worker has no access. The primary key prevents duplicate combinations of class, student, Monday date and topic. Each question ID must also be unique per student that week. Question IDs reference `school_questions`. Self-check receipts reference `school_card_checks` through the combination of class, student and `card_request_id`. The database records the start time using `clock_timestamp()`.

## Access boundaries and privacy

- **The authenticated `tenant_id` defines the class boundary.** Teachers can review every contribution under that identifier. Year group, display name, teaching group and personal question sets do not further restrict sharing. Assign a separate random UUID to each class that needs isolation. Check the identifiers used for imported profiles, teacher credentials, student invitations and AI permissions. If one identifier currently covers several classes, confirm that sharing between them is permitted before opening access.
- Run `production_api:app` at school and require HTTPS for sign-in. Never expose the role-switching `desktop.preview:app` on an internal or public network. Student browser sessions enforce same-origin checks. The proxy must preserve the original `Host`, `Origin`, `Sec-Fetch-Site` and `X-CS-Session-Tag` headers. Disable shared caching for all personal responses and community lists. Do not log cookies, tokens, request bodies, moderation comments or response content.
- Community endpoints omit author names and school student numbers. The database still holds school identifiers for contributors and participants, along with submission text. Withdrawal, reporting and removal change visibility only. Include contributions, moderation comments, self-checks and past-paper checkpoint records in the school's personal data access, retention and deletion procedures. Once a report hides content, later requests no longer return it publicly. Content already displayed on someone else's device cannot be recalled.
- Contributions must be plain text. The service screens common identity fields, contact details, links and HTML tags. Local preview can also match its local name mapping. The school deployment lacks that local roster. Before approval, teachers must check privacy, accuracy, relevance to the question, AS chapter and topic assignment, and restrictions on source material. Pay particular attention to flashcards that could reveal answers early. Creation, submission, moderation and practice statistics stay within the school and use no external models.

## v0.65 release checks

Use synthetic student and teacher accounts on the isolated staging service.

1. Check the v0.65 image, readiness, schema 34 and existing grants. Run the [gateway preflight](internet/README.md) with FastAPI and verify **94 allowed method and path pairs and 266 denial checks**.
2. Open a personal Chapter 1 session through `GET /v1/card-session` with `mode=next&chapter=1`, then try `mode=topic` with a Chapter 1 topic. For each built-in Chapter 1 card, verify `concept.front`, `concept.back` and the Boolean `concept.example` alongside the original `id`, `title` and `body`. Reveal a worked example where available. Opening the card or example alone must leave its rating unchanged.
3. Rate a previously bookmarked card. Reload and check its existing ID, personal bookmark and rating receipt. Confirm a second account's history stays separate. Verify a class activity and a teacher assignment still use the original content. Repeat the [v0.64 checks](#v064-release-checks) using the current image.

## v0.64 release checks

Use two synthetic student accounts and a separate private teacher session. Keep the staging environment isolated.

1. Verify readiness, schema 34, a matching v0.64 image and [student gateway](internet/README.md). Confirm that both flag review assets load and that authenticated requests for a single supported question reach the API. Reject requests from a signed-out browser or a teacher.
2. Flag a question with a published mark. Open the review on a phone. Type a distinctive synthetic answer. Verify the comparison request only starts on explicit student action. Inspect requests to confirm the temporary answer stays on the page. Compare against the learner’s latest eligible answer, including any edit, and its current published feedback.
3. Check a flag with no previous work, a question on hold and an active timed paper. Require no previous answer or feedback in those responses. A different student cannot retrieve another account’s work, even when both students flag the same question. Remove a flag in another tab and confirm a subsequent comparison fails closed.
4. Verify that the retry leaves the original submission, draft, feedback receipt, marks, review schedule and rewards unchanged. Only an explicit flag action may change the list. Repeat [the preceding checks](#v063-release-checks) using the current service version.

## v0.63 release checks

Run on the isolated staging copy with synthetic students. The first edit, saved flag or targeted daily plan restricts rollback.

1. Verify readiness, schema 34, matching v0.63 services and [restored privileges](#checks-by-restored-schema). Compare the previous daily plans and original answers with the protected snapshot. Check that old daily questions replay unchanged.
2. Submit assigned work to a teacher. Change an unmarked answer and replay the same request. Expect one new revision, the same attempt ID and an unchanged original. Another student and a different class cannot read or edit the answer. Confirm marked work and timed attempts cannot be changed. Keep the original teacher tab open while editing. A stale mark must fail, then a teacher can load the latest answer and publish once.
3. Flag and unflag a question on two devices. Repeat each request. Verify that another class and a second student see no change to their lists. Confirm no impact on scores or rewards.
4. Miss an eligible feedback exercise. Check a later daily challenge for at most one fresh homework item. Verify the selected prompt survives reopening the saved plan and the same check replays once. Reject stale or altered selectors. Retest the normal daily challenge without a selector.
5. Verify the [gateway](internet/README.md), including blocked query parameters and teacher-only services. Repeat the previous checks with current versions and counts.

## v0.62 release checks

Use a synthetic class and the approved bank in isolation. The first practice receipt, including an incorrect answer, prevents an in-place downgrade.

1. Confirm readiness, `SELECT max(version) FROM school_schema` returning 33 and session version `0.62`. Compare previous reviews and read markers with the protected source snapshot. Check both feedback practice assets, the gateway counts and [schema 33 recovery](#checks-by-restored-schema).
2. Use an eligible marked attempt with a supported skill and a lost mark. Confirm a wrong answer provides a hint and another device can resume. Replay the same request and confirm it uses no extra try. Verify a pass closes practice and three wrong answers exhaust a separate example.
3. Verify no assessment score or existing review changes. An unrelated student, another class and a teacher must not be able to submit the learner's check. Confirm private practice, full marks and an active timed sitting do not expose practice answers.
4. Publish a new review revision. A stale request must not affect it. Verify prior receipts remain tied to the earlier revision. Test concurrent submissions and confirm a single pass, with no duplicate receipt.
5. Verify rejection of missing sessions, wrong origins, invalid or duplicate selectors and queries on submissions. Repeat the earlier feature checks with the current version, schema and gateway counts.

## v0.61 release checks

Use isolated synthetic accounts and teacher-marked assignments. Keep live users out until the following checks pass.

1. Confirm `SELECT max(version) FROM school_schema` returns 32, readiness passes and `GET /v1/session` reports `0.61`. Compare attempt and review counts with the source before accepting traffic. Verify [schema 32 recovery](#checks-by-restored-schema) and the gateway counts above.
2. Publish teacher feedback on an assigned attempt. Check `GET /v1/followups?checks=true` lists its unread revision for the correct learner. Acknowledging that revision must remove its indicator on the next refresh across devices. Repeating the acknowledgement must preserve the timestamp and leave the mark unchanged.
3. Publish a second revision. Confirm it becomes unread, an acknowledgement for the old revision returns 409 and the newer indicator remains until the student sees the new feedback. Personal practice without teacher marking must never create a read receipt.
4. Verify another learner and a teacher cannot acknowledge the student's feedback. Check the public gateway denies missing credentials, the wrong origin, any query on `PUT /v1/feedback-read` and alternative methods. Confirm no feedback text goes into read receipts, URLs or monitoring.
5. Verify the earlier learning and homework checks below with the deployed image version, schema and gateway counts.

## v0.60 release checks

Use isolated synthetic assignments. A live draft row, even after clearing its text, prevents an in-place downgrade.

1. Confirm `SELECT max(version) FROM school_schema` returns 31, readiness succeeds and `GET /v1/session` reports `0.60`. Confirm both editor assets load. Verify [schema 31 recovery](#checks-by-restored-schema), grants and the gateway counts at the top of this guide.
2. Open an active assignment, save indented text with blank lines, reload and resume on another device. Verify an ordinary save creates no attempt, mark, worker job or external model request. Check a second student and teacher cannot retrieve the saved text.
3. Save an edit in one tab and try a different edit from the earlier version in another. Expect 409 with the saved copy intact. Clear the copy and verify an old edit cannot resurrect it. Cancelling and reassigning a question must not expose the old text.
4. Submit the exact saved answer with its current version for teacher marking. Check the student receives one receipt, a repeated request returns that receipt and the stored working text is cleared in the same transaction. Check a failed submission leaves the saved text intact.
5. Try the wrong origin, a missing session, a duplicate question selector and a query on the write route. Verify denial and check that no response text, identifiers, credentials or tokens appear in ingress logs. Use only synthetic examples for this check.
6. Run earlier feature checks as applicable with the current version, schema and gateway counts. Keep access closed until the school approves the identity, privacy and recovery checks.

## v0.59 release checks

Use synthetic accounts on an isolated copy of the approved question release. The first live Chapter 2 paper receipt, rating or reply prevents an in-place downgrade.

1. Verify readiness, matching v0.59 images, session version, grants and `SELECT max(version) FROM school_schema` returning 30. Compare Chapter 1 receipt counts with the pre-upgrade backup. Verify the [schema 30 restore checks](#checks-by-restored-schema).
2. Confirm `GET /v1/paper-drill` still returns Chapter 1. Request Chapter 2 with `?chapter=2` and open units 1 through 9. Check the source, question part, crop and targeted field against each approved paper. In the isolated copy, confirm a missing or mismatched image cannot earn a check.
3. Try a wrong answer and a correction. Repeat the identical request and confirm one receipt for that attempt. Refresh and verify the same learner can resume. Another account must see only its own progress. Check Today with `journey=true&networks=true`, the private teacher summary and unchanged grades and XP. Leave external AI disabled.
4. Check the student gateway blocks a repeated selector, `?unit=7`, `?chapter=2&unit=10`, a learner selector and a query on submission. Confirm anonymous requests cannot read a question and cross-origin requests cannot write.
5. Check that a student without a valid mark cannot rate a question, view its rating or reply. With a marked attempt, submit 4 stars and then 5. Confirm a single rating, no names or individual peer scores and no effect on marks. Reject 0, 6, extra fields and URL selectors.
6. Reply to a published contribution on the same question. Check the moderation queue privately and approve the reply. Verify a classmate with a valid mark can read the reply, while an outsider cannot. Hide the root post and check the reply disappears from the class feed. Confirm a revision keeps its original thread.
7. Run the earlier release checks below with the deployed version, schema and gateway counts from this section. Keep real users out until all checks pass.

## v0.58 release checks

Use synthetic learners and the [student gateway checks](internet/README.md). Keep the application private until the following checks and the earlier checks below pass.

1. Confirm that migration completed, `SELECT max(version) FROM school_schema` returns 29, readiness passes and `GET /v1/session` reports `0.58`. Check matching web, API and worker versions, application grants, both Chapter 2 indexes and a separate teacher entrance.
2. Sign in on two devices and open `#chapter2`. Check `GET /v1/chapters/2` and `?unit=1` through `?unit=10`. Each of the first nine topics has three steps. The final mixed challenge remains locked until all 27 steps pass. Confirm other accounts start with their own progress. A student cannot select another learner in either request.
3. Send `POST /v1/chapters/2/check` with `unit`, zero-based `step`, `tries`, zero-based `answer` and a fresh `request_id`. Reuse the same body and request ID to verify a safe replay. A conflicting retry or stale step must fail with 409. The API limits reads to 180 and checks to 90 per student per minute.
4. After one miss, confirm a hint and the same option order after reload. After two misses, confirm a different scenario without a solution to the new question. On passing, check the explanation and resume on the second device. A correct step counts towards check-in and leaves XP and exam marks unchanged. Finish the nine mixed questions and verify 36 passes without changing the Chapter 1 result.
5. Compare the Today journey with and without `&networks=true`. The optional query on `GET /v1/student-path?view=today&journey=true` must add only the signed-in learner's Chapter 2 summary. Check that the normal Chapter 1 flow still works.
6. Verify the [schema 29 recovery checks](#checks-by-restored-schema). Run the v0.57 checks below with the current release and schema values from step 1.

## v0.57 release checks

Use the [progress checks](../docs/PROGRESS.md) with synthetic work. Confirm different learners cannot see each other’s progress. A timed answer sealed yesterday and sent for marking today must retain yesterday’s study date in the transfer view.

1. For the archived v0.57 build, confirm that migration completed, `SELECT max(version) FROM school_schema` returns 28, readiness passes and `GET /v1/session` after sign-in reports `0.57`. Check matching API, worker and web builds and the private teacher boundary. Use synthetic accounts during acceptance.
2. In the mistake book, open extra practice on a scheduled or mastered skill. `GET /v1/recall/practice` takes `topic` and `skill`, plus optional `last` with the preceding practice nonce. It returns a different prompt with a hint and `nonce`. Send `topic`, `skill`, `nonce` and `answer` to `POST /v1/recall/practice` for correctness, a worked explanation and an optional reminder.
3. Both extra practice operations use read-only transactions. Confirm that a student cannot use them to preview a due or reserved question, change marks, earn a check-in or move a review date. Reload on 409 after a date or progress change. Verify that a stale nonce cannot reveal another student’s question.
4. Run the past-paper drill checks below. Use the [historical acceptance list](#historical-v048-upgrade-checks) for earlier features, substituting the current version, schema and gateway checks above.
5. Test seven simultaneous student accounts. Sign in on two devices, check saved progress, sign out on one and reset the account as teacher. Confirm the second device stays signed in until reset. Verify SSE reconnection on `GET /v1/attempt-events` and check that switching accounts clears the previous identity.
6. Save a timed answer and flag, resume on a second device and check that a stale save fails. Confirm that expiry or Finish seals answers without marking. Request teacher marking for nonblank answers and repeat the request. Check for one linked attempt per answer and a conflict on changing mode. AI marking requires a separate explicit choice and authorisation.
7. Check `GET /v1/community/quest` with three students marking a peer’s published work Helpful. Count distinct voters once since Monday at midnight in Shanghai. Undo a vote or withdraw the post and check the aggregate again. Verify class isolation and absence of names, rankings or bonus XP.
8. Assign a quick check privately after a Chapter 1 correction. Confirm one pending check per student, denial for another student and no solution before submission. Replay the same answer and request ID after a lost response. Verify one result, a worked solution and unchanged marks, check-ins and XP. Cancel a separate pending check and confirm that a stale submission fails.
9. Finish Daily three after missing two different skills in one step. Compare both entries and review dates with the same student's mistake book. Verify that extra practice leaves dates and marks unchanged. Reopen an older scheduled review and a new short one. Check that the original questions and solutions match in both cases.
10. Use two synthetic student accounts with different Daily three attempts. Check that `GET /v1/daily-path/history` covers today and the previous 27 Shanghai dates. Open a day and follow an earlier-round link for a step with more than eight rounds. Confirm both pages belong to the signed-in student, with no submitted answer text. Verify the service rejects teacher access and dates outside the window. Opening a question still in progress today or one matching a pending teacher check must keep the solution hidden. Confirm marks, XP, check-ins and review dates remain unchanged.
11. Test the [student proxy](internet/README.md) on the initial and paginated history queries. Verify it forwards the exact allowed parameters, requires a session cookie and rejects writes, account selectors and teacher paths. Confirm responses use `Cache-Control: no-store` and request details stay out of logs.
12. Check `GET /v1/teacher/daily-review` with two synthetic classes. Require 404 at the public student gateway even with a session cookie, 403 for an authenticated student at the internal API and a read-only result for the teacher's class. Exclude work before the last seven Shanghai dates. Check that repeated attempts count once per learner and skill and that completion requires three passed steps on one day.
13. Open individual details privately. Choose **Present question** and verify the classroom screen omits names, counts, progress, dates and individual work. Reveal the solution, then stop sharing before returning to the private report. Check that presentation and review leave marks, check-ins and practice dates unchanged.
14. Compare `GET /v1/recall` and `GET /v1/recall?warmup=true` through the student gateway. Verify the first still works for older clients. The second must preserve the exact query, require authentication and show only the signed-in student's warm-up progress. Test two synthetic students and a teacher. Opening either view must leave review dates, marks, XP and check-ins unchanged.
15. With more than three scheduled Chapter 1 skills due, check the earliest due skill first and a mix of topics where possible. Include a past-paper follow-up and a pending teacher check. Keep the pending check's question out of the warm-up. Verify up to three distinct answered skills count towards the daily goal. A miss counts once without advancing the review stage. Optional practice and other AS topics must leave that count unchanged. Check the same student on a second device and across midnight in Shanghai.

## v0.49 past-paper drill acceptance

Use a test class with the full question bank. Verify that `GET /v1/paper-drill` returns 24 parts in six groups. With a synthetic account, submit a wrong first answer, refresh, request a hint, correct the answer, repeat the request and resume on another device. Confirm that unfinished tasks and submissions awaiting marking in the same group block hints that would reveal answers. Check the teacher's follow-up count and correction history. Confirm that students cannot read teacher reports. School-side rules check drills without model calls. Drills award neither whole-question marks nor XP.

## v0.48 additions

- For students, `GET /v1/student-path?view=today&journey=true` returns the personal route and the past seven days of short practice, review and study days. Without parameters, the endpoint retains the previous response format. All values derive from existing records. There are no new write endpoints.
- For teachers, `GET /v1/teacher/chapter-class` is restricted to the teacher's own class. The review view uses student counts and distinguishes students who started but did not finish from those who never started. Students receive HTTP 403. The public proxy denies all teacher routes by default.
- Deploy `chapter_class.py` together with the `chapter-class`, `lesson-path` and `mobile-nav` styles and scripts in `web/school-ui/`. Confirm that the first student can sign out from More on mobile. Check the teacher's projection toggle and isolation between students.

## v0.47 API reference

### Check-ins and the mistake book

- `GET /v1/study-growth?view=checkin` returns the current student’s seven days for this week, today’s status and the streak. The server uses Shanghai dates. Recalculating marks can invalidate earlier activity. Clients cannot write check-in counts.
- `GET /v1/card-path?tracks=true` reads the chapter plan. `GET /v1/card-session?mode=next&chapter=1` reads Chapter 1 recommendations. The page defaults to Chapter 1. Older clients can still read the global queue without `chapter`.
- `GET /v1/recall` reads the personal review plan. `GET /v1/recall/summary` returns counts only. `GET /v1/recall/item?topic=Arrays&skill=4` retrieves a due question. `POST /v1/recall/check` takes `topic`, `skill`, `token`, `answer` and `request_id`. The token validates only the question and version. Authentication is still required. The server stores correctness and a verification digest, never the raw short answer. Identical retries are idempotent. Changed content, a stale window or a review that is not yet due returns 409. Invalid input returns 422 without using the daily attempt.

### Self-checks and correction review

- Chapter and daily checks return `guide` when the first valid incorrect answer to a fresh question matches exactly one known error pattern. It contains only the self-check options, zero-based correct index, explanation and suggested check. Self-checks have no separate write endpoint. Never infer the original mark from this field.
- Chapter reads use `current.guide` and daily reads use `steps[i].guide`. The top-level `guide` in `?guided=true` remains the daily recommendation array. Passed chapter steps can show the most recent matching method in `steps[i].reminder`, with `code`, `title` and `why`. Unmatched fields are omitted. Replay uses only the receipt for that attempt. Never infer a past error from current progress.

### Chapter 1 short practice

- Students use `GET /v1/chapter-run/summary` to read start status and pass counts by group. `GET /v1/chapter-run` suggests an unfinished unit from personal history. Select a unit with `?unit=1` through `?unit=7`. Unit 7 remains locked until all six earlier groups are complete. The two read endpoints share a limit of 180 requests per student per minute.
- `POST /v1/chapter-run/check` accepts `unit`, zero-based `step`, current `tries`, short `answer` and a fresh `request_id`. The limit is 90 requests per student per minute. Reuse the same ID and content on retry. A stale version or changed replay returns 409. Invalid format returns 422. Receipts are isolated by class and student and omit raw answers. Replay detection uses a digest of the request ID and short answer. The small answer space means this digest must be protected as potentially identifying data.
- Keep practice questions and answers out of application logs, proxy logs and external analytics. Disable shared response caching. Reconstruction depends on generator order in `daily_items.py`, random seeds and question type numbers in `chapter_run.py`. Preserve the old reconstruction rules for existing receipts before changing generation.

### Flashcard author feedback

[Author feedback](../writer_impact.py) is available only to authenticated, active students in the current class. Students can open My posts from `/#impact` or the creator studio. While visible, the page polls about every five seconds. The server limits reads to 90 per minute per class and student. The browser does not need notifications about classmates’ answers or changed marks. Disable shared proxy caching and keep response bodies out of logs.

The response includes `window_days=28`, `minimum=3`, `percent=80`, the author’s current published flashcard count `published` and three flags. `reached` means classmates practised together, `passed` indicates a successful exam check and `improved` indicates improvement on a different question. Each flag independently requires at least three distinct classmates. Improvement requires a previous result below target and a passing exam check. The previous result must be the latest in-school attempt on that topic in the 28 days before card practice and the first attempt on a different question family. The next read rechecks withdrawals, removals, mark changes, marking permissions and account status. In small classes, known participation may still reveal identities. See [evidence and limitations](../PRODUCTION.md).

### Exam badges

`GET /v1/exam-badges` computes badges for the student identified by the session in a read-only, repeatable-read transaction. It returns the Shanghai date, pass percentage, intervals in days, summary, recommended topic and topic states. It omits names, student IDs, answers, marking comments, authorisation references and attempt UUIDs. There is no badge write endpoint. Existing SSE mark updates trigger a fresh read.

- `summary.foundation`, `transfer` and `retained` count topics at or above levels one, two and three respectively. Use the latest valid teacher mark or authorised, validated AI mark. For mixed questions, verify the complete breakdown and apply the 80% threshold separately to each relevant part.
- `topics[].level` ranges from 0 to 3. `capacity` is the maximum supply for that topic in isolation, starting with a blank profile. The original question and variants in its family count as one fresh opportunity. History and profile records determine actual availability. Hide Start when there is no suitable question. While marking is pending, return `level=0` and hide the old pass sequence.
- `proof` holds valid pass evidence, `action` gives the next step and `target` names the available question and scope. Recheck before opening to avoid stale tasks after a mark changes. When several fresh questions are due, prefer those that are not reserved for future checks on other topics. If all candidates are reserved, keep the original due target.
- During integration, simulate teacher remarking, permission revocation and equal totals with different part marks. Check that growth and badge counts agree and that revoked marks no longer support badges. The teacher workspace must not read student badges through this endpoint.

### Routes and permissions

All endpoints derive class and user from the current session. Students use their own sessions. Teachers use credentials for their class. Preserve the same-origin methods below on the appropriate proxy. Use JSON for write payloads. Student clients cannot specify another person’s identity, marks, rewards or next review date.

| Role | Method and path | Parameters and behaviour |
|---|---|---|
| Student, teacher | `GET /v1/attempt-events` | Authenticated same-origin SSE. On `data: sync`, refresh attempts or the marking queue. On `data: club`, reload the current community page or revalidate class cards in practice. |
| Student | `GET /v1/community/checkpoint` | Read personal topics, question IDs, status and available marking evidence. An empty list starts no check. |
| Student | `GET /v1/community/impact` | Read-only aggregate for all the author’s published cards. No date, class, author, card, question or topic filters. |
| Student | `POST /v1/community/checkpoint` | Send `topic`, `question_id` and `day` from the current list. Returns the start state for one topic. |
| Student | `GET /v1/community/checkpoint/first?topic=...&question_id=...` | When the student requests feedback, return `{"id":"…"}` for their first attempt. |
| Teacher | `GET /v1/teacher/community/checkpoint` | Summarise checks started in the past 28 Shanghai calendar days for visible members of this class. |
| Student, teacher | `GET /v1/card-topics` | Lists 97 topics across 12 chapters. Each has a stable `topic` key, `chapter` number, display `label`, `prompt` and search `aliases`. No personal data. |
| Student | `GET /v1/card-path` | Returns Shanghai `day`, built-in counts by topic in `topics`, `summary`, class groups in `shared`, totals `due` and `new`, recommendation `next` and `growth`. Omits card IDs, prompts, explanations and student answers. |
| Student | `GET /v1/card-session` | Default `mode=next` takes no `topic`. Manual modes require `topic`. Use `mode=topic` for the full built-in group, `mode=shared` for class cards in the group, `mode=peers` for classmates’ cards in that group or `mode=relay` for peer cards in this week’s chapter. The last three modes allow at most eight cards per group. Returns `kind`, `topic`, `reason` and `cards`. |
| Student | `GET /v1/community/relay` | This week’s class goal, last week’s result, personal progress, topic card counts and personal status. |
| Teacher | `GET /v1/teacher/community/relay` | This week’s class goal, last week’s result and published card counts by topic. No individual practice or badge data. |
| Student | `GET /v1/community/lesson` | Three example cards for the class this week with the student’s practice and save flags. |
| Teacher | `GET /v1/teacher/community/lesson` | Preview the three examples and all eligible built-in cards for the chapter. No student flags. |
| Teacher | `POST /v1/teacher/community/lesson` | Send `start`, `revision`, `request_id` and `card_ids`. Send three IDs to publish or update, or an empty array to withdraw. |
| Teacher | `GET /v1/teacher/queue` | `part_limits` lists verified maximum marks by part. An empty object permits whole-question marking only. |
| Teacher | `PUT /v1/teacher/reviews/{attempt_id}` | Send `previous_revision`, `score` and `feedback`. Optional `part_scores` must match every part exactly, use non-negative integers within each limit and sum to the total. Omit for whole-question marking. Invalid parts return 422 and revision conflicts return 409. Retry unchanged as the same teacher. |
| Student | `GET /v1/attempts`, `GET /v1/attempts/history` | Verified published teacher breakdowns appear in `teacher_points` with `part`, `awarded` and `max_marks`. Omit the field if unavailable. No marking scheme or marker identity. |
| Student | `GET /v1/study-map` | Personal topics, `parts` history, calendar and linked recommendations from a single read-only transaction. Review `basis` is `parts` or `whole`. |
| Student | `GET /v1/transfer` | Returns the student’s Shanghai `day`, `topics`, `summary`, `gaps` and pass `percent`. Each topic includes stage, valid marks, historical evidence, passed steps in `chain`, next date and fresh questions. |
| Student | `GET /v1/student-path` | Omit `view` or use `view=plan` for recommended `items`, submitted work `waiting` for marks, recent progress `evidence` and a `review` summary. |
| Student | `GET /v1/student-path?view=today` | Adds the `week` report and today’s `focus` to the plan. Optional `topic` selects a canonical topic. |
| Student | `GET /v1/study-week` | Last seven Shanghai calendar days, streak, total XP, due and new cards. No card content or student answers. |
| Student, teacher | `GET /v1/study-links` | Chapter numbers, published exam questions and verified topic scopes. Returns an empty array if unmatched. |
| Teacher | `GET /v1/teacher/diagnostics` | Class roster and four types of learning evidence. Contains names. Never cache or forward externally. |
| Teacher | `GET /v1/teacher/transfer` | Visible class members only. Returns `day` and `topics`. Match `rows[].view` to the roster. Rows contain `stage`, `next_on`, `due`, `latest`, `prior`, `target` and `options`. Empty rows and topics are omitted. |
| Teacher | `GET /v1/teacher/followup-bank` | IDs, marks and categories of student-accessible questions. Omits prompts and mark schemes. |
| Teacher | `POST /v1/teacher/followups` | Send `question_id`, `views` (roster identifiers) and a UUID `request_id`. Optional `focus_topic` must match a topic key for this question in `/v1/study-links`. For a fresh-question check, send both `verify_topic` and `focus_topic` with the same value. |
| Teacher | `GET /v1/teacher/followups` | Batches assigned by this teacher, marks and status. |
| Teacher | `PUT /v1/teacher/followups/{id}/cancel` | The assigning teacher withdraws an entire batch. Idempotent and preserves history. |
| Teacher | `GET /v1/teacher/peer-progress` | Aggregate marks before and after flagging the same question appear only when at least three classmates have valid paired attempts. |
| Student | `GET /v1/followups` | Only the current student’s assignments. |
| Student | `GET /v1/daily-path` | Read-only three-step progress, questions and reasons by Shanghai date. Multiple-choice items include `stem` and `options`. Only passed steps include solutions. Optional `guided=true` adds a per-step `guide` in the same read-only transaction, including chapter, first result on the preceding practice day and available exam question. Weak parts can include the previous mark and source. |
| Student | `POST /v1/daily-path/check` | Send `day`, `topic`, `index` (0–2), `tries` (current submissions for that step), `answer` (up to 32 characters, one-based option number as a string for multiple choice) and UUID `request_id`. The first valid submission locks the day’s three steps. Invalid format returns 422 without consuming a try. Retry timeouts unchanged. Expiry or conflicting progress returns 409. The submission omits the daily recommendation array. Reload the guided path to review recommendations. |
| Student | `GET /v1/community/drafts/examples?topic=…` | Local example `front` and `back` for the topic. |
| Student | `GET /v1/community/drafts` | Returns `limit=12` and `items` ordered by latest update first. Items contain only `id,revision,topic,title,updated_at`. |
| Student | `GET /v1/community/drafts/{id}` | Active personal draft details, including `body`. |
| Student | `PUT /v1/community/drafts/{id}` | Generate a client UUID and send `revision,topic,title,body`. Use integer 0 to create and the current revision to resume. Returns `id,revision`. |
| Student | `DELETE /v1/community/drafts/{id}?revision=N` | Delete using the current revision, at least 1. The same request may be retried. |
| Student | `POST /v1/community/drafts/{id}/submit` | Send the save fields with revision at least 1, a unique UUID `request_id` and boolean `consent=true`. Returns the standard submission response. |
| Student | `GET /v1/community` | `view` accepts `feed`, `mine`, `saved` or `returned`. The last contains only the student’s returned or removed posts. Filter by `kind` and `question_id`. |
| Student | `GET /v1/community/creator` | A read-only, repeatable-read transaction returns `topics`, `suggestions`, `published`, `pending` and `chapters`. Each topic has the author’s `state` and class published flashcard count `shared`. Up to three suggestions contain only a topic key and reason. |
| Student | `GET /v1/community/active-cards` | Repeat the `ids` parameter for 1–48 class card UUIDs. Returns only `available`, true if every ID still identifies a published flashcard in this class. Excludes built-in cards. |
| Student | `GET /v1/community/by-topic` | `topic` must be a study map key. Returns `topic`, `total` and up to 12 `items`, teacher picks first. `count_only=true` returns just the topic and visible count with the same cap. Flashcards match the exact post topic. Exam posts require a linked question ID and the reader’s own valid mark. Only published posts in this class qualify. Built-in cards are excluded. |
| Student | `GET /v1/community/contributions` | Personal progress for six Chapter 1 topics, returned and removed counts and separate flags for saves and practice by at least three distinct classmates each. No participant IDs or exact counts. Use `/v1/community/creator` for all chapters. |
| Student | `GET /v1/community/card-retention` | Returns only the author’s boolean `earned`. Three distinct active classmates must each recall at least one currently published card by this author. Cards may differ. After their last retry on that card, each must recall it on the first self-check of a later day. Exclude the author and disabled accounts. Count each student once across cards. No participants, IDs or counts are returned. |
| Student | `POST /v1/community` | Send UUID `request_id`, `kind`, `title`, `body` and optional `topic`. Limits are 120, 2,000 and 40 characters for title, body and topic. A `flashcard` has no question ID and uses the catalogue’s original `topic` key for classification. A `solution` or `pitfall` requires a graded `question_id`. |
| Student | `PUT /v1/community/{item}/action` | Send `action` and boolean `active`. Toggle `save` or `helpful`. Only `true` is accepted for `report` or `withdraw`. Built-in cards support only `save`. |
| Student | `GET /v1/study-growth` | `view=summary` returns personal XP, today’s XP, cap, streak, practice and improvement counts, self-check count and badges, excluding `cards`. `view=saved` adds saved cards. Omit the parameter or use `view=all` for the v0.35 summary and full self-check list with `due`, `mastered` and `due_at`. |
| Student | `POST /v1/study-growth/cards/{card_id}` | Use a visible ID returned by the API. Send UUID `request_id` and strict boolean `known`. Returns `xp_awarded`, `mastered` and `due_at`. Dates change at midnight Beijing time. |
| Teacher | `GET /v1/teacher/community` | `view` accepts `pending`, `reported`, `published` or `archived`. Reports have a separate queue. Responses include pending and reported counts. |
| Teacher | `PUT /v1/teacher/community/{pid}` | `action` accepts `approve`, `reject`, `feature`, `unfeature` or `remove`. Include the list’s `revision` to avoid overwriting another decision. On return or removal, an optional author-visible `reason` may contain up to 200 characters. |

### Post revisions and moderation

When revising an existing post, pass the same `parent_id` to `POST /v1/community`, draft saves and draft submission. Omit it for an independent post. The parent must be a returned, removed or withdrawn post by the same author in the same class, of the same type and for the same question. Each post can have only one successor. If it is returned again, use the latest post ID. Change at least the title or body. Normalisation rejects whitespace-only and case-only edits. Retries must reuse the content, request ID and parent. Conflicts preserve the draft. The legacy API still allows moderation without a comment. The current web interface requires feedback when returning work.

- Only the author’s `mine` and `returned` views and teacher moderation can access the earlier title, body, topic and feedback in `previous`. Do not branch again from a post marked `has_revision`. Only the author sees the outstanding revision count and latest resumable `draft_id`. The draft list can include the parent ID. Comparison text appears only in the detail response.
- Classmates’ feeds, saved posts, topic pages and card practice must never reveal earlier versions, revision links, private drafts or moderation comments. Authenticate every server read. Test role isolation with synthetic accounts and content. Never use real names or student work for test submissions.
- `contributions` includes `revised_published=true` only while an approved revision of a returned or removed post is published. Otherwise the field is absent.

### Private flashcard drafts

At `#creator`, students can choose among 97 topics and turn over example cards. Saving requires an explicit Save draft action. Send both `title` (front, up to 120 characters) and `body` (back, up to 2,000). At least one side needs text. Saving checks topic and privacy. Editor suggestions address readability and explanations and cannot establish correctness. Saving and deleting send no notifications, award no XP and make no model calls.

[Draft access](../card_drafts.py) is limited to the active class member who owns the draft. Teachers and peers cannot view unsubmitted work. Local previews without authentication allow switching student identities. Use them only on a dedicated device under supervision. Require authentication and TLS at school. Disable shared caches. Exclude request bodies and draft responses from proxy and application logs.

Per-minute limits are 120 combined list and detail reads, 90 example reads, 60 combined saves and deletes, and 12 combined draft submissions and ordinary posts. PostgreSQL transaction locks serialise writes per class and student. A student may keep 12 drafts.

- Immediately retrying a successful write with its previous revision and identical content returns the original result.
- Other stale writes, new writes to deleted or submitted drafts, saves over the limit and duplicate submissions with new request IDs return 409. Keep the edits on conflict, compare versions and save a separate copy if needed.
- Missing or unowned drafts return 404 on read, edit, deletion or submission. Teachers receive 403. Format, privacy and topic validation failures return 422.

The web interface requires explicit consent before submission. The server checks consent for draft submissions. Direct flashcard posts still use the original `POST /v1/community` parameters. Both paths use the [same submission validation](../community.py). Complete both sides. After NFKC normalisation, case folding and whitespace removal, the two sides must differ and the card must not duplicate any of the 388 platform examples.

Students may submit current edits directly from a saved draft. A single transaction creates the pending post and clears the draft. Failure preserves the draft. Identical retries never duplicate a post. A request ID already used by this author on another draft or ordinary post causes rejection and leaves the current draft intact.

Deletion and submission clear the draft row’s topic, title, body and parent link. Ownership, ID, revision, status, update time and the submission request ID remain to prevent stale saves from recreating it. Submitted content lives separately in the post record. Database logs and older backups can still contain the original text. Restrict access and follow school retention rules.

### Weekly example cards

After sign-in, students and teachers open `/#relay`. Teachers preview each prompt and explanation, choose one card for each of three distinct topics and confirm publication. They may update or withdraw the selection later.

- **Reading.** Both GET endpoints return this week’s Monday in Shanghai as `start`, plus `chapter`, current `revision`, `source` and ordered `cards`. Revision starts at 0. A published teacher selection uses `teacher`. Unpublished or withdrawn selections use `system`. Teachers receive the chapter’s `choices`. Student cards include personal `saved` and `checked` flags. Queries are scoped to the signed-in class.
- **Writing.** Echo `start` and integer `revision` unchanged. Generate a UUID `request_id` per operation. Send `card_ids` for three built-in cards from distinct topics in this chapter, or `[]` to withdraw. The server serialises validation per class, returns `revision` and boolean `replayed` and sends the existing `club` signal for class members to reload. Withdrawal preserves history and increments the current revision.
- **Retries.** A same-week retry with the original request ID and parameters returns the submitted revision and `replayed=true`. Reload the latest revision to avoid restoring withdrawn cards. A different week, stale edit, request ID conflict or unchanged new submission returns 409. Invalid choices return 422. Incorrect roles or invalid student membership return 403. Each user may read 90 times per minute. Teachers may submit 45 times per minute.
- **Practice.** `checked` means the student has self-assessed that built-in card through any entry point since Monday. Reload the week’s revision before starting and prioritise unchecked cards. An open built-in card remains available for private practice after a teacher update or withdrawal. Future sessions use the latest version. Normal personal XP and review rules apply. Examples do not count towards posting, peer practice or exam check eligibility.
- **Writing a card.** Students can start a blank draft for a chosen topic after practice. They must explicitly consent to submission. Classmates see the card only after approval. Teacher preview, selection and withdrawal never create student posts.

### Exam checks

The local preview offers [student checks](http://127.0.0.1:18086/#checkpoint) and a [teacher class summary](http://127.0.0.1:18086/?view=teacher#checkpoint). A school deployment uses the appropriate school HTTPS endpoint and role session.

1. **Eligibility.** The student list returns `day`, `percent` and `topics`. A student must have self-assessed a published card by another class member in the past seven Shanghai calendar days. Both members must remain active. Turning over, liking or saving cards is insufficient. Personal and built-in cards do not qualify. Each topic can also show its latest qualifying check from the past 28 calendar days. When `topics: []`, direct the student to a classmate’s card in the class relay.
2. **Starting.** The server follows topic order and selects an unused, unreserved question with no matching family history in the profile. `ready` enables Start, `empty` means no fresh question and `wait` indicates pending marking, a future review date or a reservation. Only Start writes a record. Replaying the same valid request while `open` returns the original record without restarting the clock. Invalid format returns 422. A stale date, question or status returns 409 and requires reloading. Exhausting concurrency retries returns 503. Starting never submits an answer, awards extra XP, calls a model or changes AI permissions.
3. **First submission.** Require `started_at < school_attempts.created_at < started_at + 7 × 24 hours`. `expires_on` shows only the Shanghai date. No timely submission means `expired`. The first submission in the family through any route must use the assigned question. A variant submitted first, backfilled family evidence or loss of question eligibility gives `invalid`. Withdrawal, removal or inactive membership hides the linked check and removes it from totals. Keep the start record and do not replace the receipt during that week.
4. **Marking.** A timely submission may remain `pending`. Use its current valid teacher mark or authorised, validated AI mark and recalculate after remarking. Require 80% overall for whole questions or 80% on every relevant part. Results are `passed`, `review` or `missing` if trusted part marks are unavailable. A later higher mark cannot replace the first attempt. Only the owner in one of these three states may request the first attempt ID by current topic and question ID. Other inaccessible records return 404. Lists omit attempt IDs. Exclude query strings and response content from proxy logs.
5. **Privacy.** Teacher totals are read-only and count only `passed` and `review`, excluding `practice_only`. With fewer than three distinct eligible students, return only `{"ready":false}`. Otherwise return `ready:true` with `learners`, `assessed` and `passed`. Calculate the rate as `passed / assessed`. Exclude individuals, authors, cards and question IDs. Participation is voluntary and question difficulty and revision history vary. These totals cannot establish whether card practice raised marks.

### Class relay

Students enter from Community and teachers from Moderation. Both can open `/#relay` after school sign-in. In a local single-user preview, use `/#relay` for students and `/?view=teacher#relay` for teachers. The progress endpoints take no parameters. Each read applies the [relay rules](../class_relay.py) in a read-only, repeatable-read transaction. While visible and idle, poll every 1.7 seconds when the chapter has publications and the class goal remains open, otherwise every 12 seconds. Pause polling in the background and while writing a card. Community events still signal publication changes. Never broadcast personal self-checks to classmates.

- **Week.** Use the server’s Shanghai `day` with Monday `start` and Sunday `end`. Starting at Chapter 1 in the week of 14 December 2026, increment `chapter` weekly and wrap from 12 to 1. `previous` contains only last week’s `start`, `end`, `chapter` and `complete`.
- **Members.** Class members with revision profiles or valid student tokens qualify. Exclude disabled accounts. Local previews further restrict membership to the intersection of seats and the name map. Both author and learner must qualify. An invalid role or student outside the active roster receives 403.
- **Class progress.** `team.writers` requires two or more authors with currently visible cards for this chapter. `team.published` counts their distinct topics, capped at three. Older cards qualify if created by the reporting date and still published. With three or more distinct classmates self-assessing others’ cards this week, `team.readers` becomes true and `team.practiced` returns the combined distinct topic count capped at three. Below that threshold the count is `null`. `team.complete` requires both participation thresholds and three topics in each count.
- **Personal status.** `topics[]` includes the `topic` key and published count `shared`. Students also see their own publication flag `own`, moderation or report-review flag `pending`, peer card count `peers` and weekly peer practice flag `checked`. `mine.published` and `mine.practiced` count distinct topics published and practised with peer cards. `mine.guide` indicates whether three distinct classmates practised this author’s cards for this chapter this week. Teachers receive none of the personal fields. Neither progress response includes identities, reader details, card content or grades.
- **Practice.** Use this week’s original `topics[].topic` in `GET /v1/card-session?mode=relay&topic=…`. Query qualifying peer cards directly, outside the normal 200-card preview limit. Order due, unseen and future cards. Missing topics return 422. Topics outside this week or with no eligible cards return 404. Opening, turning over and liking do not count. Both self-ratings via `POST /v1/study-growth/cards/{card_id}` count as participation, once per topic. Use server `checked_on` and count only valid checks in the target week between the post creation date and the reporting date. Relay awards no extra XP or reputation.

### Today’s focus and peer cards

The [student path](../student_path.py) and [today’s focus](../today_focus.py) share a read-only, repeatable-read transaction and Shanghai date. The student session determines identity. `week` uses the same measures as `GET /v1/study-week`. For example, `GET /v1/student-path?view=today&topic=Circular%20queue` uses the original catalogue key. Invalid topics, invalid views and a topic supplied to the default plan return 422.

- `focus.day`, `topic`, `chapter` and `reason` describe the current focus. `recommended` is the recommended key and `suggestions` holds the three highest-priority keys. Manual selection leaves recommendation order unchanged and writes no learning records.
- `task` contains `kind`, `question_id` and `focus` for a matching task, or `null`. Prioritise explicitly linked teacher follow-ups and personal sets, then corrections, due checks with fresh questions, historical weaknesses and due flashcards. `target` separately retains the badge recommendation. `stage`, `level`, `action`, `next_on`, `due`, `latest`, `history`, `capacity` and `missing_parts` match the same topic in `GET /v1/exam-badges`.
- `cards` counts only built-in cards on this topic. `peers` counts only eligible published cards by other classmates on the same topic within the recommendation pool below. Both use the path metrics `total`, `seen`, `known`, `retained`, `due`, `missed` and `next_on`. `checked_today` counts distinct cards self-assessed today. `peers` omits identities, card IDs and content.
- `GET /v1/card-session?mode=peers&topic=Circular%20queue` rechecks peer card visibility. Missing topics return 422. No visible cards returns 404. Reload the home page and card group after withdrawal, report-based hiding or removal, clearing unavailable cards. Disable shared caching and keep personal plans, marks and card content out of logs. Reads never invoke a model, save self-checks or award rewards.

### Flashcard IDs and recommendations

The [built-in catalogue](../as_cards.py) ships in the image. Saved cards, self-assessments and review dates depend on stable IDs. Chapter 1 keeps `ch1-01` through `ch1-24`. Chapters 2–12 use `as-<chapter>-<topic within chapter>-<item>`, with two digits each for chapter and topic, then an item number from 1 to 4. For example, `as-10-02-3` is the third card for Circular queue, the second topic of Chapter 10. Never renumber published cards when sorting or reuse an ID for different content. The database checks syntax and the API verifies catalogue membership. Class cards use post UUIDs.

[Path and card retrieval](../card_path.py) each use a separate read-only, repeatable-read transaction. The recommendation pool includes 388 built-in cards, the top 200 published class flashcards and any additional due class cards still published. Rank class cards by personal saves, teacher picks and most recent publication. Group posts without canonical topics under Other cards and return only the aggregate group label. If publication status changes or a student self-assesses on another device between calls, use the new card-session result.

- Path `topics` and `summary` cover built-in cards only. `seen` counts cards self-assessed, `known` those with latest stage above zero, `retained` those at stage two or higher and `missed` those at stage zero. `next_on` is the nearest future review date or null. Top-level `due` and `new` include eligible class cards. Due cards require an existing record and a reached review date. New cards have no self-check. In the legacy full list, unseen cards still use `due=true` and `due_at=null`.
- `next` contains `kind`, `topic`, `reason` and `count`. First choose due cards for `review`, at most five across topics. Leave spare places empty. Then consider saved unseen class cards (`shared`), incomplete built-in groups (`resume`), new built-in groups (`learn`) and remaining unseen class cards (`shared`), in that order. Automatically recommended class groups have at most five cards. Without a recommendation, `kind=done` and retrieval returns an empty array.
- For manual selection, use the exact `topics[].topic` or `shared[].topic` from the path, or the relay page’s topic key for relay. For example, `GET /v1/card-session?mode=topic&topic=Circular%20queue`. Conflicting modes and parameters return 422. Missing groups return 404. Cards contain `id`, `topic`, `title`, `body`, `starter` and `saved`. `starter=true` indicates a built-in card from any chapter. `mode=peers` and `mode=relay` also return boolean `helpful` for the student’s vote. Fetching cards never records a self-check. Submit a rating to record it.
- The [self-assessment endpoint](../study_growth.py) deduplicates by class, student and request UUID. While the card remains available, identical retries return the original receipt. Changing the card ID or rating returns 409. An unavailable card returns 404. A first assessment or a due review on a later day earns up to 2 XP within the daily cap. Early successful repetition of a known card leaves the interval unchanged. Choosing to retry makes it due again that day. These states are independent of exam marks.

### Fresh-question checks and community study

Both fresh-question reads use read-only, repeatable-read transactions. The `stage` values are `history` for historical evidence, `retry` for a correction, `pending` for marking, `building` for an initial pass, `verified` for a fresh-question pass and `retained` for a seven-day recheck pass. A check becomes available the day after the initial pass and again seven days after the fresh-question pass. Every recipient must have `due=true` and the selected question in their `options`. For history and corrections, `target` may point to an earlier question. A due check stays due if no fresh question is available.

After teacher confirmation, the server takes an exclusive per-class PostgreSQL `pg_advisory_xact_lock` in the transaction writing the follow-up. Answer submissions take the corresponding shared lock. For new requests with `verify_topic`, recheck every selected student’s due status and common available question IDs. Different topic values or a question outside the topic return 422. If anyone has submitted that question, lost eligibility or still has an open follow-up for it, return 409 without writing the batch. Refresh and reselect. Never remove `verify_topic` to bypass validation.

Retry a timed-out follow-up unchanged. The server looks up the batch by teacher, class and request ID. Matching question ID, student set and `focus_topic` return the original batch without assigning twice. Changing those fields under the same ID returns 409. `verify_topic` is checked only at creation and leaves the stored batch structure unchanged.

Students open the creator studio at `/#creator`. Resolve each topic’s personal state in order of precedence, from `published` to `pending` for moderation or report review, then `new`. Top-level `published` and `pending` count topics in each state. `chapters` counts distinct chapters where the author has at least one currently published card. Award the cross-chapter, topic-connection and full-catalogue creator badges at 3, 6 and 12 chapters respectively. Recalculate after withdrawal, report-based hiding and removal. These badges grant no extra XP or contribution points.

Skip topics with a personal published or pending card or a latest exam question awaiting marking. Prioritise exam corrections, cards needing another try, incorrect first attempts in daily challenges, historical weaknesses, passed topics and the remaining catalogue. For cards, use the latest self-rating per card. For daily challenges, use the first attempt on the most recent practice day per topic. Both look at today and the previous seven Shanghai dates. Recommendations exclude raw answers, marks and question IDs.

One PostgreSQL listener subscribes to `school_attempt_changed` and `school_community_changed`. Private changes such as new submissions or private returns notify only the author and class teachers. Public changes notify the class. Browser SSE events carry signals only. Recheck permissions on list reads and self-assessment submissions. Disable proxy buffering and shared caching, preserve repeated `ids` parameters and allow SSE keepalives every 15 seconds. These keepalives do not extend account sessions. Revalidate on reconnect or return to the foreground.

`GET /v1/community` and `GET /v1/teacher/community` accept `offset` and `limit`, defaulting to 30 and allowing up to 100 items per page. Topic reads are unpaginated. After a submission or self-check timeout, reuse the request ID and identical content. Reload after 409 to protect newer moderation decisions and prevent duplicate awards. Refresh the list after a 404 caused by withdrawal, reporting or removal. Published cards outside the first 200 may still be opened from the sharing page. Honour `Retry-After` on 429. Both reading and posting exam discussions require a currently valid mark. Saving a post never bypasses visibility checks.

The student home page computes three goals from `week` in `view=today` and matching daily challenge data for the same date. If the combined result is unavailable, it tries `GET /v1/student-path` and `GET /v1/study-week` separately. Exam activity uses the submission date of valid attempts. Card activity uses submitted self-assessments. Meeting goals awards no additional XP. Guided information about the previous practice day, paper question IDs and part marks comes from valid records at read time and is never written to `school_daily_paths`. The daily challenge stores only request digests, attempt counts, correctness, variant IDs and fields needed for the plan. Protect these responses and digests as personal learning data in logs, proxies and caches.

## OpenAI access and data permissions

The server reads `/run/secrets/openai_project`. `OPENAI_TEXT_MODEL` defaults to `gpt-6-luna`. Set `OPENAI_GRADING_MODEL` separately if needed. `OPENAI_REALTIME_MODEL` defaults to `gpt-realtime-2.1-mini`. The browser communicates only with the school API. The server manages OpenAI connections and authentication.

Administrators grant access by purpose using the school’s random UUIDs. A new list replaces all existing grants for that student. The command below enables all three purposes for one student. Omit every purpose to revoke all access.

```sh
docker compose -f deploy/compose.yaml run --rm --no-deps migrate python ai_permissions.py --tenant "$TENANT_UUID" --student "$STUDENT_UUID" tutor grading voice
```

Students must also explicitly consent to sending data for each submission. Marking jobs are bound to the permission version active at submission. Recheck it when claiming, sending, retrying and receiving a result. Granting access again after revocation creates a new version. Validated automatic marks appear directly as practice scores. Preserve the answer on failure. Only answers deliberately sent to a teacher enter the marking queue. See [OpenAI marking](../OPENAI_GRADING.md) for response fields, concurrency and failure handling.

## Question bank and accounts

Prepare a dedicated directory outside the application source tree. Treat supplementary pages, question images and mark schemes as school teaching materials. Choose one mount.

| Use | Host variable | Container access |
|---|---|---|
| Full bank of 970 questions | Set `CATALOG_DIR` to the absolute directory path and clear `CATALOG_FILE`. | Mount the directory read-only at `/bank`. Keep `catalog.sqlite3` alongside the supplementary images in `catalog.pages/` and marking files in `catalog.grading/`. |
| Legacy set of 52 questions | Set `CATALOG_FILE` to the absolute snapshot path. | Mount the file read-only at `/bank/catalog.sqlite3`. The existing single-file import command remains available. |

For compatibility, `CATALOG_FILE` takes precedence if both are set. Configuration validation fails if both are empty. Mount the same bank for `api`, `worker` and the one-off `migrate` service. Give container UID 65532 read access to the files and permission to traverse the directories. Keep other class records, credentials and unrelated backups outside this directory. Include the catalogue Compose override when recreating services to retain the mounts.

Part marking requires API read access to `catalog.grading/manifest.json` and the per-question JSON files matching `SCHOOL_CATALOG`. The full release supports 3,176 parts across 844 questions. A single-file mount, a mismatched manifest digest or a question fingerprint mismatch limits the affected questions to whole-question marking. At publication or recovery, replace the matching directories together and restart services to refresh process caches.

### Full bank release

On the offline build machine, follow the [question bank guide](../QUESTION_BANK.md) to prepare and verify both supplementary pages. Run `build_grading_bank.py` to generate and verify the marking directory. Deploy the snapshot, supplementary pages and marking directory as a single release. Run the commands below from the source root on the Linux host, using the services and migrated database from the earlier steps. Complete the first import before enabling student access.

```sh
export CATALOG_DIR=/private/bank
export CATALOG_FILE=
compose_school_catalog() {
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml "$@"
}
run_school_bank_release() {
  test -f "$PWD/scripts/publish_full_bank.py" || return 1
  compose_school_catalog run --rm --no-deps \
    --volume "$PWD/scripts/publish_full_bank.py:/app/scripts/publish_full_bank.py:ro" \
    migrate python /app/scripts/publish_full_bank.py --catalog /bank/catalog.sqlite3 --expect-count 970 "$@"
}
compose_school_catalog config --quiet &&
  run_school_bank_release &&
  run_school_bank_release --publish &&
  run_school_bank_release --verify &&
  compose_school_catalog up -d
```

Mount the publication script read-only for this administration command only. The initial preflight reads files only. `--publish` writes and verifies in one transaction. `--verify` checks the database and student images without writing. Full acceptance requires `verified_postgres=970`, `verified_student_images=970` and `page_supplements=2`. The supplements must include `9618_s23_33_q12.png` and `9618_s25_12_q7.png`.

When upgrading an older full release with incorrect maximum marks, check the [conditions for correcting four questions](../QUESTION_BANK.md#source-corrections-and-scope). Use the same function to run `run_school_bank_release --correct-marks` and verify again. Corrections are refused if affected questions already have submissions.

### Legacy single-file deployment

```sh
export CATALOG_FILE=/private/bank/catalog.sqlite3
docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml config --quiet &&
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml run --rm --no-deps \
    migrate python production_admin.py import-catalog /bank/catalog.sqlite3 &&
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml up -d
```

Both publication methods only append questions. Switching a full bank to a single-file mount leaves two supplemented questions without original images and keeps all previously published questions available. To restore the full bank, restore the matching snapshot, supplementary pages, marking directory and release manifest together. Run `run_school_bank_release --verify` before restoring access.

Run `python -m unittest discover -s tests -p test_deploy_catalog.py -v` to check both mount types and missing paths through Compose `config`. This uses temporary synthetic files and starts no containers. Set `SCHOOL_TEST_COMPOSE` to select a standalone Compose executable.

### Accounts and learning history

Mount the anonymised JSONL release from the learning records project read-only in the same way. Run `python student_memory_exchange.py /input/release.jsonl --tenant "$TENANT_UUID"`. That project manages the school identity mapping, original teaching materials and personal profile directories. The SQLite bank snapshot is separate from PostgreSQL. Preserve the approved version and checksums independently.

Issue time-limited teacher tokens with `production_admin.py issue-token`. Point `--output` to an administrator-only mounted directory. The one-off administration container runs as UID 65532 and needs permission to create files there. Adapt `nginx.example.conf` for the school hostname and certificates in the existing private HTTPS reverse proxy. Preserve the original Host, WebSocket Upgrade and long connection timeouts. Keep Authorization, Sec-WebSocket-Protocol, request bodies and model content out of logs. Test certificates and microphone access in a school browser after deployment.

Students register with single-use invitations issued by their class teacher. Import class revision profiles first, then open the roster through the school HTTPS address and generate each invite code. Never forward local preview addresses. A student account keeps up to five 12-hour browser sessions. Signing out ends only the current session. Forward `X-CS-Session-Tag` to detect stale tabs after a login change. It has no authority on its own. Teachers can revoke all sessions by resetting accounts while preserving history under the school learner identifier. Paper 1 materials support text and static PDFs up to 6 MiB. Keep the example configuration’s request body limit for `/v1/teacher/materials` uploads on the private proxy.

## Backup and recovery

Create a restricted directory on the school’s encrypted backup drive. Use the same Compose project name and secrets environment as the deployment. Run `sh deploy/backup.sh "$BACKUP_DIR"`. The script runs [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) inside the database container with the controlled migration role. It writes to a temporary file, checks the archive inventory, then produces a PostgreSQL custom-format archive and SHA-256 checksum file. The full export includes community, self-assessment and exam check tables. Back up the question bank directory, application images, configuration, secrets and Redis separately as appropriate. They are outside the archive. Built-in cards ship with the code. Preserve their IDs and meanings during recovery.

A readable archive inventory and matching checksum alone cannot establish recoverability. Set snapshot intervals and retention to the school’s recovery point objective (RPO). Keep a protected copy on a different host. Perform the first full restore and regular spot checks in an approved isolated school environment, recording measured RPO and recovery time objective (RTO). The recovery point is the successful backup’s snapshot time. Keep separate records of permission revocations, withdrawals, removals and disabled accounts to prevent an older snapshot from restoring public access to withdrawn content.

### Isolated recovery drill

Keep the original environment running. Use a separate project name, a new empty volume, an independent `SCHOOL_SECRET_DIR` and a free loopback port. Use an empty `openai_project` file and block outbound traffic from the drill environment. In the backup directory, run `sha256sum -c` with the school’s trusted checksum file. Return to the source root for the archived release. Confirm that matching images are available and `ARCHIVE` points to the archive’s absolute path. Define `compose_school_catalog` again as above and confirm it mounts the recovery copy of the matching question bank. Run each step separately. **Stop and investigate any failure.**

```sh
export COMPOSE_PROJECT_NAME=cs-learning-recovery
export SCHOOL_API_PORT=18000
compose_school_catalog config --quiet
compose_school_catalog up -d --wait postgres
compose_school_catalog exec -T postgres sh -ec '
  export PGPASSWORD="$(cat /run/secrets/pg_owner)"
  exec pg_restore -h 127.0.0.1 -U school_owner --dbname learning --no-owner --no-privileges --single-transaction
' < "$ARCHIVE"
compose_school_catalog run --rm --no-deps migrate
```

[pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) also restores credential records in PostgreSQL. An empty Redis instance cannot revoke them. **Run the following deletion commands only on the confirmed, isolated recovery copy.** Check the project name, host port and volume before revoking old bearer credentials, browser sessions and unused invitations. Reissue credentials as needed.

```sh
docker compose -p cs-learning-recovery -f deploy/compose.yaml exec -T postgres sh -ec '
  export PGPASSWORD="$(cat /run/secrets/pg_owner)"
  exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U school_owner -d learning \
    --single-transaction -c "DELETE FROM school_tokens" \
    -c "DELETE FROM school_login_sessions" -c "DELETE FROM school_registration"
'
```

The snapshot still includes student accounts and password hashes. Reconcile account suspensions, password resets, revoked AI permissions, mark corrections, withdrawals, reports and removals since the backup. Check for marking jobs already sent to a model but missing recorded results to avoid duplicate sends or charges.

For v0.49 recovery, use the matching marking directory, daily question types, creator topic keys and built-in card IDs. Sample teacher breakdowns and totals, part reviews, same-day challenge resumption, dates for fresh-question checks, follow-ups, post visibility, cross-chapter badges, contribution summaries, flashcard feedback and XP. Compare saved cards, assessment stages, dates and recommended groups across older and newer chapters. Test content access, request retries and reward deduplication with isolated synthetic samples.

The class relay recalculates from currently valid members and publication status. Check post UUIDs, creation dates and status, plus the class, card ID and Shanghai date on self-assessments. Revoking tokens excludes token-only members without profiles. Verify active membership before comparing current and previous weeks. Across a week boundary, check the target week and chapter first. Rotation and withdrawals can explain changes. No separate badge table restore or self-assessment replay is required.

### Checks by restored schema

- **Schema 34.** Verify the daily array constraint, homework edit ownership and revision keys, private flag keys and matching role grants. The synthetic restore drill expects one row in each of `homework_edits` and `question_flags`. Check `restored_edit_replay_verified`, `restored_flag_removal_verified`, `restored_targeted_daily_replay_verified` and `homework_review_permissions_verified`. The drill restores a frozen daily item, replays it, verifies the original submission and edit, appends a second edit and clears a flag.
- **Schema 33.** Verify `school_feedback_checks`, both foreign keys, the scoped request key and the partial unique `school_feedback_one_pass` index. Reapply grants. In the synthetic drill expect `feedback_checks` to be 1 and `feedback_check_permissions_verified`, `restored_feedback_check_replay_verified` and `restored_feedback_check_pass_verified` all true. The drill replays a miss, records a correction and checks that a second pass cannot be inserted. Verify existing feedback read markers separately.
- **Schema 32.** Restore `school_feedback_reads`, the `school_attempt_owner` unique index and both foreign keys. Compare protected row counts and versions with the source and reapply the matching column grants. The synthetic recovery drill expects `feedback_reads` to be 1 and `feedback_read_permissions_verified`, `restored_feedback_read_replay_verified` and `restored_feedback_revision_verified` all true. It checks an unchanged timestamp on replay and an unread replacement revision. Retain the schema 31 restore checks too.
- **Schema 31.** Confirm draft row counts and revisions against a protected source snapshot. Keep text and version tokens out of the report. Reapply the matching grants. Check API updates are limited to the four mutable columns and that the worker has no access. In the disposable synthetic recovery drill, expect `homework_drafts` to be 1 and `homework_permissions_verified` and `restored_homework_revision_verified` both true. The drill checks exact whitespace, a successful edit and refusal of a stale edit. Also verify the previous schema checks.
- **Schema 30.** Restore the matching question files and verify original image hashes. Compare paper receipts grouped by class and unit with the source in the protected environment. Check that all units fall in 1–6 or 101–109 and that the API retains read and append access while the worker has no access. Run `python -m deploy.recovery_drill` only on a disposable synthetic cluster as described below. Expect `paper_checks` to be 4 and `paper_permissions_verified`, `restored_paper_receipt_replay_verified`, `restored_paper_progress_verified` and `restored_paper_unit_ranges_verified` all true. Check rating counts, stars, timestamps, reply links and the grants above. Expect `feedback_permissions_verified`, `restored_reply_verified` and `restored_rating_update_verified` all true. Also verify the Chapter 2 lesson checks for schema 29.
- **Schema 29.** Restore the matching API, web client, worker, grants, gateway and Chapter 2 question versions. Compare the `school_network_checks` records with the source. Confirm both unique indexes `school_network_latest` and `school_network_pass`, verify the API can only read and append, and verify worker isolation. In a separate synthetic PostgreSQL cluster, run `python -m deploy.recovery_drill` with `RESTORE_TEST_ADMIN_URL` set to a disposable administrator account and matching dump and restore tools on PATH. Check `network_checks=3`, `network_permissions_verified`, `restored_network_replay_verified`, `restored_network_variant_verified` and `restored_network_progress_verified`. Ensure the restored choices match, replay adds no receipts and a fresh answer advances the saved step. Verify earlier tables as below with the matching release.
- **Schema 28.** Restore the release matching the archive, including its question generators, grants and gateway rules. For v0.54 through v0.57 data, retain support for short reviews. Compare pending, answered and cancelled checks with the snapshot. Verify the `school_quick_pending` and `school_quick_pass` unique indexes, the `school_quick_change` trigger, column privileges and worker isolation. Run the [v0.57 release checks](#v057-release-checks) or the matching archived checks with synthetic accounts. Include earlier data checks below using the restored release.
- **Schema 27.** Restore matching v0.51 or v0.52 code, grants and gateway rules. Verify session owners, deadlines, saved answers, flags, revisions and links from sealed answers to marking attempts. Check column privileges and worker isolation, then run the archived release’s checks with synthetic data. Include all earlier checks below.
- **Schema 26.** Restore the code and grants matching the archive. For the original v0.49 release, use its v0.49 code and grants. Compare `school_paper_checks` row counts and records and the `school_paper_pass` index. Sample personal progress, retries after an incorrect attempt, teacher counts and original images. Confirm the marking role has no table access. Include the earlier checks below.
- **Schema 25.** Use v0.48 grants and code for the corresponding release. Verify the `school_recall_latest` composite unique index, mistake reviews and cross-day replay. Confirm that the recovered copy supports three review rounds and groups activity by day.
- **Schema 24.** Use the v0.46 archive and grants. Check the hint columns in both answer tables, column privileges and historical nulls. With synthetic data, test self-check display, identical replay, switching devices, daily question replacement and chapter correction review. Preserve original practice records and indexes and include schema 23 checks.
- **Schema 23.** Use v0.45 code, archive and grants. Verify the `school_chapter_pass` partial unique index and `school_chapter_latest` index. Check receipts and question reconstruction. Replaying an answered request must neither advance another question nor award XP. Verify that the marking process lacks table privileges and include schema 22 checks.
- **Schema 22.** Use v0.44 code, archive and grants. Verify parent foreign keys, unique successor indexes and permissions on both tables. Test repeated retries of a synthetic revision. They must create only one pending post, and classmates must see only approved content. Include schema 21 checks.
- **Schema 21.** Use v0.43 code, archive and grants. Verify version 21, draft primary key `(tenant_id,learner_id,draft_id)`, uniqueness of submission request IDs per author and class, `school_card_drafts_active` and role privileges. Check that `discarded` and `submitted` rows have empty topic, title and body. Reconcile drafts deleted or submitted since the recovery point so they do not reappear. Use synthetic records to test class and account isolation and post deduplication. Include schema 20 example card and permission checks.
- **Schema 20.** Use the archive, code and grants for the backed-up release. Both v0.41 and v0.42 use schema 20. Verify that `SELECT max(version) FROM school_schema` returns 20. Check example card primary keys, uniqueness, card ID constraints and grants. Verify revision counts and the latest card order for every class and week. A final withdrawal must retain an empty array. Reconcile later changes to avoid restoring withdrawn selections. Teachers and students must see the same ordered IDs for the current week.

Check the exam checkpoint table’s primary key, uniqueness, two foreign keys, indexes and least-privilege grants. Compare total check counts with the backup inventory. Sample Monday dates, question IDs, start times and original self-assessment receipts. Check the first submission time in each question family and the valid mark. Dates, membership, withdrawals and remarking can all change what appears after recovery. Do not recreate checks, replay answers or trigger marking. Keep only necessary aggregate findings and restrict archive access.

### Restore ingress before the marking worker

Start ingress and its dependencies first. Keep the marking worker stopped. These commands use the recovery project and port defined above.

```sh
compose_school_catalog up -d --wait ingress
curl --fail http://127.0.0.1:18000/health/ready
```

Keep the recovered copy isolated after the drill. For an actual disaster recovery cutover, stop writes and task dispatch on the old instance first. Review the restored credentials, outbound policy and pending queue before starting the matching worker. Switch the reverse proxy only after identity and permission checks pass.

## Roll back from v0.65

Close both entrances, drain pending work and restore the matching v0.64 application, worker and web assets together. Keep schema 34, existing grants, gateway and card receipts. Verify [v0.64 readiness and review checks](#v064-release-checks) and confirm a saved card still opens after reloading the client. Reopen only after verification.

## Roll back from v0.64

Close both entrances, drain pending work and stop the services. Restore the matching v0.63 application, worker, web assets and gateway together. Keep schema 34, its grants and the current database. Verify readiness and the [v0.63 checks](#v063-release-checks) in isolation. Confirm the old gateway blocks the comparison route. Reopen only after clients have reloaded the matching assets. The schema downgrade below applies solely to a return to v0.62.

## Roll back from v0.63

Close both entrances, drain marking work, stop the worker and API, and disable automatic migrations. Keep PostgreSQL online. Verify a separate restore of a protected schema 34 backup and check the Compose project, database and owner credentials. Use the v0.63 image and [Compose helper](#first-start-or-in-place-upgrade) only while both new tables are empty and every daily plan has three zero starting variants.

```sh
compose_school_catalog run --rm -T --no-deps migrate rollback-schema-34
```

The migration role checks the two newest schema markers and locks all three tables in one transaction. It refuses to discard an edit, a flag or a targeted plan. A successful rollback removes the two empty tables, the new daily column and marker 34. Confirm schema 33, verify original answers, daily receipts and prior grants, then restore the matching v0.62 services and student gateway. Confirm readiness and access checks before reopening.

If refused, preserve schema 34 and fix forward. Never remove a flag, an edit or a plan to force rollback. During disaster recovery, restore into a separate empty database and reconcile all later writes, access revocations and consent changes with school approval before switching traffic.

## Roll back from v0.62

Close both entrances, drain jobs and stop the worker and API. Disable automatic migrations and keep PostgreSQL online. Preserve an encrypted schema 33 backup and verify its restore in isolation. Confirm the project, database and owner secrets. Use the v0.62 image and [Compose helper](#first-start-or-in-place-upgrade) only if no feedback practice receipts have been written.

```sh
compose_school_catalog run --rm -T --no-deps migrate rollback-schema-33
```

The owner command checks the two newest schema markers and locks the practice table. It refuses to discard any receipt. A successful transaction drops the empty table and its indexes and removes marker 33. Confirm schema 32, compare review and acknowledgement counts and restore the v0.61 API, worker, client, grants and gateway. Verify readiness and role isolation before reopening.

If the table contains any receipt or the command refuses, keep schema 33 and fix forward. Never delete receipts to force a downgrade. For disaster recovery, restore the verified pre-upgrade backup to a separate empty database. Protect and reconcile later work, read markers, practice records, access revocations and consent changes with school approval before switching traffic.

## Roll back from v0.61

Close both entrances, drain jobs and stop the API and worker. Disable automatic migrations and keep PostgreSQL online. Preserve a verified encrypted backup of schema 32 and the matching bank. Confirm the project, database and owner secrets. With the v0.61 image and [Compose helper](#first-start-or-in-place-upgrade), run the following only before any feedback acknowledgement exists.

```sh
compose_school_catalog run --rm -T --no-deps migrate rollback-schema-32
```

The owner command checks the two newest schema markers and locks the read table. It refuses to drop a nonempty table. Success removes only the empty read table, the new attempt index and marker 32 in one transaction. Confirm schema 31 and matching attempt and review counts. Restore the v0.60 images, client, grants and gateway before reopening.

If an acknowledgement exists, keep schema 32 and fix forward. Never delete receipts to force a downgrade. A disaster restore must use a separate empty database. Protect later drafts, submissions, reviews, receipts and changes to access or consent. Reconcile them with school approval before switching traffic.

## Roll back from v0.60

Close both entrances and drain jobs. Stop the API and worker and disable automatic restarts. Keep PostgreSQL online. Preserve an encrypted schema 31 backup and verify a restore in isolation. Confirm the project, database and owner secrets. Use the v0.60 [Compose helper](#first-start-or-in-place-upgrade) only before any draft record has been created.

```sh
compose_school_catalog run --rm -T --no-deps migrate rollback-schema-31
```

The owner command checks the migration markers, locks the draft table and refuses to drop it if any row exists, even when the text is blank. A successful transaction removes only the empty draft table and version 31. Confirm schema 30 and restore the matching final v0.59 API, worker, web assets, grants and gateway. Stop any v0.60 migrator from restarting. Recheck readiness and role separation before switching traffic.

If any row exists or the command refuses, keep schema 31 and fix forward. Never delete draft records to force a downgrade. For disaster recovery, restore the verified pre-upgrade backup to a separate empty database. Protect subsequent work for reconciliation. Reconcile drafts, submissions, corrections, revocations and consent changes with school approval before any switch.

## Roll back from v0.59

Close both entrances, drain jobs and stop all API and worker instances. Preserve and verify an encrypted backup of schema 30 and the matching bank. Keep PostgreSQL running. Confirm the Compose project, owner secrets and database. With the v0.59 image and the [Compose helper](#first-start-or-in-place-upgrade), run the following only if no Chapter 2 paper receipts, ratings or replies were written.

```sh
compose_school_catalog run --rm -T --no-deps migrate rollback-schema-30
```

The owner command locks all three tables, checks migration markers and refuses to discard any Chapter 2 paper receipts, ratings or replies. A successful transaction removes the empty ratings table, unused reply column, related constraints and indexes, restores the 1–6 unit constraint and removes marker 30. Confirm schema 29, compare Chapter 1 receipt counts, then restore the matching v0.58 API, worker, client, gateway, question files and grants. Prevent v0.59 automatic migration from running again.

If the command refuses or any of these records exist, keep schema 30 and fix forward. For disaster recovery, restore the verified pre-upgrade archive into a separate empty database. Keep later work protected and obtain approval for reconciliation of receipts, corrections, revocations and consent changes before any switch. Never delete receipts to force a downgrade. Check readiness, grants, role isolation and both entrances before reopening.

## Roll back from v0.58

Close both entrances, drain jobs and stop writes. Preserve an encrypted schema 29 backup and its matching question versions. Restore the verified pre-upgrade schema 28 archive to a separate empty database. Use the matching v0.57 grants, API, worker, client and student gateway. Keep later Chapter 2 receipts in the protected archive for reconciliation. Reconcile later work, revocations, consent changes and corrections before switching. Confirm the old gateway blocks the Chapter 2 endpoints. Check readiness, sessions and isolation before reopening. Never start v0.57 against schema 29, remove the new table in place or lower the schema version manually.

## Roll back from v0.57

Close both entrances, drain jobs and stop writes. Verify the encrypted backup. Restore the matching v0.56 API, worker and browser assets together. Retain schema 28, existing grants, review receipts and student gateway rules. Check the original mistake book, replay of scheduled reviews, account isolation and readiness before reopening. If a data restore is also required, use a separate empty database and reconcile subsequent work and account changes.

## Roll back from v0.56

Close both entrances, drain jobs and stop writes. Verify the encrypted backup. Restore the matching v0.55 API, worker and browser assets together. Schema 28, grants and public route rules are unchanged. Keep receipts intact. Confirm that the private teacher daily review is unavailable, the student gateway still blocks every teacher path and the previous release can display saved student history. Verify permissions and readiness before reopening. For an additional data restore, use a separate empty database and reconcile subsequent work and account changes.

## Roll back from v0.55

Close both entrances, drain jobs and stop writes. Verify the encrypted backup. Restore the matching v0.54 client, API, worker and student gateway together. Both releases use schema 28 and the same receipt formats. Leave existing receipts and permissions intact. Confirm that the older gateway blocks the history route, then verify readiness, account isolation and saved short reviews before reopening. If the data must also be restored, use a separate empty database and reconcile later work and permission changes. Follow the additional precautions below before reverting further.

## Roll back from v0.54

Close both entrances, drain jobs, stop writes and preserve an encrypted v0.54 backup. With writes stopped, check for short scheduled reviews using `SELECT EXISTS (SELECT 1 FROM school_recall_checks WHERE variant >= 1073741824)`. A true result means v0.53 can reconstruct the wrong prompt and solution even on schema 28. Never clear the marker or rewrite receipts.

Restore the pre-upgrade archive in a separate empty database with the matching v0.53 release, or retain a tested build that reads both variant formats. Never switch only the image against incompatible data. Reconcile later writes, revocations and consent changes. Keep unsupported receipts in the protected archive. Verify question and solution replay, permissions and readiness before reopening.

## Roll back from v0.53

Close both entrances, drain jobs and stop writes. Preserve an encrypted schema 28 backup. Restore the pre-upgrade schema 27 archive in a separate empty database using v0.52 code, grants, web assets and gateway rules. Reconcile later writes, revocations and consent changes before switching the API and worker together. Keep new quick checks in the protected archive. Verify isolation and readiness before reopening. Never run v0.52 on schema 28, drop the table or edit the schema version.

## Roll back from v0.52

Close ingress, stop writes and take a verified backup. Restore the matching v0.51 web, API and worker together on schema 27. No table changes are needed. The previous transfer report dates timed answers by their marking request. Check the difference on synthetic work before reopening.

## Roll back from v0.51

Close ingress, stop writes and preserve an encrypted schema 27 backup. Restore the pre-upgrade schema 26 backup separately with matching v0.50 code, grants and gateway configuration. Reconcile later writes, especially timed answers, marking attempts, account resets and consent changes, before reopening access. Never drop the new tables or change the recorded version to force a downgrade.

## Roll back from v0.50

Close ingress, wait for writes to finish and back up schema 26. Preserve the new past-paper review receipts and identifiers. Verify that the older code can read existing data before switching to v0.49 code and assets in an isolated environment. The older version does not display mistakes from the new source. Never replay in-flight submissions from the newer release on the older one.

## Roll back from v0.49

Stop writes. Encrypt and preserve the current schema 26 database and an inventory of new data. Restore the pre-upgrade schema 25 snapshot into a separate empty database. Restore v0.48 code, images, bank, grants and proxy allowlist. Before switching traffic, reconcile changes to account permissions, revocations, student submissions and teacher actions. Keep past-paper drill receipts for comparison by student and request ID when upgrading again. Never convert them into exam marks. Never drop tables or reduce the version number on the original database.

## Roll back from v0.48

Close student access and wait for submissions to finish. Keep a backup and the existing schema 25 volume. Test the v0.47 application, frontend, worker and matching manifests together. Check sign-in, progress, mistake receipts, teacher permissions and existing records before reopening. This change requires no database downgrade or overwrite of records added since the upgrade.

## Roll back from v0.47

Stop writes and save an encrypted schema 25 archive. In a separate empty database, restore the pre-upgrade schema 24 backup, grants and matching v0.46 code. Reconcile permissions and later submissions, teacher reviews, expired invitations, withdrawals and changed marks. Preserve mistake book receipts separately. Never use them as exam marks or backfill them directly. Before switching, verify the original version can read the restored data, school endpoints remain isolated and deployment checks pass. Never connect the old application to schema 25 or delete version records manually.

## Roll back from v0.46

Stop writes and encrypt a complete copy of schema 24. Inventory submissions, posts, reviews and practice receipts since the upgrade. Restore the pre-upgrade schema 23 backup and v0.45 grants in a separate empty database. Follow school procedures to reconcile compatible changes, disabled accounts, revocations and removals. Protect new hint codes separately. Never count them as marks or write them to the older schema. Before switching, confirm that the API, worker and static files are all v0.45 and verify account isolation and daily challenge resumption. Never connect the old application to schema 24, drop columns or edit the version directly.

## Roll back from v0.45

Stop writes and protect a complete copy of schema 23. Inventory submissions, posts, reviews and practice receipts since the upgrade. Restore the pre-upgrade schema 22 backup in a separate empty database. Confirm the original grants and configuration. Follow school procedures to reconcile compatible changes, disabled accounts, revocations and removals. The older release cannot read Chapter 1 practice receipts. Encrypt and retain them under school policy and never convert them into exam marks. Verify isolation and confirm the API, worker and web app are all v0.44 before switching. Never connect the older application to schema 23, edit the version or drop tables.

## Roll back from v0.42

### Return to v0.41 on schema 20

1. Pause ingress and task dispatch, reconcile marking in flight and confirm the database version is still 20. Retain a recoverable backup and deployment records.
2. Restore the v0.41 API, worker and static assets together. Keep the existing database. No deletion, schema downgrade or student profile reimport is required.
3. Clear stale proxy and browser assets and verify the session version is `0.41`. Check posts, example cards, exam checks, marks and the review queue before reopening. The flashcard feedback entry disappears with this rollback.

## Roll back from v0.41

### Return to v0.40 on schema 19

1. Close ingress, pause writes and task dispatch and reconcile marking in progress or already sent externally. Check `SELECT max(version) FROM school_schema`. If the migration transaction never committed and the version remains 19, verify constraints, grants and write status before restoring all v0.40 components.
2. If the version is 20, preserve the original database, take a separate full backup with writes paused and verify recovery. Never edit the version, drop the selection table or restore an old archive over the current database.
3. In a separate project with an empty volume, restore the **pre-upgrade schema 19 archive**. Use v0.40 images, bank, configuration and static files. Run only that release’s migrations and grants and verify the version remains 19. If no usable archive exists, validate a repair on a schema 20 copy first.
4. Inventory answers, marks, posts, self-assessments, exam checks and account changes since the recovery point. Reapply permission revocations, post withdrawals and other safety changes. Schema 19 cannot store weekly example card revisions. Keep the schema 20 archive and selection history separately. Reconcile changes, access rights, grades and pending marking before switching ingress and worker.

## Roll back from v0.40

### Return to v0.39 on schema 18

1. Close ingress, pause writes and task dispatch and reconcile marking in progress or sent externally. Check `SELECT max(version) FROM school_schema`. If the migration transaction never committed and the version remains 18, verify constraints, grants and write status before restarting the complete v0.39 release.
2. **If the version is 19, preserve the original database and take a separate full backup with writes paused.** Verify recovery. Never edit the version, drop the exam check table, connect v0.39 to schema 19 or overwrite the current database with an older snapshot.
3. Use the isolated recovery process above in a separate project with an empty volume to load the **pre-upgrade schema 18 archive**. Run only v0.39 migrations and grants. Verify the schema is still 18. Use the original images, bank, configuration and static files. Without a usable pre-upgrade archive, remain in maintenance and validate a repair on a schema 19 copy first.
4. Compare the retained schema 19 database for additions, changes and revocations since recovery. Reconcile submissions, marks, posts, self-checks, accounts, revoked permissions and withdrawals. Test importing and deduplicating compatible records on a copy first. Track and secure exam check records separately because schema 18 cannot store them. Keep writes paused until all changes are reconciled to prevent stale marks, republication, duplicate marking sends and loss of newer data. After verification, switch ingress and worker together.

### Earlier rollback procedures

The following applies only to a v0.39 installation already running schema 18.

**Returning to v0.38, v0.37 or v0.36** retains schema 18. Pause ingress, confirm marking has stopped and retain a backup. Restore the target API image, worker and static files together. Clear stale caches and verify marks, posts and learning history. These versions lack the class relay page and `mode=relay`. Retain posts, moderation, saves and self-assessments. No reverse migration is required.

### Return to v0.35 on schema 17

1. Pause ingress, writes and marking dispatch. Check unconfirmed requests and job status. Stop the API and worker. Preserve failure evidence and the post-upgrade backup.
2. Check `SELECT max(version) FROM school_schema;` in the maintenance database. If the migration from v0.35 never committed and the version remains 17, verify old constraints, grants and write status before restarting the original build. If it reached 18, **the v0.35 API will reject this database at startup**. Its constraints also cannot store new `as-*` saves. There is no automatic downgrade. Never lower the version manually, delete new card records or run an old release’s migration directly against this database.
3. **To return from schema 18 to v0.35**, restore the pre-upgrade schema 17 archive in isolation under a separate project with a new volume. Use v0.35 code, images, matching school bank and configuration. Run that release’s migration and grants and verify the version remains 17. Preserve the original schema 18 database and archive for comparison. If no usable pre-upgrade archive exists, stay in maintenance and validate a repair on a schema 18 copy.
4. Later answers, marking, revocations, withdrawals, saves and self-checks do not return automatically. Reconcile changes, reapply security and visibility decisions, assess any data gaps and prevent duplicate external marking. v0.35 includes only Chapter 1 built-in cards and lacks newer paths, grouped retrieval and growth filters. Verify restored challenges, grades, permissions and follow-ups. Switch API, worker, web app and proxy together. Clear old static caches and reopen clients.

For earlier releases, first obtain a usable schema 17 copy as above. v0.34 lacks the creator studio, cross-chapter badges, community SSE and bulk card availability checks. Posts outside Chapter 1 may appear under Other cards. v0.33 also lacks the growth page, fresh-question assignments and the next-day recall badge. Keep existing verification tasks as standard topic-linked follow-ups. Preserve original topic keys, posts, moderation states, saved cards and self-assessments.

**Only when returning to v0.32**, check today’s question types while writes are paused. This version uses schema 17 but supports only the six Chapter 1 daily topics. The following query returns only the incompatible challenge count. Its six literal values are the stored topic keys. Leave them unchanged.

```sql
SELECT count(*) AS unsupported_today
FROM school_daily_paths
WHERE day = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date
  AND NOT (topics <@ ARRAY['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩']::text[]);
```

If `unsupported_today` is zero and isolated checks pass, switch all components to v0.32. A positive count means this release cannot reconstruct some students’ challenges for today, even completed ones. Return to v0.33 first or pause writes after the date changes and check again. Never delete challenge records or rewrite topic types manually.

To return to v0.31 on schema 16, restore the matching pre-upgrade archive in a separate project with a fresh volume. Run the matching migrations and grants. Never edit the version or drop columns manually. The archive excludes later answers, marks, permission changes and revocations. Reconcile changes, assess acceptable data loss and complete recovery checks before switching.

## Historical v0.48 upgrade checks

These checks describe v0.48 and schema 25. For the current version and gateway counts, use the release instructions at the top of this guide. Use synthetic student and teacher accounts on an isolated school network. Retain only de-identified acceptance results.

1. Check that migration exits successfully, the schema is 25 and `school_reviews.part_scores` is nullable `jsonb`. After login, `GET /v1/session` returns version `0.48`. Use the same build for the API, worker and web app. Check the PostgreSQL LISTEN connection in every API process. Disable event buffering and preserve WebSocket upgrades.
2. Check that all same-origin home page assets load, especially `/school.js`, `/ui/parts.js`, `/ui/parts.css` and `/ui/attempt-history.js`. Under `/ui/` check the JS and CSS for `review`, `study-map`, `study-plan`, `daily`, `community`, `creator`, `card-trail`, `progress`, `insights`, `exam-badges`, `today-focus`, `class-relay`, `relay-lesson`, `peer-checkpoint`, `writer-impact` and `card-drafts`. Verify `/ui/impact.svg`, `/ui/checkpoint.svg`, `/ui/relay.svg`, `/ui/study-tools.svg`, `/ui/medals.svg`, `/ui/trek.svg`, `/ui/creator.svg` and challenge, map and card illustrations. Clear old proxy assets and reopen the site.
3. Confirm older marks still show totals. When switching students, keep new marking drafts separate and leave suggested AI scores unfilled. Block publication for missing parts, marks over the maximum, fractions or inconsistent totals. Test zero marks, whole-question marking, identical replay, revision conflicts and cross-class rejection. After publication, students should see the breakdown and two-attempt comparison without manual refresh.
4. Use a passing question with lost part marks to check the home page, map and calendar. Retest pending marks, same-day retries, early and due reviews, teacher remarking and revoked AI permissions. A later total-only mark must clear earlier part evidence. Check long lists, original images, mobile widths and reconnection.
5. Verify same-class and cross-class post visibility, valid-mark requirements for sharing solutions, hiding after reports, resubmission and withdrawal. Test save and practice thresholds in contribution feedback with two classmates and then three. Only the author sees the summary. Badges grant no extra marks.
6. Test existing Chapter 1 challenges alongside new personalised challenges. Check the first-error hint, explanation and replacement after a second error, cross-process resumption, duplicate submissions, Shanghai midnight, improvement on a later first attempt and returning to the paper after completion. Reload recommendations after remarking. Locked topics must remain while outdated part scores and exam recommendations disappear.
7. Passing all three daily questions, a valid marked attempt for the day and a flashcard self-check must each complete one goal. Test pending marks, later publication, zero marks, early reviews and XP caps. Match post counts to list access. Exclude solutions with missing marks or revoked permission. Removing a post and reloading must end practice of the withdrawn card automatically.
8. Compare student and teacher fresh-question checks at the next-day and seven-day Shanghai boundaries. Test variants in the same family, historical evidence, early practice, retries, pending marks, missing part scores, no remaining questions, teacher remarking and revoked AI permission. Students cannot read teacher routes. Teachers cannot see other classes.
9. Preview a shared fresh question for several students, then have one submit it before confirmation. The entire batch must be blocked. A stale candidate returns 409 and mismatched topic keys return 422. Replaying a successful request unchanged must create only one batch. Ordinary assignments, withdrawals and personal sets must still work.
10. Test later-day recall with two and three classmates. Include same-day retries, cards never forgotten, deduplication across cards, forgetting again, account suspension and withdrawal. The response contains only a boolean. No extra XP or contribution points are awarded for the badge.
11. At `/#creator`, verify 97 topics across 12 chapters. Check search, recommendations, writing by topic, blank drafts and flip preview. Skip topics pending exam marks. Require fresh confirmation after editing the body and new moderation after resubmission. When several posts share a topic, prioritise published status. Recalculate badges at 3, 6 and 12 chapters and after withdrawal.
12. Listen to `/v1/attempt-events` through different API processes as author, classmate, a student in another class and teacher. Check `data: club` recipients and reconnection. Withdraw, report or remove a class card during practice. Verify state updates, cross-class and invalid-ID rejection, batches above 48 cards, network warnings and write permission for self-assessments.
13. With synthetic data, save and self-assess Chapter 1 cards on schema 17. Upgrade in sequence to 18, 19, 20 and 21 and verify the original state and XP. Use `as-10-02-3` to check saving, unsaving, initial assessment and retry deduplication. Reject well-formed IDs absent from the catalogue. Disable reports and helpful votes on built-in cards. Withdrawn class cards must disappear from recommendations and saves.
14. At `/#flashcards`, verify 388 built-in cards covering 97 topics in 12 chapters. Check search, resumption, mixed due groups, empty states and later-day recall. Paths must omit prompts. Fetching a group must create no receipt. `view=summary` omits card arrays, `view=saved` includes only saved cards and default reads remain compatible with v0.35. Check access with teacher and other-class accounts.
15. At `/#today`, compare the four original fields in the default plan and `view=today`. With unchanged same-day records, compare the separate weekly report and exam badges. Test changing topic, restoring the recommendation, invalid parameters, Shanghai date changes, different task and badge questions, teacher remarking and permission revocation. Refresh recommendations before opening an outdated question.
16. Test peer cards as the owner, a classmate, another class and a teacher. Keep unapproved cards private and exclude the reader’s own published posts. Repeated checks of the same card count once per day. Refetch after withdrawal, report-based hiding or removal and verify the card is absent. Teachers cannot read personal student routes. Reads create no self-check receipts, XP or additional posts.
17. Open `/#relay` as student and teacher. Inspect this week and last week in Shanghai, chapter rotation, empty-class guidance and submission for review. Have two authors publish cards across three topics. Two classmates practising others’ cards should leave the class topic count hidden. After a third joins, check deduplication and require practice across three topics for completion. Personal badges must be private.
18. Repeat self-assessments in one topic. Practising personal or built-in cards, saving and liking must not advance the relay. Older cards beyond the normal preview must remain available in the current chapter. Test reporting, reinstatement, removal, withdrawal, disabled accounts and cross-class access. After Monday’s rotation, block old topics in relay mode. Repeated page visits add no receipts or badge awards.
19. With synthetic classes, test empty exam checks, practising one’s own cards and cross-class requests. After practising a published peer card, reloading the list must never start a check. Concurrent starts must store one record for the question. Prevent duplicate checks on the same topic and week. Stale dates or wrong question IDs return 409.
20. Test both edges of the first-attempt window, family variants, missing part marks, corrections and teacher remarking. Feedback opens only the student’s own accessible first attempt. Block lookup after withdrawal. Check the effect of private practice, revoked permissions and minimum participant counts on teacher totals.
21. Rehearse schema 25 recovery and rollback to an independent schema 24 copy. Verify retention and reconciliation of post-upgrade data. Block outbound traffic from recovery.
22. Test platform examples in an empty synthetic class. Preview and publish as teacher and observe same-class updates. Verify class isolation, roles, same-week retries, concurrent edits by two teachers and Monday rotation. After withdrawal, new groups must use platform examples. Open groups can finish private self-assessments.
23. Practise one card through different entry points, reopen weekly examples and confirm that only remaining cards resume. Keep saves and assessments private. Repetition must not duplicate marks, advance peer practice or unlock checks. After completion, choose a topic. Verify a blank draft and unchecked consent. Nothing is posted before submission or shared before approval.
24. Have two and then three classmates practise several cards by one author and take exam checks. Deduplicate practice, passing and improvement independently, requiring three people each. Repeated card practice, repeat attempts on one question, missing part marks, other submissions on the card practice date and private practice must never generate false improvement. Check Shanghai midnight and both 28-day windows.
25. Open feedback via `/#impact`, My posts and the creator studio. Verify teacher denial, class isolation, visible-page updates, reconnection and small screens. Recheck on the next read after withdrawal, remarking or revoked marking permission. Return only the rules, the author’s published card count and three flags. Exclude scores, participants and per-card details.
26. For the historical v0.48 build, retest its five student seats, rate limits and fault recovery. Record only aggregate request volumes, errors and P95 latency separately for the home page, relay, weekly examples, card retrieval, exam checks, flashcard feedback and drafts. Earlier results below are for comparison only.
27. Save a partial card under a synthetic account and reopen it. Deny access to teachers, classmates and other classes. Concurrent edits from one revision must retain only one change. Only one of two concurrent attempts to create drafts 12 and 13 can succeed. Check deletion retries, stale save replay, cleared draft content and the absence of notifications, XP and model calls.
28. Both direct posting and draft submission must reject missing sides, identical sides, whole copies of platform examples and personal details. A failed submission preserves the draft. Success creates one pending post. Verify identical retries and conflicting request IDs across drafts.
29. As teacher, author and classmate, test feedback, both resumption paths, version comparisons, repeated returns and publication. Test cross-class access, changing the linked question, replay and concurrent moderation. Contributions and badges must lose eligibility together on temporary removal or withdrawal.
30. Test recommendations based on lost marks, resuming on another day, the six core units, replacement after two mistakes, delayed replay, a mixed challenge prioritising mistakes and review of original questions after completion. No progress may leak between accounts. Exam marks, daily challenges and XP stay unchanged.
31. For Chapter 1 and daily challenges, test unique, ambiguous and absent matches, invalid input, a second incorrect answer, student isolation and delayed replay. Selecting a self-check option sends no request and awards no XP. Reopening restores the hint. After correction, only the method appears in review. A stored daily plan without answer records must accept the first submission.
32. Check cross-chapter due cards, Chapter 1 resumption, replay and replacement, check-ins spanning midnight, comment unlocking for the same question, teacher moderation, invitation resets and old-session revocation. Verify these through the school deployment endpoint before release.

### Development checks

Point `SCHOOL_TEST_DATABASE_URL` at a dedicated loopback test database named `cs_validation_v023`. Use a test account allowed to create and drop temporary schemas. For event streams, point `SCHOOL_TEST_REDIS_URL` at an isolated, unused, non-zero Redis test database. For bank checks, set `SCHOOL_TEST_9618_CATALOG` to the read-only snapshot and `SCHOOL_TEST_CATALOG` to the published `catalog.sqlite3` beside a complete `catalog.grading/` directory. Use absolute local paths for both. Review `skipped` results. Missing configuration skips the affected checks.

```sh
(
  set -e
  for test in part_marks review_parts student_marks student_path today_focus exam_badges learning_links \
              starter_cards cards_systems cards_software cards_programming \
              card_path card_prompts card_studio contributions card_retention community topic_community relay \
              checkpoint_schema peer_checkpoint lesson_schema draft_schema draft_http \
              study_growth followups attempt_history attempt_updates
  do
    python -m unittest discover -s tests -p "test_${test}.py" -v
  done
  python -m unittest discover -s tests -p 'test_*relay*lesson*.py' -v
  python -m unittest discover -s tests -p 'test_*impact*.py' -v
  python -m unittest discover -s tests -p "test_links_*.py" -v
  python -m unittest discover -s tests -p "test_daily_*.py" -v
)
```

These checks exclude production role grants, reverse proxies, real load and backup recovery.

## Historical v0.23 verification scope

An isolated WSL2 Alpine ARM64 environment ran Docker Engine 29.5.2 and Compose 2.40.3 with a dedicated project, volumes, secret files, empty OpenAI project credentials and loopback port 18089. Six services were built and started. Migration reached schema 6. Windows and WSL readiness probes passed. An authorised synthetic submission and its retry returned the same ID. With an empty key, the worker referred the answer for manual marking. The teacher marked it successfully and the student saw one submission and the confirmed mark. A student request to the teacher queue returned 403. The archive produced by `backup.sh` inside the container passed SHA-256 verification and restored to a new database. Schema 6, one job and one teacher review matched the source. The test containers and dedicated engine were stopped afterwards.

A separate logical dump and single-transaction restore on a temporary PostgreSQL 17.12 database produced identical full-content fingerprints across 10 tables and 15 synthetic records. Checks covered teacher marks, topic mappings, assessment, historical replay offsets and tutor evidence digests. This small sample took 0.295 seconds to export and 0.242 seconds to restore. Measure RPO and RTO with the target data volume at school.

A failure drill terminated a worker’s dedicated database connection after it claimed a job and before it committed the outbound state. Once the lease expired, a replacement worker sent one request through the production Responses client to an in-memory protocol fixture. Later polls claimed zero jobs. When the running voice admission service lost Redis, both HTTP tickets and WebSocket handshakes returned 503 with zero calls to OpenAI. This run used no live credentials and established no live model, cost or latency results. See `verification.json` for machine-readable results.

Rerun with `python -m deploy.recovery_drill`. Set `RESTORE_TEST_ADMIN_URL` to a dedicated test database connection with CREATEDB and CREATEROLE. Put `pg_dump` and `pg_restore` from the matching PostgreSQL major version on PATH. For marking integration checks, set `GRADING_TEST_DATABASE_URL` and run `python -m unittest discover -s tests -p test_production_grading.py -v`.
