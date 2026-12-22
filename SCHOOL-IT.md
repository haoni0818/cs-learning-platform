# CS Learning Platform v0.65 · School IT handover

## Pilot access request

We request access for **seven named G11 Computer Science students and one teacher**. Students need individual access to their practice, learning records and class discussions at school and from home. Please confirm the identity fields, secure channel for the roster and approved off-site HTTPS arrangement. The roster will be supplied separately through that channel. Keep it outside Git and release packages.

School approval of each user is required before access. Map each approved identity to exactly one application account and the correct role. The supplied proxy template has no school SSO or identity approval integration. IT must verify rejection of unapproved identities, role separation and revocation on leaving the class. A platform invitation or teacher credential alone cannot establish school approval.

All seven students can sign in together and use more than one device. Ordinary study has no seat limit. The separate private voice service allows five simultaneous calls, one per learner. Teachers and administrators need an internal or VPN-only entrance. Keep login-free developer previews off the public network.

## Release contents and responsibilities

The [GitHub repository](https://github.com/haoni0818/cs-learning-platform) is public. Anyone, including people outside the school, can read the full source, PostgreSQL migrations and commit history. Students can propose changes in the same project using synthetic examples. Keep names, account details, real submissions, logs and classroom screenshots out of commits, issues and pull requests.

The answers and explanations for all **42 practice items** are public. These include 24 Chapter 1 items and 18 Chapter 2 items. Use them for revision. Choose different, access-controlled material for any assessment that requires confidential questions or answers.

The operations ZIP contains Docker Compose, grants, the student NGINX template and deployment and recovery scripts. IT builds or obtains the matching reviewed image and controls access to the live school installation. Keep identity mappings, submissions, backups, credentials, model keys, original papers, licensed question banks and mark schemes in separate school-controlled storage.

| Area | Requested IT review |
| --- | --- |
| Access | Dedicated student hostname and certificate, external firewall rules, private staff entrance and shutdown procedure. Allow only student login and listed student routes externally. Block staff, preview, voice and token routes. |
| Accounts | Approve only the seven students. The teacher privately issues a single-use invitation valid for 24 hours to each student. Resetting credentials revokes old sessions. Registration must never offer a roster to choose from. |
| Content | Require teacher review of comments, pitfalls, solutions and flashcards. Discussion requires a valid mark on that question and membership of the class. Check reporting, withdrawal and removal. Automated checks may miss names and indirect identifiers. |
| Data | Decide storage, backup, restore, log retention and deletion policies. Explain the risks of forwarding voluntarily exported progress cards. Confirm permission to distribute teaching materials before publishing them. |
| Models | For the initial pilot leave the server-side model key empty and check manual marking. Before external model use, separately review egress, consent, permitted fields, de-identification, budget and retention. Keep service keys out of browsers. |
| Updates | The teacher submits versioned, reviewed source to IT. IT reviews and deploys each update and may introduce Jenkins if releases become frequent. Keep development, staging and production separate. Student pull requests must never deploy automatically. |

## Start a fresh staging instance

Run from the extracted project root on Linux with Docker Engine, Compose v2 and Python 3. Review dependency and image sources against school policy first. The following commands assume **a new instance with no real data** and keep the API on loopback. Replace the example secrets path with a new, non-existent directory under protected school storage. Never generate replacement secrets or duplicate learner records on an existing deployment.

```sh
set -eu
export SCHOOL_SECRET_DIR=/srv/school-private/cs47-secrets
export SCHOOL_API_PORT=8000
unset OPENAI_API_KEY
python3 -B deploy/internet/preflight.py
python3 -B deploy/prepare_secrets.py "$SCHOOL_SECRET_DIR"
docker compose -f deploy/compose.yaml config --quiet
docker compose -f deploy/compose.yaml up -d --build --wait
docker compose -f deploy/compose.yaml ps -a
curl --fail "http://127.0.0.1:$SCHOOL_API_PORT/health/ready"
```

1. Check readiness, successful migration exit, schema **34** and internal-only PostgreSQL and Redis. An empty instance can verify services only. For full practice, follow the [bank release procedure](deploy/README.md#full-bank-release) to mount and import the approved release. Verify all 970 questions against the same snapshot, images and grading manifests.
2. For existing learning records, reconcile school-held pseudonymous IDs and permissions using [accounts and learning history](deploy/README.md#accounts-and-learning-history). For a new, empty pilot only, follow the [seven-account setup](deploy/PILOT.md). Create the teacher session privately and issue invitations individually. Keep the private teacher URL away from students.
3. Review the [student HTTPS configuration and loopback checks](deploy/internet/README.md). Replace the hostname and certificate. Expect **94 allowed method and path pairs and 266 denial checks**. Run the comparison with FastAPI before rendering the student gateway. Keep the application API bound to host loopback. Students sign in at `/?login=1` on the approved student site. The public template excludes voice and all teacher routes.
4. Use seven synthetic accounts together. Check that signing out on a phone leaves the desktop session active and that a teacher reset closes both. Verify students cannot see the teacher roster, mark schemes or another learner’s records. Use two questions to confirm that pending marks keep discussion locked, a valid zero unlocks only that question, and comments appear after approval. Check one flashcard, study day, request replay, teacher mark and withdrawal. Verify automatic updates via `/v1/attempt-events` with SSE buffering and caching disabled.
5. Before enabling off-site student access, check sign-in, certificate chain, permissions, persistent connections and content controls from an external test network. Restore a backup in an isolated environment. Keep the student entrance closed until these checks pass.

## Check the learning flow

Use the [v0.65 release checks](deploy/README.md#v065-release-checks) with synthetic accounts. Open a Chapter 1 flashcard in personal study. Check the concept, reveal the answer and open a worked example if offered. Verify the original bookmark and rating history still follow the same card. The public guest site's review dates are local to the browser and give no school credit.

Use the [v0.64 release checks](deploy/README.md#v064-release-checks) with synthetic accounts. Compare a flagged question with the student's own previously marked work. Verify that an active timed sitting and held questions hide comparisons. Review notes stay in the current page's memory only. Changing a flag must leave homework submissions, grades and drafts untouched.

Also run the [v0.63 release checks](deploy/README.md#v063-release-checks) with synthetic accounts. Edit unmarked homework and verify that a stale teacher screen cannot publish against the superseded answer. Confirm the original answer is preserved and the worker cannot read the edit table. Check that a private question flag follows the same student across devices and can be removed without affecting a classmate. Verify a saved targeted daily plan after restore. Include edits and private flags in retention and erasure procedures.

For a supported question with lost marks, verify a learner can retry the same short practice item, resume after refresh and finish after a pass or three tries. The original score must stay unchanged. Confirm another student cannot use the link and that a teacher revision invalidates an old practice submission. Keep answer digests and receipts private. Use the [v0.62 checks](deploy/README.md#v062-release-checks) with synthetic accounts.

Use a synthetic assignment to verify the learner sees new teacher feedback and can clear its unread indicator across devices. When the teacher changes the review, the new revision should appear unread. A stale acknowledgement must leave the new indicator intact. No one else may acknowledge it for that student. Existing reviews can appear unread at upgrade because there is no previous read history. Treat timestamps as private records. See the [v0.61 checks](deploy/README.md#v061-release-checks).

With synthetic accounts, save an assigned answer, reopen it on a second device and confirm indentation survives. Try a conflicting edit and check newer work is preserved. A different learner or teacher must never see private drafts. Check that only a submitted answer enters marking. Keep bodies and version tokens out of logs and include drafts in approved retention and recovery policies. See the [v0.60 checklist](deploy/README.md#v060-release-checks).

Use an isolated copy of the approved bank for synthetic checks. In Chapter 2, open an original paper from a lesson in each of the nine topics. Check the exact field and scan, submit a correction and verify the private teacher report and student progress after refresh. Confirm a second student cannot see the first student's records. A paper check targets one field, leaves grades and XP unchanged and requires no external AI. The first Chapter 2 paper receipt, rating or reply prevents an in-place downgrade.

On a synthetic marked question, verify a learner can change their 1–5 star rating and still counts once. Check that replies require a published post on that question in the same class, go through moderation and disappear from the class feed when the original is hidden. Verify the staff queue is private. Ratings and replies are student records. Confirm retention, deletion and backup handling before opening the site.

Use a synthetic class with the approved bank. In Chapter 1 past-paper practice expect **six groups of four questions**. Check image zoom, first-error hints, retries, resuming after refresh, the teacher’s first-attempt and correction views, and isolation between students. After a correction check that the next day’s review offers a new question. Practice counts towards study days and leaves grades and XP unchanged. No external model is required. Apply school data rules to questions, accounts, results and request digests.

Complete one Chapter 1 set. Check that the same account resumes checked progress across phone and desktop and the first error offers a hint. The weekly report should include practice even when it earns no XP. On mobile, check feedback, tasks and sign-out under More.

In Chapter 2, use two synthetic accounts. Check that only the first student's account shows that student's progress. After one miss the hint and option order should survive refresh. After two misses expect a different scenario. Verify that only the nine completed topic sets unlock the mixed challenge. Include Chapter 2 receipts and their answer digests in protected backup, retention and deletion procedures.

Finish a timed paper and check that answers are sealed without sending them for marking. Request teacher marking separately. Keep AI marking disabled without specific approval. In Community, three distinct students marking a peer’s published work Helpful should light three lamps. Check that the weekly total reveals no names.

On the private teacher site, review student counts for 24 skills, the six-question challenge and check-ins under G11 → Chapter 1. Project only anonymous summaries. Stop projection before opening individual records. Student requests to `GET /v1/teacher/chapter-class` must be denied, and the external proxy must exclude teacher paths.

Open the seven-day Daily three report with a synthetic teacher account on the private site. Use **Present question** before sharing the screen. Verify that only the skill and authored starter are visible, with its solution hidden until reveal. Stop sharing before closing the presentation. The report contains individual learner progress and must stay private.

Assign a quick check after one student corrects a Chapter 1 skill. Verify that only that student can open it, the worked solution appears after submission and the teacher sees the result. Confirm that marks, check-ins and XP stay unchanged. Protect assignments, results and answer digests under school retention and deletion rules.

## Upgrade and rollback

Keep configuration, secrets and bank mounts outside the package. Include the release version, checksums, migration notes and acceptance results with each submission to IT.

- **v0.48 → v0.49** requires schema 25 → 26 and a replay of grants. Update the server, client, images and student proxy rules together.
- **v0.49 → v0.50** keeps schema 26 and the same public API surface. Update all server modules, including `paper_variants.py`, and the web client together. Corrected past-paper parts now use existing review receipts. The older client cannot fully display these records. Preserve post-upgrade changes before rollback.
- **v0.50 → v0.51** requires schema 27 and updated grants. Back up before migration and deploy the API, worker, client and student gateway together. Protect timed answers and marking links in backups. See the [rollback steps](deploy/README.md#roll-back-from-v051).
- **v0.51 → v0.52** keeps schema 27, database grants and gateway rules. Update the web, API and worker together. Check the private progress view with a synthetic account. Flashcard ratings must never change exam marks.
- **v0.52 → v0.53** requires schema 28. Verify a restore of the schema 27 backup, run the migration and reapply grants for `school_quick_checks`. Update the API, marking worker, web client and regenerated student gateway together. See the [v0.53 rollback](deploy/README.md#roll-back-from-v053).
- **v0.53 → v0.54** retains schema 28, grants and gateway rules. Verify a pre-upgrade backup and update the API, worker and web client together. Check that the Daily three recap matches the student's mistake book and that optional practice leaves the next review date unchanged. After a short scheduled review is saved, v0.53 can show the wrong solution. Follow the [compatible rollback procedure](deploy/README.md#roll-back-from-v054).
- **v0.54 → v0.55** retains schema 28 and grants. Update the API, worker and web client together. Regenerate the [student gateway](deploy/internet/README.md) for `GET /v1/daily-path/history` before opening access. Check the 28-day window, earlier rounds and separation of two student accounts. Keep teachers on the private site. See the [history rollback procedure](deploy/README.md#roll-back-from-v055).
- **v0.55 → v0.56** keeps schema 28, grants and student gateway rules. Replace the API, worker and browser assets together. Verify that the student gateway and student accounts cannot access `GET /v1/teacher/daily-review`. See the [rollback procedure](deploy/README.md#roll-back-from-v056).
- **v0.56 → v0.57** retains schema 28, grants and student gateway rules. Check that `GET /v1/recall?warmup=true` requires student authentication and that the proxy preserves the query. Confirm that opening a warm-up leaves the review schedule unchanged. Run the [release checks](deploy/README.md#v057-release-checks) and keep the [rollback procedure](deploy/README.md#roll-back-from-v057) available.
- **v0.64 → v0.65** preserves schema 34, grants and gateway rules. Update the application, worker and web assets together. To [roll back](deploy/README.md#roll-back-from-v065), restore the matching v0.64 services and retain the database.
- **v0.63 → v0.64** retains schema 34. Update the API and web assets together with the regenerated student gateway. Review requires the student-only comparison route. To roll back to v0.63, restore its matching application and gateway.
- **v0.62 → v0.63** requires schema 34, matching grants and a regenerated [student gateway](deploy/internet/README.md). Verify an isolated restore of the encrypted backup. The [in-place rollback](deploy/README.md#roll-back-from-v063) refuses to discard edits, flags or targeted daily plans.
- **v0.61 → v0.62** requires schema 33, append-only API access to practice receipts and an updated [student gateway](deploy/internet/README.md) for `GET` and `POST` at `/v1/feedback-check`. Verify an isolated restore. The [in-place rollback](deploy/README.md#roll-back-from-v062) refuses to discard any practice receipt.
- **v0.60 → v0.61** requires schema 32, column grants and the [student gateway](deploy/internet/README.md) for `PUT /v1/feedback-read`. Verify an isolated restore before opening the site. The [in-place rollback](deploy/README.md#roll-back-from-v061) refuses to discard an acknowledgement.
- **v0.59 → v0.60** requires schema 31, grants and the updated [student gateway](deploy/internet/README.md). Use the final v0.59 release with ratings and replies as the upgrade source. Verify an isolated restore before accepting work. The [in-place rollback](deploy/README.md#roll-back-from-v060) refuses to discard any draft record, even after the student clears the answer.
- **v0.58 → v0.59** requires schema 30. Verify an isolated restore, reapply grants and regenerate the [student gateway](deploy/internet/README.md) for Chapter 2 paper selectors and `POST /v1/community/rating`. Use the reviewed image and package checksums. Earlier paper-only test builds shared the schema number and must stay isolated. Run the [release checks](deploy/README.md#v059-release-checks) before opening access. Review [rollback limits](deploy/README.md#roll-back-from-v059) before accepting answers.
- **v0.57 → v0.58** requires schema 29 and updated grants. Verify an isolated restore before upgrading. Regenerate the [student gateway](deploy/internet/README.md) for authenticated Chapter 2 reads and submissions. Deliver the API, worker, question bank and web files together. Run the [release checks](deploy/README.md#v058-release-checks) before access. Keep the [rollback procedure](deploy/README.md#roll-back-from-v058) available.

Validate staging first, pause writes, back up, upgrade, verify and reopen. To roll back, restore the pre-upgrade snapshot in a separate database with the previous application version. Reconcile new records and permission changes before switching over. See the [deployment and recovery manual](deploy/README.md).

## Evidence still required

Current evidence covers local isolated PostgreSQL and Redis, synthetic browser accounts and NGINX loopback checks. The school Docker host, HTTPS domain, off-site devices, school network and migration of real data still require school verification. The handover creates no real credentials and does not publish a public service. The [offline walkthrough](docs/ui-preview-v050.html) is for interface review only.
