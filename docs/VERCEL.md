# Public trial v0.99 and guest builds

[Student sign in](https://learn9618.web.app/) · [Teacher sign in](https://learn9618.web.app/teacher.html) · [Week 1 homework](https://learn9618.web.app/#homework) · [Flashcards](https://learn9618.web.app/#flashcards) · [Mistakes](https://learn9618.web.app/#mistakes)

## Classroom entry and sign-in

Share **learn9618.web.app** with students. The dedicated site and GitHub Pages use the same Firebase accounts, submissions and feedback. Guest work and unsynced drafts belong to the original browser and origin. Save an account copy there before switching. The sites do not transfer local files, login secrets or unsent work between origins.

The default session lasts up to 12 hours in the current tab. Students and teachers on the dedicated site can opt in to **Keep me signed in for 30 days** on a personal device. This fixed browser deadline starts at sign-in. Authentication tokens still need renewal and online membership checks. A revoked account, a password change, clearing site data or unavailable browser storage can require an earlier sign-in. Sign out on shared devices. Role-specific storage keeps teacher access independent of the student view. Treat every script on a dedicated origin as trusted code.

For G11 original papers, **Item** identifies the homework position and **Q** the printed paper number. Use one line per deduction, for example `Q2(b) 1/2 — The unit is missing. Give the value in bytes.` The teacher view previews how the student will see it. Expand **Mark scheme** for the answer and marking criteria by part. Expand **Original mark scheme** for the source pages. The browser requests a specific paper item and version from Firestore. The frozen audience, membership, role and the student's own returned version are checked by rules. A draft does not grant access. Keep all marking material outside both static bundles. Returning a result is an explicit teacher action.

## Focus timer and Paper 3 practice

Choose **Focus** in the student header for a 15, 25 or 45 minute session and an optional five-minute break. Closing the timer panel leaves it running. The timer uses local browser audio and does not send study times to the teacher. Keep the same tab and profile open to retain the session history.

In **Past papers**, open **Paper 3 topic frequency**. Select a topic to filter the list or type a section number such as `19.2` in the search field. The chart counts a topic once per exam series, even when several variants cover it. It uses the signed-in catalogue and excludes locked homework. Selecting a year or topic filters the results while the chart continues to show the full history.

The timer and topic filters build on [student contribution #24](https://github.com/haoni0818/cs-learning-platform/pull/24). Paper 3 flashcards still come from the teacher's reviewed selection under **G12 → Flashcards → Class flashcards**. A site update preserves the published card IDs and review history.

## Past papers

Signed-in G11 and G12 students can open [Practice → Past papers](https://learn9618.web.app/#past-papers) across both years. [Teachers](https://learn9618.web.app/teacher.html#past-papers) can open the mark schemes directly. The collection covers 130 papers from June 2021 through June 2026, with 270 Paper 1, 251 Paper 2, 353 Paper 3 and 96 Paper 4 questions. Filter by chapter, paper or year, or search by reference. Chapter labels are mostly automatic. Download the supplied Paper 4 files from the question where available.

For ordinary practice, enter an answer before opening the mark scheme. On the dedicated class site, the answer and its positions on the page stay in the current signed-in tab. Use **All progress → My answers in this tab** to continue after leaving Past papers or refreshing. **Clear answer** removes the draft and leaves the saved mark untouched. Signing out removes the tab’s drafts. On a shared Pages origin or when browser storage fails, the current page keeps a temporary copy that may be lost on refresh. Drafts do not sync across devices.

Restoring a draft never submits it or opens a scheme. The server records the first attempt time when the learner checks their work. Self-assessment saves the latest mark and maximum against the question ID in account progress. A score below full marks adds a question to **Mistakes** until the student scores full marks. The eight protected homework questions keep their existing release controls. Students access those schemes through their own returned homework.

The catalogue, original question images, mark schemes and data files live in restricted Firestore documents under `paperBanks/9618-v1`. Keep all source material and the import file out of Git and both site builds. Run `scripts/provision_past_papers.mjs` on the private workstation to validate the prepared bank before provisioning. Check access rules with `scripts/check_guest_bank_rules.mjs` in the emulator.

## GitHub Pages trial

GitHub Pages serves static files. The trial uses Firebase Authentication and Cloud Firestore Standard edition in Singapore. Seven G11 students and two G12 students have random account codes and a teacher signs in separately. The school service stays on v0.65, schema 34, with its own infrastructure and access controls.

- Signed-in practice syncs automatically. For G11 paper drafts, students choose when to save an account copy. Copying a local profile on first sign-in requires confirmation, preserves the original and excludes old quiz ratings. Drafts stay private to the student. Submitted versions appear in the teacher view. **Submitted to your teacher** confirms server receipt.
- Guests keep local profiles in the same browser and give their teacher the latest homework JSON privately. Anyone using that browser can switch local profiles. **Clear practice** preserves homework. Clearing site data can erase it.
- Online guests and signed-in students may send a 1–5 star rating after a Daily three or Practice quiz. Ratings below five allow an optional comment. Feedback records omit student codes, scores and answers. The teacher can review ratings separately. The teacher page checks for changes every 90 seconds while visible and idle.

[Today](https://haoni0818.github.io/cs-learning-platform/?v=99#today) offers a two-step first lesson for empty profiles. Any real card rating counts towards the flashcard goal. A complete Daily three counts towards the question goal regardless of the score. Either goal keeps a study streak active. Weekly homework is always accessible. **Skip guide** and direct links to practice, cards, mistakes and homework bypass the introduction.

On returning to a signed-in tab, an idle dashboard can pick up newer work from another device. A newer revision during an open lesson or dialogue requires a deliberate reload to avoid overwriting progress. If a save fails after sign-in expires, choose **Retry** and sign in again with the same code in the same tab. Unsent work is held only in that tab. Closing it or discarding pending changes can lose unsynced work.

The eight [earlier short exercises](WEEK-01.md) and practice keys are public. Keep original questions, student identities, code mappings and private keys out of Git. Only the approved eight question images are held in the restricted class collection. Never publish exports, passwords, full papers or administrator credentials.

### Original paper feedback

Deploy the matching Firestore rules first. Under the restricted Week 1 pack, only the approved teacher can read or write private marking drafts. One atomic commit checks the versions of both the draft and the previous publication when saving or returning marks. All eight marks must be present and within the original paper maxima for a return. The student's own feedback is readable by exact submission version only. The public build contains no answers to the full papers, private feedback, or student records.

When saving marks copied from an earlier return, the commit checks its version and update time too. A correction on another device requires a fresh comparison. Once saved, the new draft belongs to the teacher and remains independent of the older return. These checks use existing document permissions.

The workstation keeps verified suggestions in memory on the current marking sheet. It drops request tickets from the saved result. Changing questions during a request stops the rest of the batch and lets the teacher reopen the completed suggestion. Signing out clears access to the sheet.

For G11, Today and Mistakes request only the receipt version and time, latest marking summary and pending draft version. The receipt shows Shanghai time. A device timestamp in a download only records when the student pressed Submit. The open submission receipt checks once per minute for the next ten minutes while visible. Reopen Homework later to see the latest returns. Teacher comments stay out of student downloads, synced practice profiles and local drafts.

### Student revisions

The latest returned paper can suggest one question at a time. The browser compares its private draft to the exact submitted answers for that version. Blank replacements and edits to outer whitespace alone do not advance the revision count. The review page still shows every text change before submission. If another device sent a newer version, the student must reconcile the old draft before using the guided route.

On reload, Today checks the existing G11 draft in this browser for the current student and assignment. It can show the last question, number answered and base version before opening the paper. A stale draft requires comparison. Only an exact match with the latest confirmed answers can clear a draft after a lost receipt. While revising, Today and Mistakes can suggest the next missed question from the current tab. Reopening a paper reads the current receipt and recalculates this plan. The device stores the last reviewed account revision separately from the local answers. When that revision changes, compare answers before replacing either copy. A practice answer never replaces the student's text or counts as an independent Daily three check.

### Marking by question

**By question** uses the latest unreturned receipt for each student. Display letters are temporary and may change when the teacher reopens this view. They stay attached to the same account during a manual refresh. The group view masks common code and email formats but cannot reliably conceal names in text. Treat the full dashboard as private.

A batch save confirms the number of dirty papers, then saves each complete private draft independently with its current stamps. A conflict leaves the remaining drafts available for review. No extra cloud collections or permissions are needed. Select **By student** to inspect conflicts, previous versions or corrections and to return marks one paper at a time.

### Teacher workstation

The public dashboard has no OpenAI endpoint. The [local launcher](../CS%20Teacher%20AI.cmd) renders the same teacher page on an ephemeral loopback port and uses the same Firebase class. Keep the local Python environment, public Web configuration, protected OpenAI key, protected name filter and approved marking catalogue on the teacher computer. The launcher uses the existing environment under the workspace's work directory. Run the following in that environment to validate the materials and local configuration without network calls.

~~~sh
python -B scripts/teacher_assist.py --check
~~~

The local preview accepts either up to eight distinct question IDs for a paper or up to seven answers to one question with unique integer slots. Slots only identify rows in that preview and its response. Each accepted answer has an independent ticket. The model sees one screened answer per call. Changing a view stops further requests. An already sent request may still finish. Suggestions stay associated with the original sheet and question in memory while signed in.

The helper checks the signed-in teacher role with Firebase. It binds each preview to one teacher and one question. Screened text expires from the in-memory preview after ten minutes. Rechecking replaces earlier approvals. The grade route accepts a single-use ticket with explicit confirmation. It does not accept a replacement answer, a provider URL or a model name. The launch limit is 56 paid requests, with no automatic retries. The helper has no Firestore write route. Only a teacher action in the dashboard can save a draft or publish marks.

Student names used for local screening, profile codes, historical records, previous marks and drafts are excluded from the model request. Manually review the preview for unlabelled names or answers removed in error. Responses requests use a strict schema and set store to false. [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data/) describe provider retention, including abuse monitoring. Follow the school's permissions for third-party processing and exam material.

### Build the account site

For the account-enabled site, pass only the public Firebase Web configuration to the class builder.

```sh
python -B scripts/build_class_pages.py --compact --out ../class-site --web-config ../firebase-web.json
```

For deployment, `--compact` uses the local esbuild version pinned in `scripts/python-editor/package-lock.json`. A build machine that already builds the editor has this tool. Otherwise run `npm ci --prefix scripts/python-editor` once on the build machine. The class builder never fetches tools. Omit the flag for a readable build or the local desk preview. Both modes generate matching versions and integrity metadata for the question banks and review script. Keep all files from the same build together.

Verify the generated directory includes `cloud.js`, `teacher.html` and `board.html`. Publish only that directory on the dedicated `gh-pages` branch. Updating `main` alone leaves the hosted site unchanged. Keep the manual offline reader and imports outside the public directory. The separate `scripts/build_pages.py` builder produces a guest-only site.

Publish reviewed source and the matching class build together. When the Pages deployment finishes, compare the live root address, teacher page, scripts, question bank and visual assets against the exact generated directory.

~~~sh
python -B scripts/verify_class_pages.py --build ../class-site
~~~

The verifier only reads the fixed public Pages site. It returns a nonzero status for a stale or unavailable asset. Use a synthetic guest to check the live student interactions. Regular releases only deliver the online site.

## Private paper homework

The original catalogue stays read-only. Its PNG fingerprints still bind the approved questions to their marking schemes. A delivery copy can contain a compact PNG in `images` and an optional Firestore byte field named `webp` containing one lossless VP8L frame. Before a replacement, compare each decoded image with the approved source at its original dimensions, including all RGBA bytes. Preserve a restricted backup and require the exact document update times and manifest version in a single conditional commit. Change only these two image fields. The original provisioning command is for initial setup and must not overwrite a live assignment.

The browser asks for one encoding at a time. For a missing or undecodable WebP, it requests the PNG for that question. Old clients can continue to use PNG. A reopened pack rechecks access and document versions online before reusing any in-memory images. This reduces payload size without reducing the number of billed document reads. Local paper file imports still accept only PNG.

The G11 signed-in Homework route uses the protected `paperPacks/ch1-week-01-original` manifest and eight image documents in the existing Singapore Firestore project. Access requires both the correct role and a Week 1 permission. The seven G11 learners, the teacher and the authorised G11 test account have separate access. A separate access map is readable only by the trusted service. Students can read only their own numbered receipts. The teacher can list receipts and open question images on demand. Each confirmed submission is immutable and has a server receipt timestamp. Typing saves locally. Students can [save a private account copy](WEEK-01.md#switch-devices) on request. The ten-version limit and 4,000 character limit per question apply to the full exercise only.

One optional studentDrafts document per student under the pack contains the pending version, current question ID, eight answer fields and server time. Only the owning G11 student in the original audience can read, write or remove it. Today requests the version field only. Creating a draft requires an absent document. Updating or deleting it requires the revision the student last reviewed in the client. A hand-in creates the next numbered receipt and removes the matching copy in one commit. The rules reject a hand-in that leaves a draft. A failed draft read still allows local editing. Reopen the paper before saving to the account or submitting.

Review `deploy/firebase/firestore.rules` before provisioning. `scripts/provision_paper_homework.py --catalog PATH` verifies the eight question IDs against the local catalogue without contacting Firebase. The authorised deployment already exists. Rebuilds and ordinary Pages releases need no access to the bank or the account roster. Keep the original material out of every public directory.

On the Week 1 paper, select a question number, then select a part above the image to see it. Q7 and Q8 span two pages. On a phone, use **Enlarge** to read the image, then **Back to answer**. For Q7(a), count both columns from the top and tick every matching pair. For Q7(d), choose one box. The position labels appear on screen only.

The 34 parts still save as eight text answers. **Plain text** keeps the original layout of older answers. **By part** is available when the fields can reproduce the exact text. A label alone leaves the question marked as blank. **Save to account** saves a private copy for use on another device. Use **All questions** and **Preview my answers** to review the complete text before submitting.

**My notes** keeps personal notes in this browser for the current profile. Notes stay out of submissions. G11 learners can turn on account auto-save while the paper is open. Saving a private draft leaves the next submission number unchanged. Jenny Jia · Class of 2028 contributed the notebook, interactive answer tools, teacher preview and English report interface in [PR #2](https://github.com/haoni0818/cs-learning-platform/pull/2).

Use **Refresh class** and open **Deadline check** for each Week 1 assignment. The last on-time receipt is shown separately from a later revision. Both G11 and G12 are due Wednesday 30 December 2026 at 23:59 Shanghai time. Receipts through the end of that minute count as on time. Only submitted versions count. This check uses the receipts already loaded by the teacher page. It never collects drafts or schedules a job.

## G12

[Library systems](https://haoni0818.github.io/cs-learning-platform/?v=99#g12-homework) is due Wednesday 30 December 2026 at 23:59 Shanghai time. Late versions are accepted and labelled. The six original tasks take about 40 minutes and carry 30 marks. The Python questions reuse two practice exercises. The other four cover clauses, facts, rules, goals, indexed addressing, tracing and writing a short program.

1. Sign in using the G12 code, change your initial password and choose **Start homework**. Keep names and contact details out of your work.
2. Complete both Python classes. **Check code** runs five checks locally per class. The teacher awards the marks. Use the question numbers to switch questions. Answer Q3 and Q4 by part. In Q5, add one row for each load and write the final value and explanation separately. **Plain text** lets you edit the combined answer. Earlier answers keep their text layout if they cannot be split exactly. Wait for **Draft saved to your account** before switching devices.
3. After question six, select **Review answers**. Open any answer you want to check again. The optional checks run on your device during this editing session. Choose **Review & submit**, read your answers, then **Confirm submission**. Wait for the version number and server receipt time. **Edit and resubmit** creates a new version. Up to ten versions are kept.
4. Teachers open [the dashboard](https://haoni0818.github.io/cs-learning-platform/teacher.html?v=99), expand **G12** and choose **Preview questions** or a submitted version. Each grade counts students with a submission and those whose latest version still needs marking. The dashboard checks for submissions every 90 seconds while the roster is open and idle. It pauses during review, selection and editing. The separate **Adapted practice** section covers the earlier short exercises. Select **Refresh class** for an immediate check. Use **Save draft** to keep partial marks, a zero, or just a comment in your teaching account. Only the latest submission is editable. Select a mark from 0 to 5 for each of the six answers before choosing **Return feedback**. Once returned, changes need **Update feedback**. Private drafts are available only before the first return for each version.

#### Recovering work

If a connection drops, keep the tab open. Try **Retry**. If you reload, open the assignment with the same account in that tab. Choose **Restore answer** or **Restore draft** to resume. If another device saved changes, compare the two copies. Select only the questions to restore and confirm **Save selected edits**. This updates the private draft. Submission still requires a separate action. A confirmed sign-out discards pending edits. Closing the tab or clearing browser storage can lose them.

If another teacher session saves a newer draft or a student resubmits, refresh the class and compare your unsaved edits with the saved version. Earlier marking drafts are read-only and remain private. A return and removal of the matching teacher draft use one commit with version checks. The Firebase Rules evaluator fixtures in [g12_mark_cases.js](../tests/g12_mark_cases.js) cover the two separate draft collections, role restrictions, incomplete returns and newer submissions. Running the file with Node emits the synthetic test suite without contacting Firebase.

### Short answer practice

Open [Short answer practice](https://haoni0818.github.io/cs-learning-platform/?v=99#g12-examples) or expand the section under **Programming** in G12 Practice. Pick one of six skills. Each has four examples with new situations and values. Type a short answer and choose **Check**. The checks recognise the formats requested in the prompts and common alternatives. They do not execute your input.

When a G12 homework check finds a problem, **Try a similar question** opens an example alongside the task. A specific diagnostic can guide the first selection. For example, a mismatch between topic variables leads to a question about connecting two journeys. A teacher mark alone identifies only the question. Close the example to continue editing the original answer. Choosing **Review Q1** from an example opened in the mistake book takes you to that homework question.

A missed example or a revealed solution joins **Quick practice** in [Mistakes](https://haoni0818.github.io/cs-learning-platform/?v=99#mistakes). Retry up to three at a time. A correct response clears only that practice entry. Homework remains unchanged until you edit and submit it. These optional examples do not earn a daily check-in or change a scheduled review.

Practice keeps the latest outcome and study day for each example. The answer itself stays in the open form. Guest profiles stay in the browser. Signed-in progress uses the same private account as other practice. On first sign-in the local copy is imported only if you choose it.

### Paper 3 class flashcards

1. Sign in on [Paper 3 flashcards](https://haoni0818.github.io/cs-learning-platform/teacher.html?v=99#paper-card-teacher). Choose **Open card pack** and select the private copy of `Paper-3-PR-1.json`. Use **Restore review** for a previously exported review from this revision.
2. Search by ID, title or text. Filter by chapter, topic, length or decision. Changing chapters clears the topic filter. Choose **Accept**, **Needs edits** or **Skip**. The batch button accepts only pending cards in the current selection. **Export review** saves your decisions and notes on this device. Export before closing the tab or signing out.
3. Choose **Publish to G12**. Check the number of additions, withdrawals and unchanged cards before confirming. Students see only approved original cards. Notes stay in the review file. To take a live card down, choose **Withdraw card** and confirm the publication. Withdrawing all cards hides the class deck. A stale tab must reload the published list and check the changes again.
4. Signed-in G12 students can open [Class flashcards](https://haoni0818.github.io/cs-learning-platform/?v=99#g12-flashcards), select a chapter and practise up to four cards. When the chapter has more than one published topic, choose a topic to focus the round. Each card has its own review dates. Choose **Again** to add a card to [Mistakes](https://haoni0818.github.io/cs-learning-platform/?v=99#mistakes). **Recall** opens the same card. **Got it** clears that entry and keeps the next review date. Withdrawing a card hides it from Mistakes and leaves its previous dates intact for a future release. The deck is optional and separate from the daily streak, assigned work and marks.

Zhao Jiachen contributed 380 drafts covering 67 topics in Chapters 13–17 in [PR #1](https://github.com/haoni0818/cs-learning-platform/pull/1). The merged source is in `cards_paper3.py`. The teacher pack keeps revision `abf8e9c` for compatibility with saved reviews. Neither the merge nor a Pages deployment publishes cards to the class. The AS deck stays at 388 cards across 97 topics.

From a checkout or source archive, choose a new destination outside the repository. The packer reads the original literals without running the contributed Python. The packer and Pages build verify all 380 fingerprints. The class and teacher bundles contain fingerprints and editorial corrections. For selected worked examples, the display moves the givens to the front and keeps the calculation on the back after a verified card loads. The original pack, teacher decisions and class publication stay separate.

~~~sh
python -B scripts/paper_card_pack.py --out ../Paper-3-PR-1.json
~~~

### Checking Python

Select **Check code** in homework questions 1 and 2 or any [Paper 4 task](https://haoni0818.github.io/cs-learning-platform/?v=99#paper-4). The first issue opens automatically. For supported comparisons, look at the example call, the expected value and your actual result. Expand **Test setup** for longer examples. Printing a value can leave a caller with `None`. Check the return value as well as the printed text.

When a line number appears, use it to select the relevant method or error line. A method link is a starting point for investigation. Select **Other checks** for more details. Rechecking compares completed checks with the preceding complete run in this editor. Fixes and new issues are shown separately. Leaving the question clears this comparison. Passing all five checks does not guarantee full marks.

Use Tab or Shift+Tab to indent or unindent selected lines. Press Escape then Tab to leave the editor. Ctrl+Enter or Command+Enter checks your code. The checks run in the browser. A comparison uses the result already obtained during the check. No extra execution of that method is needed for feedback. Diagnostic values, error messages and output are excluded from draft sync.

Paper 4 practice and an identical registered homework task share a working copy in the same browser profile. This includes the Book and ReadingLog questions in Library systems. Opening a matching, untouched answer resumes the code and saves a private homework draft. Conflicting answers are kept separate for comparison. A previous submission is immutable. Checking code never submits homework or awards marks.

The account progress snapshot stores attempted task IDs and best check counts. The last ten check counts and unassigned practice code stay on this device. Signed-in students can reopen the saved Library systems answers from Paper 4 on another device. To pick up older device-only work, first open the same site and student account in the original browser.

### Checking logic and assembly

Use **Check answer** in an editable G12 homework answer. Ctrl+Enter and Command+Enter also run the check. If a line number appears, select it to return to the relevant line in the editor. Feedback clears when you edit. You can submit with or without these checks.

| Question | Enter | What the check covers |
|---|---|---|
| 3 | Label the parts (a), (b) and (c). Put each new fact on its own line in (c). | Predicate names, argument counts, constants and their positions in the two facts. Your teacher checks (a) and (b). |
| 4 | Write the general rule under (a) using IF and AND, then a separate goal under (b). | Variable links between the head and conditions, the required conditions and the goal arguments. You may rename variables or reorder the conditions. The teacher checks the matches and explanation in (c). |
| 5 | Write one line per load with IX, the address and ACC separated by spaces, commas or vertical bars. Start (b) with the final total and explain your reasoning. | The first discrepancy in the load rows or stored total. The check uses the printed starting memory and instructions. The teacher reviews your explanation. |
| 6 | Write one instruction per line. Define labels with a colon. | The program runs until the first issue or a pass on every combination of stock 0–99 and previous result 0 or 1. Open **Instruction trace** to see ACC and memory after each step. After a pass, choose a different starting case to compare paths. |

The simulator uses the instruction list printed in the question, denary integers and a limit of 4,096 instructions per case. The trace keeps at most the last 40 steps. A format or simulation limit leaves the answer available for teacher review. Checks run on this device. Only the usual answers sync to the homework draft. The feedback and execution trace are temporary.

### G12 daily review

Open [G12 review](https://haoni0818.github.io/cs-learning-platform/?v=99#g12) to find Python OOP, declarative programming and assembly language in Practice and Flashcards. Daily three normally includes two questions from chapters 13–18 and one programming question. Due reviews have priority. Practice, flashcards and homework keep separate marks.

During the seven Shanghai calendar days after feedback, one programming example can revisit a topic from a question below full marks. A question can assess several skills. The label identifies a related topic and makes no claim about the step that lost a mark. A new submission suspends these recommendations until marked. A started lesson keeps its questions on resume. With a slow or unavailable connection, a new lesson can use the ordinary rotation.

The planner reuses the signed-in student's masked version and marks lookup and its update time. Answers and teacher notes stay out of the daily planner. The homework label is reconstructed on resume. Only practice IDs and ordinary lesson progress are saved. Mistakes can show the latest Daily three result on a related skill. Two correct answers on different examples on separate days without hints complete the follow-up for that skill. A practice result never changes the teacher's mark.

### Revising returned work

Open **Review feedback** from Today or choose a specific question under **Mistakes**. Each question shows the version and its mark. Expand **View V1 answer** to compare with the earlier code or text. Use **Next** to go straight to another question below full marks. You can leave after the draft has synced and resume later. **Edited** describes a draft change. The teacher decides the new mark.

When another submission is awaiting marks, the previous feedback in Mistakes is read-only. An open submission summary checks for a return once a minute for up to 15 minutes while visible. Coming back to the tab starts another check. A check never replaces an active editor or an open history comparison. Newly resolved questions are listed on the marked receipt and leave the review list.

### Reviewing changes as a teacher

Use **Add note** for up to 300 characters on a question. On a resubmission, expand a comparison to view the previous answer, mark and note. **Reuse unchanged marks** is available only for identical answers in the immediately preceding graded version. It fills empty marks and carries over the matching notes. Current edits, existing notes, changed code and the overall comment are left alone. Check the listed items before returning marks.

The class service assigns the course on the protected member record. Changing a chapter never changes membership. G12 draft writes use update-time preconditions. A submission atomically transfers a matching draft to an immutable version in `g12Weeks/library`. Teachers can read submitted versions and return marks. They cannot read private G12 drafts. The original G11 roster, paper access map and shared Studio posts stay separate. The G12 reference solutions are private.


Use [Paper 3](https://haoni0818.github.io/cs-learning-platform/?v=99#paper-3) for chapters 13–18 and [Paper 4](https://haoni0818.github.io/cs-learning-platform/?v=99#paper-4) for OOP. These are authored exercises following the [9618 syllabus](https://www.cambridgeinternational.org/Images/721397-2027-2029-syllabus.pdf). Guests keep local profiles. The browser runs only the selected Python exercise in a fresh worker in a sandboxed frame. The 5.5 MB Pyodide 0.29.5 runtime loads from this site only on first use. No Python installation, model calls or cloud code execution are needed. Practice checks are public and unsuitable for exam grades. The learning environment supports built-ins and classes. Imports, interactive input and files are unavailable.

The runtime bundle can be reproduced with `python -B scripts/pack_python.py PATH_TO_PYODIDE_0.29.5_TGZ` using the pinned npm archive. Include the accompanying notices. The whole homework and coding flow requires the hosted site.

## Chapter selection

Today defaults to Chapter 1 for guests and G11 accounts and to Paper 3 for new G12 accounts. Browsing a chapter alone leaves the first profile import available. The selector saves a preference per profile. Links to [Chapter 1](https://haoni0818.github.io/cs-learning-platform/?v=99#chapter-1) or [Chapter 2](https://haoni0818.github.io/cs-learning-platform/?v=99#chapter-2) open the chosen chapter without an immediate write. Daily goals and streaks are shared across chapters. A paused Daily three keeps its original chapter. G11 Week 1 homework, Question Studio, CS Lab, Beat the AI and Be the Examiner remain Chapter 1 activities.

The public build bundles nine network topics from `scripts/guest_networks.py` in `recall.js`. Each topic has three skills with four original multiple-choice questions per skill and four flashcards. The selection follows [Cambridge 9618 section 2.1](https://www.cambridgeinternational.org/Images/721397-2027-2029-syllabus.pdf#page=16). Keep the order of questions and cards stable for saved work. For topic indices 6 through 14, reserve four skill slots per topic and use only the first three. Card IDs start at ten times the topic index. Chapter 1 IDs are unchanged.

A `#challenge/2/skill/variant/style` link refers to one public question and a hint style. It carries no student identifiers, answers or scores. Older `#challenge/1/` links still open Chapter 1 challenges.

### Optional review

[Today](https://haoni0818.github.io/cs-learning-platform/?v=99#today) and [Your week](https://haoni0818.github.io/cs-learning-platform/?v=99#week) share one suggestion after Daily three and one flashcard. The two goals and streak stay complete if the learner stops there. A remaining daily correction uses the existing Daily three row. A paused question review or scheduled check takes precedence over other practice. The ordinary review rules still apply when a learner chooses to practise.

The active course determines which examples can return. Chapter 1 uses dated reasoning cases and CS Lab checks. Chapter 2 uses Explain it and G12 uses short answers. These retries can appear from the next Shanghai day. Older due flashcards can come first. Opening a suggestion uses the original activity and its normal progress tracking. A retry never submits homework. The planner reads existing profile fields and makes no new remote requests. Teacher-selected G12 class flashcards remain in their separate publication-checked collection.

A paused built-in card review can resume on the same day within the selected course. The queue drops pending cards already rated elsewhere and retains the answered part of the round. An explicit second pass on **Again** cards can still continue that day. A new day uses the latest review dates. A paused **Apply it** question belongs to its own course.

### Explain it

Open [Explain it](https://haoni0818.github.io/cs-learning-platform/?v=99#explain-it) or switch from **Multiple choice** in Chapter 2. Each of the nine topics offers two original scenarios for each of three skills. A perfect topic round also links to the related short answers. The two ideas are an example answer for self-assessment. Other wordings can express the same ideas.

Opening the comparison or choosing **I’m stuck** marks the example for another attempt. Tick the ideas present in the answer and select **Save self-check**. Both ticks complete that example. A partial answer can lead to a second scenario for the same skill. Only a full self-check on the original removes it from **Mistakes**. A topic round stops after at most six different examples. On a later day, unfinished examples take priority over new ones.

The answer exists only in the open form. The private progress field `networkChecks` uses the stable key `2 * skill ID + scenario index`. Each entry stores the latest Shanghai day and a self-reported score from 0 to 2, or -1 for a revealed example without a completed check. A guest can opt into copying these outcomes during first sign-in. Self-checks leave marks, scheduled reviews, skill passes and daily goals unchanged.

For multiple choice and Chapter 1 exercises, **Practise now** selects a different question on the same skill. Expand a missed question for an exact retry. Practice linked to a teacher-selected G11 homework skill uses the original bank index, even after reserving upcoming questions. A miss appears under **Extra practice** when there is no scheduled review. The public skill preview remains unsaved.

## Daily goals for teachers

Open **Check-ins** for the selected class. The week runs from Monday to Sunday in Shanghai. A normal week requires five days with daily practice and one rated card. The target drops by one for each school holiday, down to zero. A week with no goal still shows recorded days and excludes everyone from the goal totals. After both goals, a separate set of three questions and one card can make up a missed date within the previous two days of this week. The weekly limit is two. A make-up does not alter the original streak, answers or grades.

The student week, teacher register and daily reminder list use the school calendar in `deploy/vercel/goal-week.js`. Daily notices and new calendar downloads skip holidays and weeks without a target. Homework reminders keep their own schedule. An existing calendar import keeps the dates it had when downloaded.

Starting 28 December 2026, each confirmed date in `attendanceWeeks/{monday}/records/{uid}` maps to its actual completion date. A make-up also stores a unique round ID and task counts. The server checks dates and append-only limits. Task completion is self-reported. Students can get their own report and teachers can list reports. Test accounts are excluded from the class view. Older activity is never imported to fill gaps. Use the [emulator rehearsal](../scripts/check_attendance_rules.mjs) to check rollover, access, retries and concurrent updates.

Sign in on the [teacher dashboard](https://haoni0818.github.io/cs-learning-platform/teacher.html?v=99) and expand **Daily goals**. It checks the two goals independently for each student, using Shanghai dates. With the panel open and the tab visible, the list refreshes every 90 seconds. Closing the panel clears the displayed roster. **No report** includes offline practice, local or imported work, older clients, and check-ins still waiting to sync. These self-reports should never determine grades or attendance.

For signed-in students, a new goal queues a separate update after the corresponding account save succeeds. The client retries a failed report in the same tab, subject to login and the Shanghai date. A failed check-in cannot block homework submission. Guests, imported activity, existing snapshots and public projections do not generate check-ins.

Each account has at most one document in `dailyStatus`. It stores the latest Shanghai day number for each of two goals. Current membership supplies the class and code. Only teachers can list the collection. Students can read their own entry to recover a pending check-in and update their own fields to the current server day. They cannot remove fields. The teacher cannot read `progress`. Deploy the matching rules before the client. [Synthetic cases](../tests/daily_goal_cases.js) exercise the rule boundary, including the day change and preservation of the other goal.

## Practice feedback

Choose **Chapter 3** (Hardware) or **Chapter 4** (Processor fundamentals) from the course menu. Each has six topics, eighteen skills with four original examples each, and twenty-four linked flashcards. The new links are `#chapter-3` and `#chapter-4`. Preserve the existing G12 course key 3 and all saved question indices. The new AS course keys are 4 and 5. Challenges use a single supplied hint for these two chapters.

**Paper 4 · Python** at `#paper-4` includes insertion sort, recursive search, linked lists, binary trees, hashing and file handling alongside the OOP practice. Code runs in the browser. File exercises use example data in memory. A practice result is separate from a homework submission.

**Daily corrections** are optional. Once both goals are complete, the results screen offers the same guided retry as Today for outstanding questions from this course. The progress counter tracks the actual missed examples. The dialog opens over the results page so a student can return to an unfinished rating. A successful correction updates the mistake book. The first score, check-in, grade and next scheduled review stay unchanged.

**G12** includes 72 Paper 3 questions and 36 programming questions. Each incorrect option has a short explanation. Expand **Try one quick check** for a related two-choice problem. Find that check again in the solution from the daily recap or Mistakes. The new checks use the same viewer as Chapter 2. Only the current response selects the specific feedback. Reloading a graded prompt shows the correct answer and its explanation without guessing which option was selected.

The builder matches feedback to each complete option before publication. It rejects missing or unused entries, mismatched choices and repeated check prompts. Lesson IDs, option order and card order stay stable. Quick checks run in the browser. They do not send answers, create sessions, award credit, change grades or advance the review calendar.

The class and guest bundles compile feedback from the same numbered examples as the public Chapter 1 bank. The browser compares a validated answer with known wrong values. A unique match can suggest a possible error. A missing or ambiguous match uses a separate skill question. The check is optional and does not mark the original question as corrected. No inference service is involved.

Daily three, Practice and their retries may keep a validated feedback code in the student's private mistake history. Treat codes as learning records because a code and an item ID may identify the numerical response. No typed answer is added to the practice history. A subsequent wrong attempt replaces the previous category. The study client can read profiles without codes. Codes are excluded from homework exports, class posts and ratings. Studio rewrites use the source item for feedback and retain their separate history.

## Topic review

After a normal round, **Try more questions** offers a different example on each missed topic, or the same topics if all first attempts were correct. Each course has eight additional sets of four questions. Their independent identifiers keep retries in Mistakes without replacing the original teacher report. The extra round is optional.

[Topic review](https://haoni0818.github.io/cs-learning-platform/?v=99#review) uses a public bank of original, three-option questions. Keep the order of the topics and their questions stable across releases. A practice round selects up to three topics. It gives missed items one supported retry and records results only at the end. A new round rotates to the next variant. First-try successes on different questions within a topic on different days earn the two-day indicator. A miss restarts it.

A teacher can privately suggest a starting set. A local checksum checks the recipient and course to catch a misdirected code. The code is only a topic selector. It grants no access to an account, grade, document or private question. It stays in the signed-in tab and is removed at sign-out. Never put a review code in a URL or post it in a shared channel.

Only new practice results enter the normal profile. Each topic retains its current variant, day, result, recall step, last missed variant and pending question indices. A correct answer clears only its own index. An exact retry in Mistakes keeps the regular schedule and cannot generate a new topic report. Older summaries do not track each result. When the last known miss precedes a first-try success on a different question, invite a recheck. The profile excludes the invitation, archived records, identity, raw answers and teacher notes. No new Firestore collection or permission is required.

### Optional follow-up and class feedback

After both daily goals, the existing optional action can offer up to three topics from a previous day. A topic becomes eligible the following Shanghai day or seven days after a second independent success. Paused work, scheduled questions and current daily corrections take precedence. Students can still open Topic review directly.

**Share with teacher** appears only for saved rounds in the signed-in course. No automatic upload of a report occurs on login, import, refresh, applying a code or answering a question. Each deliberate share updates up to three topic fields in the account’s separate `topicShares` document. The student client sends a Shanghai day and one outcome per topic. Rules validate membership, course, topic, result and the current day. Existing fields outside the round are preserved. The latest share for each topic remains until overwritten or removed by an authorised administrator.

The teacher can read these reports, which are keyed by account UID. The dashboard displays class counts without identifiers. A filtered view includes today and the six preceding Shanghai dates. Missing shares are unknown. Never use self-reported results as marks or attendance. The dashboard cannot read private progress. Deploy the matching rules before the client. The synthetic fixtures in `tests/topic_share_cases.js` cover report ownership and both classes.

[Topic warm-ups](https://haoni0818.github.io/cs-learning-platform/?v=99#topic) opens directly in presentation mode. A direct topic link such as [Stacks](https://haoni0818.github.io/cs-learning-platform/?v=99#topic/stack) contains only a public topic ID. Both routes skip account and local profile initialisation. The board allows one optional show-of-hands choice on the projector, then reveals the answer and reasoning. Keyboard shortcuts are A, B, C and the right arrow. A new question clears the previous vote.

## Question Studio

Publish the reviewed rules in [firestore.rules](../deploy/firebase/firestore.rules) before the matching class build. Only the G11 class and its teacher use the shared Studio collections. G12 practice does not read or publish G11 class posts.

- [Class practice](https://haoni0818.github.io/cs-learning-platform/?v=99#studio/feed) lists approved work by classmates. Reopening a question checks the current collection again. Status reflects the most recent 64 distinct Studio questions in the profile. Filters and list position live only in memory.
- **My questions** retrieves the signed-in author's own reviewed wording on demand. Compare the edited submission with active versions before sending. Each revision starts a separate review. Keep the student text out of progress, shared URLs and local storage.
- In **Published**, check questions with 1 or 2 star clarity ratings first. A low rating calls for a second look. Only the teacher can withdraw a question.
- **Question review** in the teacher view compares a rewrite with the original, answer and hint. Check that all givens appear in the question itself. Decline any submission with personal information, an ambiguous answer or missing conditions. Approving a submission creates a class copy without its owner ID. Withdrawing it removes that copy and prevents reopening it from a link.
- Students can read only their own submissions and the approved class copies. The app offers one optional suggestion, prioritising untried revisions by other people. Clarity votes are separate from quiz feedback. The teacher can read them. Changing a vote replaces the previous value.
- Question references use stable topic, skill, variant and format indices. Keep them compatible when updating wording or hints. Studio practice has separate records and never replaces a homework answer.

## Student passwords

The first interactive sign-in after this update offers a password change before any optional profile import. Skipping it keeps the initial password. Firebase Authentication handles password changes. The private studentPreferences document holds only the time the prompt was acknowledged. A later change requires the current password. The teacher dashboard cannot recover a new password. Use the authorised account administrator for lost passwords and distribute replacement credentials privately.

## CS Lab

The [four guided labs](https://haoni0818.github.io/cs-learning-platform/?v=99#lab) use IDs 0 to 3 for image resolution, colour depth, sampling rate and sampling resolution. Each saves one pending prediction and a comparison flag until a quick check records the first and most recent outcomes, the study day and any previous miss. Free play changes only the URL fragment. **Copy link** builds the URL from the page path and two validated settings. It excludes the query string and learning records.

The image is an original 320 × 200 canvas scene. Smaller versions average the source pixels before conversion to a fixed palette or 24-bit RGB. The melody is a synthetic two-second mono signal. Upper harmonics are limited before sampling. The audio is quantised at the selected resolution and resampled for device playback. The whole-wave display summarises amplitude. The 2 ms detail shows individual samples starting 50 ms into the first note. Audio starts on a tap and stops on navigation. There are no audio or image uploads.

Sizes show the uncompressed pixel or sample payload, excluding headers and palette storage. Free play supports widths of 80, 160 and 320 pixels, depths of 1, 4, 8 and 24 bits per pixel, rates of 4, 8 and 16 kHz and sample resolutions of 4, 8 and 16 bits.

## Reasoning practice

The public build includes 18 authored examples each for **Beat the AI** and **Be the Examiner**. The simulated solutions require no model calls. Practice rubrics are original and independent of Cambridge grading. Use stable one-based links such as [case 1](https://haoni0818.github.io/cs-learning-platform/?v=99#beat-the-ai/1) or [sample answer 1](https://haoni0818.github.io/cs-learning-platform/?v=99#examiner/1).

An unfinished case stores its confirmed first choice in the active profile. Finishing replaces this choice with a first and latest score out of two, the latest study day and a flag for any past miss. The activity prioritises unfinished work, earlier mistakes and then new cases. Students can retry immediately from **Mistakes**. Homework, check-ins and scheduled reviews stay separate.

## Classroom projection

**G12 class review** uses each student's latest submission only. Pending work and private grading drafts are excluded from averages. A previous returned version is used only for the improvement comparison. The first suggestion ranks questions by how many students lost marks, then by the lowest mean relative to full marks. A score suggests a topic but does not diagnose the exact error.

Choose **Open practice example** for a separate, public tab. The [Chapter 2](https://haoni0818.github.io/cs-learning-platform/?v=99#skill/24) and [G12](https://haoni0818.github.io/cs-learning-platform/?v=99#skill/89) examples support answer checking and changing examples. Opening a direct skill link skips sign-in and profile loading. Share only the practice tab with the class.

The [public class board](https://haoni0818.github.io/cs-learning-platform/board.html) runs in a separate tab with a self-contained script and stylesheet. Its content security policy disallows network connections. It does not load the Firebase client or the teacher dashboard. Only the public topic and example numbers appear in links. Keep version 1 topic and example positions stable.

The builder reads precomputed QR bitmaps for the 32 public links. If the site address changes, update the canonical URL in the builder and warm-up module, then run `python -B scripts/build_class_board.py --generate-codes` with `segno==1.6.6` available. A normal build has no QR library dependency. Verify the codes independently against the student links.

Homework marking remains unchanged. Exact matches to a known answer pattern can trigger additional advice after submission. Ambiguous matches are suppressed. The teacher view counts one latest valid submission per account and requires at least two matching responses for a shared pattern. On the student side, only saved item references and missed or corrected flags are retained for warm-ups. They remain in the selected profile and stay out of teacher receipts.

## Saved and Your week

In **Saved**, each bookmark is a public question or card reference. Bookmarks follow the selected profile and sync on signed-in accounts. The teacher homework receipt excludes bookmarks. An open question resumes in its original round. Retrying a completed question preserves the original mark and due date. A flashcard self-rating updates ordinary recall progress. **Clear practice** preserves saved items.

**Your week** uses the latest seven Shanghai dates. Prior records without a hint flag count towards correct answers, with hint use shown as unknown. Missing question logs count only towards attendance. A gain needs the same skill, a new question on a later day and an explicitly unaided correct answer. The summary is computed on the device.

## Optional legacy handout

From the checkout run the following command to create one HTML file in a new location.

```sh
python -B scripts/build_guest_offline.py --out ../CS-Learning-Chapter-1.html
```

Open the file directly in a modern browser. It includes 69 skills, 550 practice questions, 84 cards and a local mistake book across the three study tracks. The offline page works without a network and saves quiz ratings locally. Hand in the homework JSON and optional feedback file through a private channel for [manual review](WEEK-01.md#offline-collection). Saving progress for local files depends on the browser. Keep the same filename, location and browser profile. Private browsing can discard progress when the window closes.

## Friend challenges

**Challenge a friend** opens a preview of another question for the same skill. Students can swap the question and choose a hint. Only **Copy challenge link** requests clipboard access. If copying fails, select the address manually. The offline handout also produces a public Pages link. Opening the shared link requires internet access.

Anyone holding a [sample link](https://haoni0818.github.io/cs-learning-platform/#challenge/1/2/1/1) can practise without signing in. The fragment holds only the format version, skill ID, question index and hint choice. Keep the order of version 1 questions and hints stable when extending the bank. The recipient sees no sender identity, grades or replies. There is no inbox. A missed question is stored in the player's own mistake book. Retrying one leaves homework, daily goals and scheduled review progress unchanged.

## My scenes

After the guided lesson, open **My scenes** in the seven-day strip. Guests keep selections in the current profile. Signed-in students also keep them in the private progress snapshot. The artwork ships with the site and offline file. Only a selection, viewed scene IDs and the highest unlocked streak tier need saving for scenes. No new external service or teacher access is required.

| Scene | How to earn it |
| --- | --- |
| Meadow | Available from the start |
| Paper boat | Pass all practice skills in one topic |
| Autumn grove | Reach a three-day streak |
| Starlight | Reach a seven-day streak |

Either daily goal counts once per Shanghai day. Past progress counts where records still exist. A gap ends a streak and leaves earned scenes available. **Clear practice** on a local profile also clears scenes.

The topic shortcut prioritises a paused round. Otherwise it offers the remaining skills from a topic close to completion, preferring due skills in a tie. A new round uses ordinary practice marking. An incorrect response adds a review. The shortcut does not advance a scheduled review, submit homework or complete a daily goal. A self-rating, a draft, an optional retry and a visit to the page cannot pass a skill.

## Review schedule

Starting the next day, **Daily three** can revisit one missed homework skill with a fresh question alongside due practice and rotating skills. Reviews follow the Shanghai calendar. Correct scheduled reviews without hints extend the interval to three days and then seven. A correct review with a hint keeps the current stage and brings the skill back tomorrow. The same rule applies to practice and homework follow-ups. Reopening a hinted review on the same day keeps the hint flag for that question. Older profiles retain their schedule. Only recorded passes without hints contribute to the independent recall message. A missed review restarts the cycle tomorrow. **Mistakes** offers original questions and solutions. Early retries keep the schedule, check-in and homework submission unchanged.

Select a date in the seven-day strip to review the original questions or the day's card. Half rings represent one recorded goal. Ticks represent both. In-place retries are optional and update the correction in Mistakes without changing the original score, check-in, homework or review dates. Practice retains question indices for seven days and one card ID per active card day for up to 90 calendar days. Older clients retained only the latest rating per card, so some earlier dates may be incomplete. A due date or an undated rating never creates attendance. Streaks of at least 90 days show as **90+**. Preserve the public item order and the generator seed across compatible releases. A new public bank with different item identities requires a storage migration.

## Guest build on Vercel

From the project root, choose a **new folder outside the repository** and run the following commands. Use Python 3.13, Node.js and the Vercel CLI.

```sh
python -B scripts/build_vercel.py --out ../cs-learning-9618
cd ../cs-learning-9618
npx vercel login
npx vercel deploy
```

Select the correct scope and the existing practice project when updating it. Check the preview before running `npx vercel deploy --prod` from that same directory. Keep the full repository outside the static hosting project. No database or API keys belong in this build.

Use the [current release file list](../scripts/build_vercel.py). Keep `park-sample.html` with its full extension. If a signed-out trial is needed, use [Vercel's temporary deployment and claim process](https://vercel.com/docs/deployments/claim-deployments). Treat any claim link as a secret until used. Never include claim links, tokens or CLI metadata in a public archive or Git. If an unclaimed trial expires, rebuild and deploy from a signed-in account.

## Optional school link for the Vercel guest build

Once IT approves an HTTPS **student** origin and access controls, build a new release with the optional `--student-origin https://class.school.edu` flag, substituting the approved address. The only integration is a direct **Class sign in** link to the school login page. It does not forward query parameters or guest history. The school app runs on its own origin. See [school deployment](../deploy/STUDENT-HOST.md) for database, Redis, application containers, HTTPS and private teacher access.

## Verify a release

After publishing the reviewed class build to Pages, run `python -B scripts/prepare_class_hosting.py --build BUILD --out STAGE` with a new directory outside this repository. This checks all public files against the live release before creating a hosting configuration. Deploy only Hosting from STAGE to the existing class project and run `python -B scripts/verify_class_pages.py --build BUILD --hosting`. The short URL and previous project URL share the same public files. Never deploy the repository root, private materials or account files.

The class build versions each public script, stylesheet and JSON bank by its own bytes. Keep the preload and fetch URL identical. Release verification checks both the live bytes and the URLs in the page. Signed-in records and protected questions never enter this public cache.

Account membership reads request only the role, random code, course and preview flag. Keep roster mappings and imported school files local. Contributor attribution is separate from class membership. The homework history reader batches exact student-owned document paths, checks each returned version and retains only a count to plan subsequent requests. No class-wide permission is needed.

- Open the public address on a phone. Start the Daily three, answer a question, reload, resume and finish. Check that a reload keeps the weekly check-in.
- Try the three character encoding cards and five image cards. Confirm a self-rating leaves the practice score unchanged.
- Use a synthetic profile to submit, edit and download Week 1. Check the latest JSON on the offline reader. Confirm that a second local profile starts separately and switching back preserves the original work.
- In a test environment, check account sync, local copy consent, receipt timing and teacher sign-out. Verify feedback works even when no homework has been submitted.
- Check that Notes and Class park open. Confirm the private school login, teacher API, question bank, files and deployment credentials are absent. Check that the guest edition makes no school API calls.
