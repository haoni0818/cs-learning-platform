# School production service · v0.65 and release history

**For the v0.65 pilot, start with the [school IT handover](SCHOOL-IT.md) and [deployment and recovery manual](deploy/README.md).** Verify an isolated restore of the pre-upgrade backup. Verify schema 34, grants and the [student gateway](deploy/internet/README.md). All three are unchanged from v0.64. Release the API, worker and web client together. IT verifies approved identities, the student HTTPS entrance and the private staff entrance before access.

The historical sections record the service design at **v0.43 (schema 21)** and the upgrade path from v0.35 through v0.43. Use scripts, grants, images and configuration from the matching release for a historical migration or restore. Repository links here open the files in the current checkout. Never apply a historical schema target to a current installation.

## Public source and school access

The complete [source repository](https://github.com/haoni0818/cs-learning-platform) and its commit history are public. Anyone can inspect answers and explanations for the 42 Chapter 1 and 2 practice items. Use these for open revision. Use separate protected materials for confidential assessments.

Students and other contributors can work in the same repository with synthetic fixtures. IT reviews the selected commit before deployment. School accounts, student records, submitted work, service credentials, database dumps, original papers and mark schemes stay in controlled storage outside Git. Repository access grants no access to the school service.

## Service layout

The school hosts the asynchronous API, PostgreSQL, Redis and marking worker. OpenAI Realtime provides voice inference. OpenAI Responses supports text tutoring and suggested marks. The project key stays on the server. The configured defaults are `gpt-6-luna` for text and `gpt-realtime-2.1-mini` for voice. Model use requires separate approval. The original workstation runs at `http://127.0.0.1:18086/`. Microphone access on other school devices requires an accessible HTTPS domain. See [voice configuration](VOICE.md).

### Identity, sessions and voice capacity in v0.51

**Original Windows workstation.** The separate personal application `desktop.preview:app` listens only on `127.0.0.1:18086`. Its operator can access the teacher and seven preset student profiles. The local Windows user protects the encrypted name mapping. Role tokens stay on the server. Background sessions last up to seven days and can be renewed by double-clicking the launcher. Starting with `-RequireLogin -ShowAccess` switches to separate synthetic test accounts. Use this mode only on a computer under one person’s control. Never forward it to the school network.

**School service.** Random UUIDs identify the class, students and teacher. The school can retain the identity mapping internally. Teachers use short-lived tokens. Once a profile exists, the teacher can issue an individual, single-use invitation valid for 24 hours. Students register, sign in with a password and receive an HttpOnly session. Resetting the account invalidates the old account and existing sessions. AI permissions are independent of sign-in.

PostgreSQL checks credentials, roles and expiry. Student HTTPS logins issue Secure, HttpOnly, SameSite=Strict cookies valid for 12 hours. Each account keeps up to five active cookie sessions. Signing out or switching accounts revokes only the current browser session. An optional `X-CS-Session-Tag` must match that cookie and cannot grant access by itself.

Ordinary study has no shared seat limit or presence heartbeat. Redis still enforces rate limits. The private voice service admits up to five simultaneous calls across all workers and one per learner. The public student gateway blocks voice and teacher routes.

**Historical administration commands.** Run only from a trusted administrator environment. Replace the angle-bracket placeholders with the class UUID, student UUID and a new file in a protected location. Issue credentials and grant only the approved purposes for the student. The student must also confirm sharing in the interface for the current use.

```sh
python production_admin.py issue-token --tenant <class-uuid> --subject <student-uuid> --role student --output <new-protected-file>
python ai_permissions.py --tenant <class-uuid> --student <student-uuid> tutor grading voice
python ai_permissions.py --tenant <class-uuid> --student <student-uuid>
python production_admin.py revoke --tenant <class-uuid> --subject <student-uuid>
```

The third command revokes every AI purpose for that student. The fourth revokes login tokens. The original personal workspace initialises optional AI permissions for the operator’s new input when creating preview identities. That setting cannot authorise use of real student data.

## AI data boundaries

| Action | Content eligible for transfer to OpenAI | School controls |
| --- | --- | --- |
| Save only, submit to a teacher or view progress | None | Saving leaves the answer outside the marking queue. Explicit teacher submission allows a teacher to publish an official mark. |
| Create a card, save a private draft, view examples, rate recall or join the class relay | None | Recommendations and personal relay badges are private. Writing prompts are local. Classmates see content only after voluntary submission and teacher approval. |
| Review the impact of published cards | None | Aggregate across the author's cards. Each indicator requires three distinct classmates. Return only the rules, the author's current published card count and three Boolean flags. |
| Text tutoring on an answer | Public question text, current query, a limited compatible conversation history, filtered categorical or numeric learning evidence, and the current answer only if separately selected | Keep identities, raw profiles, teacher comments and hidden marking criteria at school. Isolate old context after consent is revoked or evidence changes. |
| AI marking | Question, mark scheme, necessary images, maximum mark and the authorised answer for this submission | Screen common identifiers. Show validated practice marks and feedback directly. Preserve the answer if processing fails so the student can submit it to a teacher. |
| Voice tutoring | Audio after the student activates the microphone, teaching instructions, public text and maximum mark of the selected exercise | Issue a short-lived, single-use ticket and recheck permission periodically. The local application retains neither audio nor transcripts. |

Responses requests use `store:false`. Provider retention and abuse monitoring depend on the school project’s data controls. Remind students before microphone activation to avoid names and other identifying details. Speech and free text can still disclose personal information. See [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data).

## Teaching data and reliable submission

Mount the school bank read-only as `SCHOOL_CATALOG`. For the earlier strict subset, the command was `python production_admin.py import-catalog <snapshot-path>`. The [full 970-question release](QUESTION_BANK.md) requires the complete directory with supplementary images and grading files. Teachers can inspect the original images and mark schemes.

Import reviewed historical homework from upstream JSONL releases through `student_memory_exchange.py`. The [Student Memory exchange](STUDENT_MEMORY_EXCHANGE.md) uses a class identifier, random student identifiers and evidence references. The upstream project retains control of the source profiles. Avoid processing or editing those source records a second time.

Retry the same submission with its original `request_id`. Workers claim jobs under leases and release database row locks during OpenAI calls. Explicit rate limits allow bounded retries. If a worker fails after sending a request and its outcome is unknown, retain the submission and surface the error. Avoid sending it again or charging twice. See the [deployment manual](deploy/README.md) for migrations, least-privilege roles, backups and recovery.

## Historical migration reference

The target for the following sequence is **v0.43, schema 21** on PostgreSQL 17. Apply intervening migrations in order and replay the matching grants. The sections below run from newest to oldest for release lookup.

| Upgrade | Application schema | Main change |
| --- | --- | --- |
| v0.42 → v0.43 | 20 → 21 | Private card drafts |
| v0.41 → v0.42 | 20 | Private author impact view |
| v0.40 → v0.41 | 19 → 20 | Weekly teacher card selections |
| v0.39 → v0.40 | 18 → 19 | Voluntary exam checks |
| v0.38 → v0.39 | 18 | Class relay |
| v0.37 → v0.38 | 18 | Today's focus |
| v0.36 → v0.37 | 18 | Exam badges |
| v0.35 → v0.36 | 17 → 18 | AS card catalogue |

### v0.42 → v0.43

Keep PostgreSQL 17. Close access, drain in-flight jobs and pause writes. Back up schema 20 and verify restoration in an independent database. Run the release’s [migration](production_store.py) and [grants](deploy/grants.sql). Verify schema 21 and draft privileges. Switch the API, marking worker and static files together. This upgrade requires no reimport of student profiles or extra model consent.

To return to v0.42, preserve the entire upgraded database and its changes. Restore the original schema 20 backup in a separate empty database. Never run the earlier application against schema 21. Follow the [recovery procedure](deploy/README.md).

#### Private flashcard drafts and submission

- Students resume their own drafts in [Card studio](http://127.0.0.1:18086/#creator). Editing and opening examples do not save automatically. Enter at least one side before saving. Private drafts stay outside teacher review, class sharing, badges and grading. Examples and checks run locally.
- The [draft API](card_drafts.py) checks the role, current class membership and owner. Class, student and draft UUID identify each record. A student may have 12 active drafts per class. The API role may read, insert and update designated columns. It cannot change ownership or delete rows. The marking worker has no access. Application checks enforce student and teacher scope. Protect database administrator access separately.
- Transactional locks serialise an author's writes. Each form carries a version. If two windows submit different edits, only the first valid write succeeds. Replaying an identical request cannot duplicate a save or a submission. An old save cannot recreate a deleted or submitted draft.
- Direct posts and draft submissions use the [same validation](community.py). Both sides are required and must differ after normalisation. A whole card cannot match one of the 388 built-in cards exactly. The author and teacher remain responsible for accuracy. The web form requires affirmative consent. Draft submission also checks the strict Boolean `consent=true`. It may use the latest unsaved edits. Creating the pending post and clearing the draft happen in one transaction. A conflict or validation failure leaves the draft intact.
- After deletion or submission, the current row clears the topic, title and body. It retains ownership, draft ID, version, state, update time and, for submissions, the request ID. This allows stale writes to be rejected and retries checked. The post retains submitted text. Older backups or database logs may retain previous text. Apply school access, retention and deletion rules to drafts and archives. Exclude bodies from application and proxy logs and prevent shared caching. Keep role-switching previews off shared devices.

### v0.41 → v0.42

Confirm schema 20 and retain the v0.41 PostgreSQL 17 tables and role grants. Deploy matching API, worker and static assets and clear stale web caches. This release adds no database migration, background job, model permission or profile import. To roll back, redeploy the complete v0.41 build and retain schema 20 and newly recorded learning data.

#### Private author impact

- Students open [My submissions](http://127.0.0.1:18086/#impact) or Card studio. `GET /v1/community/impact` runs a read-only, repeatable-read transaction for the signed-in author and current class. Teachers cannot use it. The visible student view refreshes about every five seconds. Disable shared proxy caches and exclude responses from logs.
- The [impact API](writer_impact.py) combines all of the author's currently published cards. The `reached` flag requires self-rating receipts from three distinct eligible classmates in the last 28 Shanghai calendar days including today. Exclude the author, platform examples, flips and other interactions. Each learner counts once per indicator.
- The `passed` flag requires three distinct classmates to pass [exam checks](peer_checkpoint.py) explicitly linked to those receipts. A question on the same topic alone is insufficient. Use school submissions and exclude private practice. Apply the check rules for first submission time, question family, archived evidence, marking permissions and relevant parts.
- The `improved` flag requires three of those learners to meet the [cross-question evidence rules](impact_evidence.py). Use the latest same-topic school submission in the 28 Shanghai calendar days before the rating day. It must be a failing first attempt from a different family. If it was a retry, passed, archived, missing part marks, unmarked or tied in time, stop there. Never search back for a more convenient failure. Ratings have day precision only. Suspend comparison if another same-topic school submission occurred between the rating day and the check’s first submission.
- Recalculate on every read. Withdrawal, removal, reporting, account suspension, regrading, consent changes or elapsed time can clear a flag. A false flag makes no distinction between zero participants, too few participants and insufficient evidence. Responses omit identities, peer counts, marks, individual cards, topics, question IDs and times. List filters never narrow the aggregation.
- Three-person thresholds reduce disclosure risk. People familiar with the class may still infer participation from outside information. Explain the use to students and restrict access and screenshot distribution. Volunteers and learners with comparable marks are selected samples. These figures cannot estimate whole-class improvement or prove one card caused improvement. Never grade or rank individuals from them.

### v0.40 → v0.41

Keep PostgreSQL 17. Close the entrance, finish in-flight marking, pause writes and verify the backup. Apply the v0.41 [migration](production_store.py) and [grants](deploy/grants.sql). Confirm that `SELECT max(version) FROM school_schema` returns 20. Switch the API, worker and website together and clear cached assets. This release adds no environment variables, background jobs, model calls or student imports.

To recover v0.41, restore the schema 20 archive in isolation. Check selection history and the last withdrawal for each class and week. Before returning to v0.40, stop writes, take a complete schema 20 backup and restore the earlier schema 19 backup to a separate new database. Preserve the original. Reconcile submissions, marks, revoked permissions, withdrawn posts and selections since the restore point. Schema 19 cannot store selection versions. See [rollback guidance](deploy/README.md).

#### Weekly example cards

- [Teachers](http://127.0.0.1:18086/?view=teacher#relay) preview built-in cards for the current chapter, select three different topics and publish explicitly to their class. The client submits only ordered card IDs. Publishing, updating and withdrawing each append a version. Chapters rotate on Mondays in Shanghai. Platform examples fill the gap when no valid teacher selection exists.
- [Students](http://127.0.0.1:18086/#relay) resume using their own ratings for the week. Teachers cannot see their bookmarks or practice flags. Withdrawal affects future sets. Students can finish an already open example as personal practice. Existing XP rules apply. Examples confer no peer relay or exam-check credit.
- After practice students may choose a topic and open a blank draft. It receives no source card, answer or personal record. Creating a selection does not create a post. A student must consent and submit for teacher review.
- The [selection API](relay_lesson.py) checks class identity and current version on write. The `school_api` role has only `SELECT` and `INSERT` on `school_relay_lessons`. The marking worker needs no access. Store only class, Monday date, version, request UUID, card ID array and write timestamp.

#### Exam-check evidence and permissions

- Students explicitly opt in on the [exam-check page](http://127.0.0.1:18086/#checkpoint). Listing checks, practising cards and opening the relay create no check. If no eligible card or earlier check exists, the page directs students to the relay. On confirmation the [check API](peer_checkpoint.py) links the learner’s own valid self-rating receipt for a classmate’s card in the same class. Store only class and student identifiers, Monday date, topic, exam question ID, receipt request ID and start time. Keep card text, author, submission and marks out of the check table.
- Eligibility covers the previous seven Shanghai calendar days including today. Each student can start once per topic and once per question per week. Only the first submission of the specified fresh question strictly within 168 hours of starting qualifies. Follow the [mark rules](learning_progress.py) and [topic links](skill_progress.py). The whole question or every linked part must reach 80%. Later corrections cannot replace the first attempt. Suspend judgement without reliable part marks. Recheck card visibility, revised marks and permissions at read time.
- Lists contain no submission IDs. When the student requests first-attempt feedback, `GET /v1/community/checkpoint/first?topic=...&question_id=...` rechecks class, ownership and current visibility. Only `passed`, `review` and `missing` can return the original submission as `{"id":"…"}`. Other unavailable records return 404. Exclude query strings and returned submission IDs from proxy logs.
- The [teacher summary](http://127.0.0.1:18086/?view=teacher#checkpoint) covers the class’s checks started in the last 28 Shanghai calendar days with valid marks. Exclude private practice. Below three distinct eligible students return only `{"ready":false}`. With at least three, calculate the pass rate by check. Omit individual, card, author and question details. Participation is voluntary and other revision or question difficulty can affect marks. Avoid causal claims.
- Starting a check creates no answer, model request or extra award. Later submissions use the ordinary authorisation flow. Check records can be linked to student profiles. Include them in school access controls, backups and retention policy. Restrict caches and log content. The links above use the private workstation. On the school site, sign in and open `/#checkpoint`.

### v0.39 → v0.40

Keep PostgreSQL 17. Suspend access, drain marking, stop writes and verify the backup. Apply the v0.40 [migration](production_store.py) and [grants](deploy/grants.sql). Verify that `SELECT max(version) FROM school_schema` returns 19. Switch to the matching API, worker and website. Grant `school_api` only read and insert access to `school_peer_checkpoints`. The marking worker needs no access. Older ratings lack precise times. The migration infers no start times and creates no checks for historical submissions.

For v0.40 recovery, restore the schema 19 archive in isolation. Check links among exam checks, rating receipts, questions, times and permissions. Before returning to v0.39, pause writes, save a full schema 19 backup and restore the pre-upgrade schema 18 backup in a separate database. Preserve the original. Reconcile subsequent submissions, marking, permission revocations and withdrawals. Schema 18 cannot hold the new check records. Complete reconciliation before switching to avoid losing data or resending grading requests. See [deployment and rollback](deploy/README.md).

### v0.38 → v0.39

Retain schema 18. Replace the API, worker and web assets together and clear stale caches. Class relay has no separate progress table, background task, model call or extra database grant. To return to v0.38, switch the application and web assets together. Retain submissions, moderation, interactions and ratings.

#### Class relay data and identity

- Students open the relay from class sharing and teachers from moderation. Both can use `/#relay` after signing in. Student `GET /v1/community/relay` includes personal status. Teacher `GET /v1/teacher/community/relay` returns only class aggregates and published card counts. Each request calculates this week and last week in one read-only, repeatable-read transaction. The server chooses date, chapter, identity and class. See the [API rules](deploy/README.md).
- The [relay calculation](class_relay.py) counts class members with a revision profile or unexpired student token and excludes disabled accounts. The personal preview further intersects that set with preset class seats and mapped names. The API joins on internal random IDs and omits peer identities, posts and marks. Students see only their own pending, published and practice status and badges. Below three practising students, the database query withholds the class count of topics practised. Fetching actual cards checks permissions separately and returns the required IDs and content.
- The visible, idle [relay page](web/school-ui/class-relay.js) polls every 1.7 seconds while the chapter has published cards and the goal remains open. Otherwise it polls every 12 seconds. Polling stops in background tabs and while composing a card. Published post changes trigger class notifications. Personal ratings use existing receipts without broadcasting rating events to peers. Opening a page, fetching a set or viewing a badge creates no rating. Prevent shared caches for relay and set responses. Keep bodies out of logs.
- For backup and restore, check class membership, profiles, account state, token expiry, card IDs, moderation and rating dates. Reconcile disabled accounts and withdrawals first, then verify results against current records. Token-only members stop counting on expiry. Check the appropriate chapter for each Shanghai calendar week when restoring across weeks. See [recovery](deploy/README.md).

### v0.37 → v0.38

Retain schema 18. Deploy API, worker and website together and clear static caches. [Today’s focus](today_focus.py) is calculated on demand. It requires no new tables, grants, background jobs, imports or model calls. For rollback redeploy the complete v0.37 build.

#### Student home and access control

- [Student path](student_path.py) serves `GET /v1/student-path?view=today`. The plan, `week` and `focus` come from one read-only, repeatable-read transaction using Shanghai dates. Students can read only their own progress. Selecting `topic` changes only the topic. The teacher or personal assignment `task` and badge candidate `target` are calculated independently. Completing a task need not qualify as a new-question check.
- If the combined result is unavailable, the [home page](web/school-ui/study-plan.js) tries separate plan and weekly report requests. Verify that the response contains both `focus` and `week`. Seeing a plan alone cannot confirm the upgrade. [Today’s focus](web/school-ui/today-focus.js) rechecks the day's assignment, stage and question ID before opening a paper. Keep mark and class-state notifications. Check refreshes after regrading, consent revocation and date changes.
- `focus.peers` counts visible same-topic cards by other class members and the current student’s own ratings. Omit classmate identities, card IDs and bodies. The [card API](card_path.py) rechecks visibility when starting practice, then returns available IDs and content. The latest read governs withdrawals, reported posts and removals. Protect individual plans, weekly reports and card sets as learning data. Prevent shared caching, response logging and disclosure of learning records to third parties.

### v0.36 → v0.37

Retain schema 18. Update the API, worker and static assets together. [Exam badges](exam_badges.py) and [skill progress](skill_progress.py) are read-only calculations with no writes, model requests or scheduled jobs. To return to v0.36, restore the earlier application processes and web assets together. Keep the database version and cross-check recalculated marks and schedules.

### v0.35 → v0.36

Keep PostgreSQL 17 and move the application schema from 17 to 18. During the maintenance window, close access, finish marking, pause writes and verify the backup. Retain earlier images and configuration. Compose applies schema and role grants through its migration service. For manual deployment from the v0.36 source directory, run `python production_admin.py migrate` as the owner, then apply [grants.sql](deploy/grants.sql). Verify that `SELECT max(version) FROM school_schema` returns 18, then switch the API, marking worker and website together.

The [migration](production_store.py) changes constraints on `school_community_interactions` to support bookmarks for built-in cards in Chapters 2–12. Chapter 1 IDs, submission UUIDs, rating history, XP rules and daily challenges remain compatible. No regrading or profile import is needed. **The v0.35 API requires schema 17.** To roll back, restore the earlier archive on a new isolated volume. Reconcile new records and revoked permissions before switching. Never edit the version number manually or delete new card records. See the [deployment manual](deploy/README.md).

## AS cards and student progress

[as_cards.py](as_cards.py) assembles the 388 built-in cards across 97 topics and ships with the application. IDs `ch1-01` through `ch1-24` retain their original meaning. New IDs follow `as-<chapter>-<topic-within-chapter>-<sequence>`, for example `as-10-02-3`. Chapter and topic use two digits each. The sequence runs from 1 to 4. Bookmarks and ratings persist by card ID. Never renumber or reuse IDs when changing display order. Class cards use submission UUIDs and require class and publication visibility checks. See the [Cambridge 2026 pseudocode guide](https://www.cambridgeinternational.org/Images/697401-2026-pseudocode-guide-for-teachers.pdf) for programming notation.

The student client reads [`GET /v1/card-path`](card_path.py) for personal progress, recommendation reasons and counts. It calls `GET /v1/card-session` to start a set. Each read has its own read-only, repeatable-read transaction. If a rating or withdrawal occurs between requests, the second read determines what is available. For achievements only, use [`GET /v1/study-growth?view=summary`](study_growth.py). Use `view=saved` for bookmarks. Omitting `view` preserves the complete v0.35 list format. Record each rating with `POST /v1/study-growth/cards/{card_id}`. Reuse the same request ID and choice on retries.

In v0.65, `next` and `topic` sessions include an optional `concept` object on the 24 built-in Chapter 1 cards. Its `front` and `back` support personal recall. The Boolean `example` indicates when to offer the original `title` and `body` as a worked example. Keep the same card ID, bookmark, visibility rules and rating endpoint. Teacher activities and class sessions continue to use the original prompts. The public guest site keeps its own self-ratings and review dates in the browser. It does not write school receipts.

Recommendations use school-held records. This flow sends no cards or learning data to OpenAI. Keep self-ratings separate from exam marks. The image can include the static card catalogue. Prevent shared caching of personal routes, bookmarks and practice responses. Check older bookmarks, later-day review of new cards, withdrawn class cards and retries separately. Catalogue size says nothing about how many cards a student has mastered.

## Submissions, progress and live marking

**v0.63** · [Homework revisions](homework_edits.py) preserve the original submission. Teachers submit the version they marked. [Question flags](question_flags.py) are personal to each student. A [daily plan](homework_daily.py) can freeze one starting variant for a later homework review. Verify schema 34, updated grants and gateway, [release checks](deploy/README.md#v063-release-checks) and [rollback safeguards](deploy/README.md#roll-back-from-v063).

**v0.62** · [Feedback practice](feedback_checks.py) links [original practice items](feedback_items.py) to eligible teacher reviews. The student reads `/v1/feedback-check` with an attempt UUID and revision and submits a response to the same path without a query. Schema 33 stores up to three try receipts for the learner and teacher revision. A partial unique index permits one pass per revision. Practice leaves the original mark intact. Review the [release checks](deploy/README.md#v062-release-checks) and [rollback limits](deploy/README.md#roll-back-from-v062) before accepting work.

**v0.61** · [Teacher feedback acknowledgements](feedback_reads.py) track the revision seen by each student for their own attempt. `GET /v1/followups?checks=true` includes unread feedback. `PUT /v1/feedback-read` requires the attempt UUID and teacher revision. A newer review becomes unread and attempts to acknowledge an older one return 409. Schema 32 links each marker to the attempt owner and teacher review. Earlier reviews have no inferred read date. Apply [column grants](deploy/grants.sql), run the [release checks](deploy/README.md#v061-release-checks) and review the [rollback limits](deploy/README.md#roll-back-from-v061).

**v0.60** · [Homework drafts](homework_drafts.py) store a private working copy per learner, class and question in schema 31. A student reads the current assignment with `GET /v1/homework-draft?question_id=9618_s24_12_q1` and saves with `PUT /v1/homework-draft`. The opaque version protects a newer edit. Only a deliberate submission of the matching text and version through `POST /v1/attempts` enters teacher marking. Apply the [grants](deploy/grants.sql), check [release and restore](deploy/README.md#v060-release-checks) and review [rollback limits](deploy/README.md#roll-back-from-v060) before accepting work.

**v0.59** · [Question feedback](community.py) adds one editable 1–5 star rating per learner, class and question. The student gateway admits `POST /v1/community/rating` without a query. Replies use the existing contribution route and link to the same class and question through `reply_to`. Keep `parent_id` for author revisions. The API checks eligibility and moderation. The grading worker has no access. Restore and reapply [grants](deploy/grants.sql) before reopening access.

**v0.59** · [Chapter 2 paper practice](paper_practice.py) links nine topics to [verified original paper fields](network_papers.py). Both paper routes accept `chapter=2` and default to Chapter 1. Omit the unit or request unit 0 for an overview. Answers use Chapter 1 units 1–6 or Chapter 2 units 1–9. Schema 30 stores Chapter 2 as 101–109 in `school_paper_checks`. Existing Chapter 1 receipts, identifiers and grants stay unchanged. The optional Today summary includes paper progress. These field checks leave exam grades and XP unchanged. Follow the [release checks](deploy/README.md#v059-release-checks) and [rollback limits](deploy/README.md#roll-back-from-v059).

**v0.58** · [Chapter 2 communication](network_run.py) adds nine topic sets and one mixed challenge. The student reads `GET /v1/chapters/2` and submits to `POST /v1/chapters/2/check`. The optional Today query `?view=today&journey=true&networks=true` on `/v1/student-path` adds a personal summary. Store Chapter 2 practice in `school_network_checks` separately from exam marks. Only the API can read and append receipts. Preserve the [versioned questions](network_items.py), order and option shuffle when restoring a backup. Test [replay, scope and recovery](deploy/README.md#v058-release-checks) with synthetic accounts.

**v0.57** · [Chapter 1 warm-ups](recall.py) use `GET /v1/recall?warmup=true` with the signed-in student's existing review records. The plain request retains the previous response. The daily goal covers up to three distinct scheduled skills, including variants after past-paper corrections. Each answered skill counts once on the Shanghai calendar day, even after a miss. Only correct scheduled answers advance the review stage. Optional practice and unrelated AS skills do not count towards this goal. Run the [warm-up checks](deploy/README.md#v057-release-checks) after upgrading.

**v0.56** · The private [teacher report](teacher_daily.py) reads the class's Daily three activity over seven Shanghai calendar days, including today. `GET /v1/teacher/daily-review` groups each student's latest evidence by skill. Completion requires three passed steps on one day. The API returns a shared mistake example only when at least two learners have the same recognised pattern. The report contains private per-student rows. Present only the [authored starter](teacher_lessons.py) and its worked solution. Verify [access and display isolation](deploy/README.md#v057-release-checks) before classroom use.

**v0.55** · [Daily three history](daily_history.py) shows a student's attempted questions over 28 Shanghai calendar days, including today. `GET /v1/daily-path/history` uses a read-only transaction and the signed-in student's identity. The first page shows up to eight rounds per step. Earlier rounds use the same day, step and a cursor. Active questions and matching pending teacher checks keep their solutions hidden. Opening history leaves marks, XP and review dates unchanged. Run the [release checks](deploy/README.md#v057-release-checks) after regenerating the student gateway.

**v0.54** · The Daily three recap links missed skills to the private mistake book. Optional practice leaves marks and review dates unchanged. New short scheduled reviews use a variant identifier that v0.53 can misinterpret. Follow the [review checks](deploy/README.md#v057-release-checks) and [restore compatible data or retain a compatible reader](deploy/README.md#roll-back-from-v054).

**v0.53** · After a student corrects a Chapter 1 skill, a teacher can assign a fresh [quick check](quick_checks.py). The student has one attempt and can reopen the worked solution after answering. The teacher sees the outcome. Local checking makes no model call and leaves marks, check-ins and XP unchanged. Schema 28 stores the private assignment, variant and result in `school_quick_checks`. Treat answer digests and request IDs as personal data. See the [v0.53 rollback](deploy/README.md#roll-back-from-v053).

**v0.52** · The [progress view](docs/PROGRESS.md) opts into Chapter 1 activity on the existing student transfer endpoint. The read-only projection uses schema 27 and the existing API grants. The date of a timed attempt in the spaced practice report is the time the paper closed. Submission history keeps the marking request timestamp.

**v0.51** · A timed session saves answers, flags and position against a revision and server deadline. Finishing or expiry seals it. Only an explicit marking request submits nonblank answers for teacher or authorised AI marking. A repeat request in the same mode reuses the linked attempts. The mode is fixed on submission.

The student-only `GET /v1/community/quest` returns progress towards three distinct classmates marking someone else’s work Helpful this week. Only active votes on published posts in the same class count. The week starts Monday at midnight in Shanghai. The challenge reveals no identities and grants no extra XP.

School services calculate new-question checks and later recall from existing records. When a teacher confirms an assignment for a check, the server revalidates the whole group in the write transaction. See the [API field reference](deploy/README.md).

Each API process uses one persistent PostgreSQL connection for `LISTEN` in addition to its connection pool. Keep that connection in the same database session. Disable reverse-proxy buffering for `/v1/attempt-events`. Disable shared caching and set the idle timeout above the 15-second SSE keepalive. The stream rechecks authorisation and sends change signals only. It does not renew a login. The deployment example uses 90 seconds.

Teachers and students receive two notifications through one authenticated server-sent events (SSE) stream.

| Event | Browser action |
| --- | --- |
| `data: sync` | Reload the student's latest 50 submissions or the teacher's class queue and update by submission ID. |
| `data: club` | Refresh the relevant sharing list or recheck the current practice cards. |

Neither event carries names, answers, marks, post content or moderation comments. After a disconnect, resubscribe and fetch current state. Health checks cover PostgreSQL and Redis. Acceptance also requires verifying that browsers receive both types of change.

Saving or deleting a private draft sends no class notification. Submission and moderation changes notify through PostgreSQL `school_community_changed` after commit. Private changes go to the author and the class teacher. Public changes notify the class. Reading the updated content still requires authorisation. Cross-chapter badges count only the author's currently published cards and recognise coverage of 3, 6 and 12 chapters. Studio recommendations, marks and submissions are personal learning data. Prevent proxy caching and logging of request or response bodies.

The teacher queue returns the oldest 50 submissions by default and replenishes them in order after marking. The `X-Queue-Total` header gives the entire class backlog from the same query. Teacher feedback drafts stay in the current page. If two teachers publish the same version concurrently, the database rejects the later conflicting write. Assign marking responsibility by class where possible. Students see published teacher marks and feedback and validated AI practice marks, part marks and suggestions. Only authorised teachers can read hidden marking evidence.

## Personal practice sets

Schema 12 separated personal question sets from source profiles. The administrative process can call `await practice_sets.publish(conn, tenant, learner, spec)` using the profile's class and student UUIDs. Each learner has one current set. See `practice_sets.PracticeSet` and `tests/test_practice_sets.py`. Republishing an identical set preserves its start time. Changing questions or wording replaces the current set and restarts its statistics. Existing submissions remain intact. The API role has read-only access to sets.

Count matching submissions made on this platform after publication. Saving alone counts as an attempt. Score only marked questions using the latest valid result. Separate required and optional questions. A later unmarked save preserves the previous valid mark. Students open the set from their revision home. Teachers expand it in the class roster.

Self-checks run in the browser. Answers and explanations remain on the current page until closed and never count towards assessment. Grading requests use the original question and the current submission. Exclude personal set instructions and profile data.

## Isolated acceptance commands

Use an isolated local PostgreSQL database named `cs_validation*` and an unused, non-zero Redis logical database. Set `DATABASE_URL` and `REDIS_URL` to these test resources. The current `five_student_acceptance.py` starts two API processes and checks ordinary study with six synthetic learners while five simulated voice slots are in use. Each run generates its own synthetic class. Exclude question text, personal answers and secrets from summary reports.

```sh
python production_admin.py migrate
python production_admin.py seed-synthetic
python scripts/five_student_acceptance.py --output five-students.json
python -m unittest discover -s tests
```

For full regression, point `SCHOOL_TEST_DATABASE_URL`, `GRADING_TEST_DATABASE_URL` and `MEMORY_TEST_DATABASE_URL` at isolated test databases. Assign an unused `SCHOOL_TEST_REDIS_URL`. Integration checks without the required configuration are skipped.

Live voice and marking acceptance require an authorised project key supplied on the server. The voice script sends only synthetic audio from the repository. Text and marking evaluations use synthetic samples only. Report concurrent sign-in, submissions, voice connectivity and live model inference separately. State whether each report involved provider calls. See [voice retesting](VOICE.md).
