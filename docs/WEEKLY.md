# Weekly assignments from Week 2

This feature belongs to the account-enabled class site. The Week 1 paper pack, Library systems, practice profiles and their original links keep their existing data and rules. The new assignments accept text and code. The first two questions of G12 Week 1 already support Python checks. From Week 2 the teacher can also assign runnable Python questions with the same local runner. Week 1 answers, drafts and marks remain separate.

## Find a week

Teachers can open **Weekly assignments**, choose the grade and publish a week. In **All weeks**, use **Copy student link** beside the assignment. The link on the class site contains only the grade and week. Students still need to sign in to that grade. Publishing a site update never publishes an assignment.

Students can open **Today** to continue a draft, check a submission or answer a follow-up. A pending teacher check takes priority, even for an older week. A draft stays private until you submit it. **All weeks** shows the other assignments. Select **Check older receipts** to load another five weeks of status.

Today checks receipt headers for up to three open weeks, including the nearest upcoming deadline, or the most recent closed week when none are open. It reads no weekly answers, marks, comments or check prompts. The account keeps this summary in memory for up to one minute and drops it on a write. The Week 1 controls remain available if the weekly check fails.

## Report on a class

The teacher page starts on **Overview**. Choose a grade on the left. **Scores** uses the latest returned mark for each current student and week. An unmarked revision removes that student's previous score from the current mean until you return new marks. **Submissions** counts learners who have submitted at least once. The chart covers Week 1 and up to eight recent weeks. The student list averages each learner's available weekly percentages equally.

**Mastery** appears when an independent explanation was observed. It shows the percentage who demonstrated the method among those checked in class on that exact latest submission. A dash means no observation. A checked learner who needed support counts in the denominator. The day 2 and day 7 checks stay in the learning report. A small or targeted sample may not represent the whole class.

Select a student code for a personal score history and latest check-ins. **Daily practice** and **Flashcards** show the last completion date reported for each goal. **Topic review** uses anonymous voluntary shares from the last seven days. It cannot identify an individual learner. Test accounts are excluded from these charts, including when you open marking tools with test submissions enabled.

Open **Weekly assignments** and select **Learning report** beside a week, or use **Period report**, select weeks in one grade and choose **Generate report**. The report opens in English. Use **Chinese** to switch the briefing. The one-page PDF and aggregate CSV use English. PDF and CSV exports contain no account codes, names, teacher-entered titles, prompts, replies or free text. Small groups can still be recognisable. Keep the report within the intended school audience.

Use the offline rehearsal to practise with invented data.

```sh
python -B scripts/preview_weekly_python.py --report --out ../9618_Learning_Report.html
```

The first two assignments have fictional submissions. The demo and its exports are labelled. In Week 2, six answers missed at least one initial test. Five were edited and checked again, four then passed. Of six submissions passing all tests, five received a same-question explanation check and two still needed practice. Among five initially needing practice, four had a matched day 7 check and three could explain the method. These groups have different denominators. They do not describe a single learner's path.

1. Open **学生 C** on the circular queue. Try **Check code**, correct the rear index and check again. Predict the result of **Trace one case**. Use **Review my answer** to indicate difficulty and readiness.
2. Select **Share summary with teacher**, check the preview, choose an AI disclosure and submit. Return to **过程汇报**. Only the submission and practice counts change. A teacher must still observe an explanation.
3. Open **Submissions & checks**. **Ask next** suggests an eligible question for an initial check, prioritising an explicit help request within each learner's latest version. Suggestions also cover a trace that remained unsolved or needed the explanation despite passing the code checks, incomplete corrections, an edit without a fresh check and uncertainty. Each suggestion opens that exact question. No suggestion changes a mark. A prior observation fixes its own question.
4. Ask the learner for a short independent explanation. Keep the difficulty and the target skill stable while changing the data. Record **Demonstrated** or **Needs practice**. Include learners who did well as well as learners who struggled. Checking only flagged work will bias the results.

### What the report measures

- Each week counts the latest version once per learner on the current roster. The period report sums these learner-week counts, including repeated learners, and recalculates rates from the combined numerators and denominators. It requests only selected weeks and excludes source code, original answers, comments, student codes and retest replies from the requests for submission details. One failed read cancels the combined report.
- Teacher marks and classroom observations still work without a shared summary. A revision comparison requires teacher marks on both V1 and the latest version. A full-mark, self-reported AI help or ready-to-explain comparison uses only an observation on that exact question and version. A self-report of help includes hints and debugging. It does not establish authorship.
- For Python, the first complete set of five results on an edited solution is the baseline for this visit. Checking an untouched starter, a syntax error, a cancelled job or incomplete output cannot create a failed baseline. Editing invalidates the last checked result. Improvement requires an initial miss, an edit and a valid check of the submitted text. Cases lacking a recheck remain visible in the denominator for recheck coverage. A prediction followed by a retry or a revealed answer counts separately from first-try success.
- Compare the in-class observation with a same-skill check at least 48 or 168 hours later. Initial support and initial success are separate groups. The denominator for a later success rate contains only matched observations. Missing, early, changed and pending checks do not become failures. Compare cohorts with care if the question difficulty, roster, version or share rate changes.
- Missing or private summaries are unknown. The optional summary covers this visit and version only, and starts again after reopening. Active time adds gaps of up to a minute between interactions on the same question, rounded down to 15-second blocks and capped at an hour per question. The median excludes zero blocks and unshared answers. This rough estimate can miss thinking time and include idle time. Never use it to grade or infer effort.
- The web client keeps bounded counters in memory. Sharing is off by default. **Preview learning summary** shows what the teacher will receive. **Remove summary from submission** cancels sharing before hand-in. A private draft never includes the summary. On submission it is fixed to the version. The new field contains no previous source, prediction text, output, exception strings, keystroke log, clipboard content, tab history or event timestamps. There are no background analytics writes.

## Rehearse a G12 programming lesson

Build the offline programming demonstration in a new file outside the repository.

```sh
python -B scripts/preview_weekly_python.py --out ../9618_G12_Python.html
```

The file includes the pinned Python runtime, its licence notices, the class controls and fictional answers. Use a current desktop browser with WebAssembly. It needs no external assets. Reloading resets the session. The other lightweight weekly previews omit the Python runtime.

1. Open the file as the fictional **学生 C**. The circular queue draft has a deliberate error. **Check code** should pass four of five checks. Compare the expected and actual values of `q.put(14)`. After removing one job the first slot should be available again.
2. Correct the rear calculation. **Check code** again and inspect the change. **Trace one case** asks about a new input. Ask the learner to draw the queue and explain why the new index is valid. A successful run alone does not show understanding.
3. **Save private draft** and switch to **教师复核**. The draft should be absent. Return to **学生 C**, choose the AI disclosure, submit and reopen the teacher view. The teacher now sees the submitted source. In the demonstration any teacher feedback or grade remains fictional.
4. Select a different exercise or choose **选题组卷** to practise publishing. Try another case with an empty list, an exact fit or two instances of the same class.

## Assign Python from Week 2

In **G12 → Weekly assignments → Python tasks**, pick an exercise, preview the starter, and select **Start assignment**. Mix programming and written questions with **Add from bank**. The two existing Week 2 starters keep their original wording. The six Paper 4 OOP exercises reuse the published practice tests. Five further tasks cover a bounded stack, circular queue, linked list traversal, binary search and recursion. Every preset includes five groups of local checks and three optional oral follow-ups.

- The exact wording selects a local test suite on G12 sheets. Keep published task contracts stable. An edited question loses its preset checks. Begin a custom task with `Python · ` to offer **Run code** for printed output. Never append executable tests to private prompts. G11 and ordinary written questions stay text-only.
- **Insert starter** is available when the answer is blank. Save a partial draft at any time. To submit, edit the starter and choose a disclosure. Checks are optional and cannot award marks. The interface accepts an attempt that fails tests or was completed without the runner. A program can use up to 4,000 characters per answer in a weekly sheet.
- **Check code** runs only the active answer and its local examples in a fresh worker. Use **Stop** to cancel. Editing invalidates the old result. Saving, leaving and signing out cancel an active check. Printed output, error text and prediction text stay private. The optional summary includes first and current test outcomes and the prediction outcome. The teacher view displays student programs as inert text and never runs them.
- The counter exercise offers checks using `self.value` and leaves the final printout for review. For other attribute names, use **Run code** and inspect the printed values. Check recursion, object design and algorithm choice by reading the program and asking for an explanation. All example tests are public and can be anticipated.
- After **Needs practice**, some tasks offer a related guided topic. The other tasks default to their written questions. Delayed checks measure a small explanation or trace. They do not replace an independent programming attempt.

## Try a lesson with fictional accounts

Build a local demonstration in a new file outside the checkout.

```sh
python -B scripts/preview_weekly.py --question-bank --out ../9618_Question_Bank.html
```

Open the HTML file in a browser. It needs no sign-in. All data stays in memory until reload. The demonstration deliberately lets one person switch roles, so use fictional answers only. Its simulated clock and accounts are excluded from the class build.

The preview opens the G11 bank. Use the two dark buttons to switch grades. Select a topic and **Try student practice** to test the actual step checker, the Chinese hint and a fresh question. **‹ Question bank** returns to the same topic. This shortcut belongs to the demonstration. In the class build a learner opens practice from a released answer.

The two pale **班级复习** buttons open class review. You can also build with `--class-review` to start on the G11 dashboard. Each fictional class has nine learners. Eight have submitted, seven have an observation and four still need practice. Three of the six learners who initially needed practice have a comparable day 7 observation. One of those three demonstrated the skill. To test the update, open **Asked for help**, simulate a successful oral explanation, select **Demonstrated** in the open day 7 panel, then **Back to class review**. The result becomes two of four.

Open **单个学生演示** for the earlier individual workflows. For a quick trial, use either dark green button. The first learner gave a bit count for a question asking for bytes. The second returned False but changed a bookmark after the requested page was rejected. Both fictional replies have been reviewed. Read **Possible pattern** and the suggested oral question. Choose a topic under **Practice to include**, then select **Share worked answer**. Switch to the learner with the green strip. Choose **View worked answer** and **Start guided practice**.

To try the full process from the start, use the pale buttons. The two sets of examples have separate in-memory records.

1. Select **从发题开始 · G11** or **从发题开始 · G12**. Each shortcut opens a fictional full-mark submission two days after the learner struggled to explain a step. Choose **Send to student**. The dark green strip switches between the teacher and that particular learner.
2. Select **Open check →**. Give an answer and one step, or select **I am stuck** and describe the difficulty. Choose the AI disclosure and submit. Return using the same strip. Compare the original work and the new reply. Ask the learner to explain one step in person.
3. Record **Demonstrated** or choose the next skill and save **Needs practice**. Choose **Share worked answer** and check the learner's **View worked answer** screen. Move the simulated clock to day 7 and try a fresh example. The homework mark should stay the same.
4. To start a fresh assignment, switch to the separate G11 or G12 student using the standard controls. Open **Week 2**, save a private answer, then switch to the teacher. Only submissions appear. Return to the same student, finish the assignment, choose the AI use option for each answer and submit.
5. As teacher, select that class and week. Enter the marks and return a comment. Open the student receipt and revise. Each version has its own feedback and classroom observations.

## Choose a lesson or assignment

Open **Weekly assignments**, select **Question bank** and choose G11 or G12. No submissions are required. Each grade has eight topics. The bank contains original teaching examples and covers part of the course.

| Class | Topic | What to listen for |
| --- | --- | --- |
| G11 | Two’s complement | Explain the −128 weight in eight bits and add the remaining weights |
| G11 | Transmission time | Convert all the files to bits before dividing by the bit rate |
| G11 | FOR loop trace | Write the indices reached by STEP 2 and keep the initial total |
| G11 | Stack operations | Identify the top just before each POP |
| G12 | Method overriding | Trace the parent method’s result through the Python override |
| G12 | Recursive calls | Start at the base return value and unwind each pending call |
| G12 | Binary search | Update both bounds and give indices in search order |
| G12 | Linked list traversal | Follow Next, read Data and stop at the sentinel |

The existing storage, queue, bookmark and counter topics are also in the picker. Use **Teacher guide** and **Three private follow-ups** for preparation. **Project lesson** opens a different worked example for the class. Open it before screen sharing and stop sharing before returning. **Start assignment** creates an editable single-question sheet. **Add from bank** inserts another starter, its suggested marks and three editable follow-ups. Exact starter questions already on the sheet are disabled in the picker. Add a blank question for your own material.

The teacher guide is also available while marking an exact starter. Editing the question text removes automatic matching. Review the associated follow-ups and choose a focus manually for edited questions. Only one question is tracked per submitted version.

The source and static teacher bundle contain the stock questions and solutions. Treat examples as public practice material. Personal teacher notes and edited follow-ups belong in the protected class records. For a fresh independent check, change the data and ask the learner to explain the step in person.

## Publish and review

In the teacher dashboard open **Weekly assignments**, choose G11 or G12, then **New assignment**. The examples can be edited or replaced. Use original questions and keep personal details out of the sheet.

- Enter the starting year of the school year and a week from 2 to 53. Each grade has a separate sequence. One sheet can contain 1 to 8 questions, each worth 1 to 100 marks. Students can enter up to 4,000 characters per answer.
- Choose the AI policy before publication. An answer can be reported as no AI, explanation or hints, debugging, generated content or other AI help. There is no default choice. Reporting help never changes a mark.
- Choose at least one question for an independent check. Enter three lines of new prompts testing the same skill, one for each stage. Add a teacher note after a vertical bar if needed. Leave both the prompts and notes for other questions blank.
- A due date flags late submissions after the end of that Shanghai day. **Close collection** stops new drafts and submissions while leaving earlier work readable. Reopening resumes collection. Published questions, maxima, follow-ups and policy stay fixed for the life of a sheet.
- Each assignment has its own refresh controls. **Refresh submissions** checks for new work without updating other dashboard panels. Moving away from an unsaved marking or authoring form triggers a warning. Teacher edits stay in memory until publication or return.

Use **Preview student answer** before publishing to try the fields. Pseudocode, inline blanks (three underscores per blank) and matching (a Match prompt followed by two to twelve rows of left | right labels) all save as ordinary answer text. A preview stays on the teacher page. The notebook stays in the browser.

Students open **Week 2 onwards** from Today or Week 1, or use the class site's `#weekly` link. Membership determines the class even after changing practice chapters. Private auto-save and **Save private draft** save answers only. A due date never submits a draft. AI use choices are made afresh at submission. A version is handed in only after a server receipt. The latest answer can be revised up to version 10. An older tab cannot overwrite a changed draft. Copy any local edits you need before reopening.

## Check understanding

Open **Submissions & checks** and select a submitted version. The teacher view suggests a question with the lowest fraction of marks earned, if any marks were lost. Otherwise it prefers a possible numerical error on a recognised question, then picks a stable example. Only questions with prompts are eligible. Choose a different question before saving the first check.

For an oral check, give the learner about 90 seconds without devices or hints. A short explanation in English or Chinese, a diagram or a trace can show the method. Use **Show question only** before sharing. The full-screen question omits the teacher notes, assignment answers, codes, grades and disclosures. Stop sharing before leaving that view.

Record **Demonstrated**, **Needs practice** or **Not checked**. If the learner needs practice, choose what to ask next and save with **Needs practice**. Selecting a skill alone changes nothing in storage. The teacher can use the follow-up orally or send it to that learner.

| Example | Skills available for individual follow-ups |
| --- | --- |
| G11 file size | Divide bytes by 1024 to find KiB |
| G11 bitmap | Apply colour depth to all pixels or convert the bit count to bytes |
| G11 **Add FIFO example** | Track removals and the final queue after mixed operations |
| G12 reading log | Keep the last valid state or test inclusive limits |
| G12 counters | Trace separate objects or accumulate several updates |

For the original 80 by 40 bitmap, 12,800 bytes can prompt a question about dividing by 8. A final answer of 3,200 bytes can prompt a question about colour depth. A longer calculation that happens to include one of those numbers triggers no diagnosis. The eight topics in the table above also support selected final values or ordered traces on exact starters. A different or ambiguous answer produces no explanation. Check the working with the learner. A changed or custom question defaults to **Written prompts**. A teacher can also choose a related grade-level skill. Use written prompts for other topics. The teacher sees submitted Python as text.

Day 2 and day 7 become available 48 and 168 hours after submission. A follow-up changes the numbers, sequence or condition. On day 2, the teacher can keep the same skill, switch to another or return to written prompts. Revising that choice preserves previously recorded questions. **Revisit** opens the latest submission that still needs practice.

### Send a question to one learner

Once the full 48 or 168 hours have elapsed since the in-class observation, open the matching stage. Use **Send to student** before recording an oral result for that stage. Check the recipient and exact question in the confirmation. Only the prompt goes to the learner. Text following the vertical bar stays private. The learner opens **Week 2 onwards** or refreshes the weekly list. No push notification or email is sent.

A learner can submit once per issued question. Ask for one calculation, a value trace or a short explanation. **I am stuck** allows a blank final answer when the learner describes the difficulty. A fresh AI disclosure is required. Closing a homework collection leaves issued checks available. To stop an unanswered request, choose **Close unanswered check**. The teacher can then record an oral observation. Issued prompts remain fixed.

On the dedicated class site, a signed-in student can resume an unfinished check in the same tab. The tab keeps the answer, working and stuck flag while that question is pending. Reopening requires the student to choose AI use again. Reloading checks the assignment against the latest inbox before restoring any text. **All weeks** returns to the list and offers **Resume check**. Submitting or signing out clears the local copy. There is no draft upload for independent checks. Other origins and browsers without usable session storage retain the warning to keep the page open.

Use **Refresh submissions** to see replies. **Sent checks** lists pending work across all versions, including replies to an older submission. Compare the learner's original work with the new steps. Ask for a brief independent explanation in class before recording a demonstration. Receiving a reply by itself leaves the check unassessed. For a generated question, **Share worked answer** explicitly releases the calculation or trace to this learner after review. The learner can find it under **My check receipts**. Manually written teacher notes stay private. Sharing is final.

### Targeted practice

On a generated check the teacher may see a possible explanation and a short question to ask. The comparison uses the final value or complete trace. For example, a response that matches the number of bits suggests asking how many bits make a byte. If a value fits more than one pattern, the suggestion is withheld. Some other valid ways of writing a trace may also go unrecognised. Review the learner's working and ask them to explain. The comparison does not run code, judge authorship or assign marks.

After recording **Needs practice**, the teacher can keep the suggested practice topic, choose a different one for that grade, or select **Worked answer only**. A **Demonstrated** result defaults to the worked answer alone. The teacher sees the final contents in a confirmation before release. The optional practice topic is separate from the focus of a later assessment. The learner receives no diagnostic label.

In **My check receipts**, select **View worked answer** and **Start guided practice**. The learner works through a smaller example one step at a time. They can ask for an English or Chinese hint and reveal a step. A fresh example then asks for the result without displaying the intermediate calculations. Solving it after a retry or viewing the method is distinguished from a correct first attempt. Practice inputs and assistance stay in that page and disappear on exit. They never count as independent observations. Use the next delayed check for that purpose.

### Plan the next lesson

Select **Class review** for one week. It reuses the submitted work already loaded by the teacher dashboard. It adds no persistent records. Use **Refresh submissions** to check other devices for new work.

- **What to teach next** groups the latest submission of each learner by their last observed need. The day 2 selection can change the next teaching topic. Day 7 uses the skill actually checked. A newer unreviewed reply leaves the last teacher observation in place. A new assignment version starts fresh. Grades, automated suggestions and AI disclosures never select the group. Teacher-written prompts stay separate by question.
- Select a skill, choose **Project lesson**, then start sharing. Ask for one step, reveal it, and move on. **Try it on your own** switches to a different problem without the previous working. **Show working** reveals that example's method. Stop sharing before closing the board. The board takes no individual attendance or marks and shows no student records, assignment text or private notes.
- **Who needs a check?** gives one next action per learner, starting with requests for help. Replies awaiting review, first checks and delayed checks are distinct. Open an item to review the correct version and stage. The waiting list separates issued questions from missing submissions. Earlier submissions remain in **Submissions & checks**.
- **Can they do it again?** reports the number who demonstrated the method among matched observations. It separately shows checks still missing, those not yet due and observations excluded from the comparison. A full interval is measured from the in-class check. A missing day 2 is never backfilled after an observed day 7.

### Read the result

The summary uses the latest version per learner. A fresh submission starts a fresh set of observations. Earlier versions remain available. Each stage shows observations separately from missing checks. The progress line includes only learners who initially needed practice and had the same question and skill checked after the full interval from the in-class observation. Original written prompts rely on the teacher keeping the skill consistent. Corrections to a delayed observation cannot extend that interval. Missing, changed or early checks stay outside the comparison.

For a small trial, note how many eligible learners were checked and how many could explain their method a week later. If a learner still struggles, use the trace or calculation to locate one step to reteach. A matched result describes the observed attempts. It cannot establish that the platform caused an improvement.

A self-report describes help the learner says they used. A classroom observation describes one performance. Neither establishes authorship or misconduct. This feature does not inspect the clipboard, record focus changes, collect typing histories, send content to a model or assign marks automatically.

## Storage and verification

The path is `classWeeks/{course}/sheets/{year}-w{week}`. Publication writes the public-to-class sheet and the teacher-only `private/prompts` document together. The authenticated class can list its own sheets. The subcollections have separate permissions.

| Collection | Record | Intended access |
| --- | --- | --- |
| drafts | Student ID | Owner only, next version only |
| versions | Student ID and version, optional process summary | Created once by the owner, readable by the owner and teacher |
| returns | Student ID and version | Teacher writes marks and comment, owner reads |
| checks | Student ID, version and stage | Teacher only, separate from returned marks |

An issued task lives in `classWeeks/{course}/retests/{sheet}_{uid}_{version}_{stage}`. A single commit creates it with an unchecked private observation. Learners query by their own account ID. Teachers query by sheet. A pending task accepts either a single learner reply or teacher withdrawal. Both use the last known update time. A later worked answer preserves the original reply time. It can include one grade-appropriate `practice` identifier. Earlier worked answers without it remain readable. The reply, prompt and original homework cannot be rewritten through this workflow. A lost submission receipt is recovered only on an exact match of answer, working, stuck flag and disclosure.

A check can carry two optional teacher-only identifiers. `focus` describes the next skill after **Needs practice**. `variant` pins the recipe used for a delayed check. Existing records without these fields continue to use the written prompts. The class, sheet, version, original receipt time and question index determine the example. Identical examples can occur. Keep published recipes stable and introduce a new identifier if the wording, seed or answer changes.

The optional `process` field is a list of one limited string per answer. Version 1 stores these fields in order, separated by a colon. Schema version, 15-second blocks, explanation readiness, reported difficulty, completed runs, run errors, valid checks, first and current five-bit outcomes (or a dash), recheck after editing, Chinese hint opened, prediction outcome and review state. Counts stop at 99. The decoder ignores unknown or inconsistent optional data without discarding the homework. These are student-client reports and can be manipulated.

The client uses update-time preconditions. Submission creates the receipt and removes its exact draft atomically. On a lost acknowledgement the client compares the stored answers, disclosure and exact optional summary before showing success. Synthetic adapter and UI tests run without credentials.

```sh
node --test tests/test_weekly*.js
python -B -m unittest tests.test_weekly_python tests.test_class_pages
```

The tests read the visible English prompt and compute an independent solution for each sampled problem. They cover 4,096 generated checks and 3,840 cases each for student practice and classroom projection. These counts include repeated prompts. Use the results to check generator behaviour. Syllabus coverage and learning outcomes need separate review.

### Run the local Firebase checks

Run from the project root with fresh emulators. Both checks use the demo project and fictional members. No class config, Firebase login, imported data or deployment is needed. The tested environment used Node 24, Java 25, Python 3.12 and Chromium 141. In a development environment with Java on the path, install the test dependencies once.

```sh
npm install --no-save --package-lock=false firebase-tools@16.0.1 firebase@12.19.0 @firebase/rules-unit-testing@5.0.2
python -m pip install playwright==1.62.0
python -m playwright install chromium
```

If you already have a compatible Chromium, skip the browser download and set `CHROMIUM_PATH` to its executable. The [Firestore rules test](https://firebase.google.com/docs/rules/unit-tests) exercises both permitted and rejected operations including an eight-question assignment. Permission errors are expected for the rejected writes. Check the exit status and final success message.

```sh
npx --no-install firebase emulators:exec --only firestore --config deploy/firebase/weekly.emulator.json --project demo-weekly-9618 "node scripts/check_weekly_rules.mjs"
```

Both browser checks build a temporary class site, point its REST client and connection policy at the local Auth and Firestore emulators, and block other network origins. Run each separately with empty emulators.

For the two Week 1 assignments, test question navigation, phone and desktop layouts, draft recovery on a second device, answer checks and the submission review. The test uses synthetic paper images and no student data.

```sh
npx --no-install firebase emulators:exec --only auth,firestore --config deploy/firebase/weekly.emulator.json --project demo-weekly-9618 "python -uB scripts/check_homework_browser.py"
```

For Week 2 onwards, run the teacher and learner flow.

```sh
npx --no-install firebase emulators:exec --only auth,firestore --config deploy/firebase/weekly.emulator.json --project demo-weekly-9618 "python -uB scripts/check_weekly_browser.py"
```

The teacher and learners use separate Chromium sessions and sign in through the forms. The test runs the G12 circular queue exercise, saves a private draft, checks for conflicting edits, submits a shared summary, returns feedback and exercises a day 7 check. It backdates two synthetic timestamps in the emulator to make the check due. It verifies the weekly and period reports, the fields returned by Firestore, and the PDF and CSV downloads. A narrow-screen G11 submission verifies that a learner can omit the summary. These synthetic checks measure application behaviour. They provide no evidence about student outcomes.

For the class rollout, verify the emulator checks and both roles in a browser, then follow the [Pages release checks](VERCEL.md#github-pages-trial). Publish the matching rules before the account-enabled build. No Week 1 migration is needed.
