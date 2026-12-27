# G12 Paper 3 quick rounds

The optional classroom feature uses a separate selection of short prompts and practice questions derived from Zhao Jiachen’s original flashcards. The existing PR1 cards, review decisions and due dates keep their own IDs and document.

## Teacher workflow

Open the private preview in a browser to review offline. In 教师选题, filter by unit and kind. Include chooses one item. Include visible selects the current filter. The preview starts with zero chosen items on a new browser. 复制选题码 copies a revision-specific list of selected positions. It carries no answers, notes, earlier review decisions or login credentials.

On the teacher page, open Paper 3 quick rounds, import the complete JSON and optionally apply an offline selection code. Without a code, the current publication stays selected. A code replaces the proposed selection in the editor. Check Add, Withdraw and Keep before confirming. Only the final teacher confirmation writes to the class. Loading or filtering the file never publishes it. The server timestamp prevents an older editor from overwriting a newer selection.

The G12 Flashcards and Practice tabs offer rounds from the published selection. A focused round uses up to four cards from the selected unit followed by one problem. Smaller selections can have fewer steps. Practice only opens one exercise. Wrong answers, viewed solutions and Again ratings also appear in Mistakes. Withdrawal removes a question from these views on refresh or reopen. Its review record remains available for a later republication.

**Next round** uses new and due items. A fixed auto-checked problem leaves the automatic queue once solved independently. **With cards** and **Practice only** still offer direct access. An incorrect attempt or solution reveal brings it back for review. Choosing a problem again leaves the original class report intact.

## Records and limits

Only the allowlisted fields of paperRound entries can sync with the existing personal study record. Each record includes schedule dates, review stage, first and latest outcomes, and optional flags for assistance and independent completion of a fixed exercise. Early successful practice preserves the next review date. Denied saves roll back the new rating. Answers, typed code and stack contents are transient.

The first-try figure covers attempted auto-checked items only. It excludes self-ratings and open responses. This is a study aid. The client is under student control and these records cannot establish authorship or independent exam performance. There is no new teacher permission to read personal progress.

## Teacher learning analytics

Open the teacher page and expand **Learning analytics** or follow the `#p3-insights` fragment. The panel reads on opening or explicit refresh. Signing out clears the report. A failed read displays an error and a retry button with no totals.

- **Week 1** counts distinct current student accounts with an original paper receipt in G11 or a Week 1 version in G12. Submission revisions count once. The requests select role, course, account ID and version metadata. The panel does not query Auth history, private drafts, answer text or personal progress.
- **Recall gaps** groups the first checked response by application problem. **Corrections** counts misses corrected in the same round before viewing the worked solution. Students can receive error feedback. **Self-ratings** compares the group that marked every linked card shown in that round Got it with the group that marked at least one Again. A task with no linked card in the round contributes nothing. First viewing help is counted separately. Open responses, blanks, standalone practice, old records and later rounds never create a new pair.
- **Question bank** describes all pinned items, independent of which ones the teacher has published. It uses the item manifest and the checked task list.
- The filters use Shanghai receipt dates, including today. PNGs use the visible chart page. CSVs include the whole filtered table. Both omit identifiers and responses. The panel reports counts for small groups. Be careful when sharing small-class summaries because a reader who knows the class may still recognise a participant.

A signed-in G12 student sees a notice before starting. **With cards** and other paired rounds automatically report the first saved check after the related cards. No separate button or confirmation is needed. A correct check, including a successful retry, or opening the solution settles the result immediately. Closing a problem after a saved miss also counts the miss. An unanswered problem without a check or help produces no report.

Each report stores a task ID, a combined rating, the outcome and the server time in `p3RoundChecks/{uid}_{task}`. The document key ties it to the account. Only teachers can read it. Only its G12 student can create it and client edits or deletes are denied. A pending report retries in the same signed-in tab, including after reconnect or reload. Sign-out clears pending reports. Closing the tab while offline can lose a pending report. No server timer or migration is required. Previous reports stay intact. Earlier unreported attempts stay private.

There are 28 explicit mappings. The teacher panel counts at most one observation per account and problem. Participation and successful sync affect coverage. Results are client-reported and students can contribute several problems. Use the results to choose a fresh classroom question. They do not measure long-term retention, grade individuals or establish whether AI was used.

For a release, review the additive Firestore rules separately from the class build. Deploy the matching rules before serving the new client. Publishing any questions remains a separate teacher decision. Keep real class snapshots and synthetic demonstration reports outside the public build.

## Local verification

Keep the private pack and HTML outside the repository. Run these commands from the project root with the private pack path in P3_ROUND_PACK. The preview builder requires an unused output path.

~~~~sh
python scripts/p3_round_pack.py "$P3_ROUND_PACK"
python scripts/build_p3_round_preview.py --pack "$P3_ROUND_PACK" --out ../G12-Paper3-Round.html
python -m unittest tests.test_class_pages tests.test_cloud_teacher tests.test_paper_card_source
node --test tests/test_guest_p3_round.js tests/test_guest_p3_insights.js tests/test_guest_p3_reports.js
firebase emulators:exec --only auth,firestore --config deploy/firebase/weekly.emulator.json --project demo-weekly-9618 "python scripts/check_p3_round_browser.py"
~~~~

The public build embeds ordered SHA-256 item fingerprints. The browser verifies each full item before a write and again on read. Diagram inputs are part of each pinned private item. The new document is g12Weeks/library/collections/round1. Deploying the class page alone does not publish questions. The documented checks use synthetic users on the local emulators and require no live class credentials.
