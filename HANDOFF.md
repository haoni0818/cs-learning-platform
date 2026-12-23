# Continue development on another computer

The source and its history are public. Start with [the contribution guide](CONTRIBUTING.md) for class projects. The 42 paper practice answers and marking rules are visible to everyone. Use synthetic data and keep school records, licensed materials and service credentials out of all public channels.

## Get the code

In GitHub Desktop, sign in to the same GitHub account and choose **File → Clone Repository**. Select `cs-learning-platform` and switch to `main`. Alternatively, run the following commands.

```shell
git clone https://github.com/haoni0818/cs-learning-platform.git
cd cs-learning-platform
```

Open the cloned directory in Codex. A suggested brief for the next session is below.

> Continue the v0.96 public trial and the separate v0.65 school service from the existing source. Read HANDOFF.md first. Work in parallel where useful. Focus on the student experience and a simple mobile layout with one clear next action. Use synthetic data and start home_preview.py for school previews. Check Today, both chapter paths, flashcards, the mistake book and Class practice. Keep checks focused and avoid repeated full suites or load tests. Keep school identity approval and IT deployment in place. Keep real student data private. Only publish reviewed code and public assets to the existing GitHub repository and Pages site under the project owner’s instructions. Keep new hosting and paid APIs disabled.

## Week 1 public trial · v0.96

[Homework](https://haoni0818.github.io/cs-learning-platform/?v=96#homework) · [Teacher sign in](https://haoni0818.github.io/cs-learning-platform/teacher.html?v=96) · [Mistakes](https://haoni0818.github.io/cs-learning-platform/?v=96#mistakes) · [Student and teacher guide](docs/WEEK-01.md)

The release target is the [live class website](https://haoni0818.github.io/cs-learning-platform/). Keep reviewed source on `main` and the matching generated site on `gh-pages`. Follow the [Pages release checks](docs/VERCEL.md#github-pages-trial) on every update, including the unversioned address students have bookmarked. Do not generate separate offline handouts or ZIP files for routine releases.

GitHub Pages serves the static site. The trial uses Firebase Authentication and Firestore Standard in Singapore for seven G11 and two G12 student accounts with random codes and a separate teacher account. Keep the account list, passwords, code-to-name mapping, exports and deployment secrets out of Git. Use a simulated cloud adapter and synthetic records for development.

On first sign-in, copying a local profile needs confirmation. Keep the original and exclude past ratings. Preserve private drafts, version order and the **Submitted to your teacher** server receipt. A guest hands in the latest JSON privately. Keep the assignment and answer checks aligned across the student and teacher views.

## Preview with synthetic data

For a quick look, open the [offline v0.50 walkthrough](docs/ui-preview-v050.html) locally. To exercise the application, install Python 3.13 and choose one of these options from the repository root.

| Environment | Windows command |
| --- | --- |
| Docker Desktop running local Linux containers | `py -3.13 home_preview.py` |
| Installed PostgreSQL and Redis executables | `py -3.13 home_preview.py --local-services` |

On macOS or Linux use `python3.13 home_preview.py` with the same options. The first run may need internet access to download missing Python dependencies or container images. Local mode needs `initdb`, `pg_ctl` and `redis-server` on PATH. Alternatively, supply `--pg-bin` with the PostgreSQL bin directory and `--redis-server` with the Redis executable. The launcher creates fresh temporary instances. Never point it at a school service.

Open [Student](http://127.0.0.1:18050/) or [Teacher](http://127.0.0.1:18050/?view=teacher) on your own computer. If the port is busy, append `--port 18051` and use the printed URL. Add `--no-browser` to skip automatic opening or `--empty` to skip the example learning history. Stop with **Ctrl+C**. Preview progress is discarded.

The default has four sample questions and one completed Chapter 1 group with reviews in different states. All home previews use synthetic identities. They run without external models, voice or a marking worker. Anyone using the computer can switch roles. Keep them on loopback and off shared computers.

### Try the full homework flow

On an authorised machine with the approved local question bank, run the command below. Add `--local-services` if using local PostgreSQL and Redis binaries. The launcher verifies the catalog before creating the fictional class.

```powershell
py -3.13 home_preview.py --port 18093 --catalog "<approved-directory>/catalog.sqlite3" --class-examples --homework-examples
```

1. Open [Today](http://127.0.0.1:18093/#today). Start the Chapter 1 question, type an answer and wait for **Draft saved**. Return to Today. Open **New feedback** for the Chapter 2 question, then expand **Try a quick check**. The sample targets the wireless network card in part (c). Choose an answer and open **Rate & discuss** before checking it. Back closes the discussion and keeps your choice. Check it and compare your practice result with the unchanged teacher mark. Back again returns to Today.
2. In [Homework](http://127.0.0.1:18093/#tasks), choose **View submission** on the 2021/11 Paper 11 Q7 example. Open a private [teacher tab](http://127.0.0.1:18093/?view=teacher#marking) and start a draft. In the student tab, choose **Edit submission** and **Update submission**. The teacher can check the updated answer and publish without losing the draft. The student sees a new feedback link.
3. Select the small flag by the marks on any paper question. Open **Papers → Flagged**. Remove the flag and confirm that the question and any unsent answer stay on screen.
4. In [Class insights](http://127.0.0.1:18093/?view=teacher#insights) choose **Assign work**. Filter by chapter, inspect the paper and select the synthetic class. A student already assigned the same open question cannot receive it twice. Only the disposable local preview includes these sample records.

### Full bank and class park

On an authorised computer with the [approved private bank](QUESTION_BANK.md#authorised-home-preview), substitute the actual path and run the following from the repository root. Add `--local-services` for installed binaries. Omit `--catalog` and its path for sample mode.

```powershell
py -3.13 home_preview.py --port 18057 --catalog "<approved-directory>/catalog.sqlite3"
```

The launcher verifies the release and imports it into a fresh temporary database. The approved catalogue and its adjacent files remain read-only. Full-bank mode starts with a fresh profile unless you explicitly request examples. Git does not supply the papers, grading evidence, lossless WebP cache or positional reading file.

1. Start at [Today](http://127.0.0.1:18057/#today) or [Chapter 1](http://127.0.0.1:18057/#chapter1). Use the port printed by your launcher if it differs from the example. Choose **Community → More → Class park** (**Feed → More → Class park** on mobile) or **Visit our class park** in Chapter 1 to view the [shared scene](http://127.0.0.1:18057/park). Pass six sets of four and the six-question challenge to place one object or submit one short English idea.
2. Open [teacher review](http://127.0.0.1:18057/park?view=teacher) in another tab. Use fictional briefs and models. A rejected idea frees the chapter reward. Hiding an exhibit frees its display slot and keeps the reward spent. Nothing is sent automatically to a generation service.
3. To try a local GLB independently, run `py -3.13 docs/park_preview.py` and open [the standalone sandbox](http://127.0.0.1:18056/). Its seven simulated seats have no account or progress connection to the integrated preview.

Port 18055 is also used for bank development. Port 18086 belongs to the original machine’s separate personal workspace. Leave that service and its records untouched. See [project status](PROJECT_STATUS.md) for priorities. The school release excludes the preview routes and temporary park tables.

## Where to resume

- **v0.96 public trial** connects G11 Chapter 1 [Class practice](https://haoni0818.github.io/cs-learning-platform/?v=96#studio/feed), author revisions and the teacher review queue. Recheck approval on opening a class question. Keep private wording out of URLs, browser storage and progress. No Firestore rule changes.
- **v0.95 public trial** adds [Daily goals for teachers](docs/VERCEL.md#daily-goals-for-teachers). Preserve student-only access to progress. Never backfill guest practice or treat an absent report as a missed day. For the G12 Class review, use only the latest returned work and exclude students awaiting a new mark. Only public skill IDs belong in projection links.
- **v0.94 public trial** connects both goal completion screens to the daily corrections dialog. Keep the original score and review calendar intact. [Practice feedback](docs/VERCEL.md#practice-feedback) covers all G12 choice prompts. Preserve option text mappings when revising feedback. Keep quick checks separate from lesson records.
- **v0.93 public trial** uses one [Homework link](https://haoni0818.github.io/cs-learning-platform/?v=96#homework) for both grades. Keep assignment access tied to class membership while students change practice chapters. Today separates the latest receipt from unsubmitted edits. The teacher roster counts only the latest version per student and checks for new work while idle. Keep marking and reading views stable.
- **v0.92 public trial** shares [one optional review](docs/VERCEL.md#optional-review) between Today and Your week. Keep due flashcards scoped to the selected course and recheck paused queues against current ratings.
- **v0.91 public trial** adds [Explain it](docs/VERCEL.md#explain-it) for all 27 Chapter 2 skills. Store only self-checks in progress. Immediate practice uses a fresh variant and Mistakes keeps the original, including G11 follow-ups for teacher-selected skills.
- **v0.90 public trial** adds [24 short answer examples](docs/VERCEL.md#short-answer-practice) to the class site. The submitted answer and the practice form stay separate. Stable example indices identify the last result per example in local profiles and synced progress. Preserve order when updating the sets. The shared mistake count combines quick retries with the current course’s existing sources.
- **v0.89 public trial** adds [G12 answer recovery and private marking drafts](docs/VERCEL.md#g12). Session copies are scoped to the signed-in learner, site and assignment. Marking drafts are separate teacher documents. Returning all six marks consumes the matching draft atomically. Keep learner and teacher copies separate in all reports. Class cards rated Again join Mistakes only while published.
- **v0.88 public trial** adds [teacher review and a G12 class deck](docs/VERCEL.md#paper-3-class-flashcards). Keep the manifest and PR revision aligned. The teacher selects cards to share. The teacher pack and exported notes belong outside git. Deploy the matching Firestore rules before the new Pages build.
- **v0.87 public trial** brings optional [logic and assembly checks](docs/VERCEL.md#checking-logic-and-assembly) to G12 homework Q3–6. Keep the checker independent of draft sync and marks. The footer credits the [Paper 3 card submission](https://github.com/haoni0818/cs-learning-platform/pull/1). Its proposed cards remain under review.
- **v0.86 public trial** shares [Python check feedback](docs/VERCEL.md#checking-python) between Paper 4 and G12 homework. The worker captures bounded comparisons from the published checks. Six tasks have stronger boundary cases. The build pins the runner URL to its content and the live verifier checks it. Existing best scores, submissions and teacher marks are unchanged.
- **v0.85 public trial** adds three programming topics to G12 Practice and Flashcards. Original question IDs, schedules and accounts are unchanged. For the seven days after the latest marked submission, Daily three can use one related example without replacing due reviews. [Scheduling and privacy](docs/VERCEL.md#g12-daily-review)
- **v0.84 public trial** links G12 feedback, Mistakes and resubmission. Teacher notes are optional per question. Reusing unchanged marks requires an explicit teacher action. Today and Mistakes share a short-lived score summary without downloading submitted code or draft text. Deploy the matching rules first. Verify that a new unmarked receipt never inherits old marks.
- **v0.83 public trial** adds [G12 homework](docs/VERCEL.md#g12). It uses course membership, a separate private draft and up to ten immutable submissions. Test with synthetic answers. Keep student codes and the teacher key outside the public build. G11 original paper access remains frozen. Today now offers optional corrections inside the completed daily goal.
- **v0.82 public trial** guides students through a returned paper one answer at a time. The draft determines revision progress. Editing, practice and scoring are separate. Test reload, non-consecutive gaps, switching from phone to desktop width, practice handoff and explicit submission with a mock class. Keep the Today shortcut in memory only.
- **v0.81 public trial** adds [marking by question](docs/WEEK-01.md#mark-one-question-across-the-class). Keep temporary labels separate from account identities. Both views share one draft per receipt. The local helper screens up to seven answers to the same question and sends each approved answer separately. Preserve single-paper review and individual release. Use synthetic submissions to check stale receipts, switching views, mixed save outcomes and sign-out.
- **v0.80 public trial** compares student revisions with earlier submissions. The teacher can reuse marks for identical answers and request AI review of changed answers. Test source corrections and account changes with synthetic receipts. Only learners see their independent Daily three checks. Keep the next lesson above optional feedback and authoring.
- **v0.79 public trial** links teacher-selected skills to targeted practice, the Chapter 1 daily plan and anonymous class examples. The optional Windows marking launcher reuses the teacher page and account. Validate it with synthetic data. Preserve the local confirmation gate, never send real records for development, and keep protected files out of source control and Pages.
- **v0.78 public trial** adds version-specific teacher drafts, confirmed returns and related practice for the eight original questions. Student summaries use masked reads. The teacher sends marks explicitly. Keep draft and returned marks out of downloads and public files.
- **v0.77 public trial** opens full G11 papers for the approved class, with separate submission history and teacher review. Never put original questions or membership details in the checkout. The [G12 course](https://haoni0818.github.io/cs-learning-platform/?v=96#g12) has Paper 3 daily review and Paper 4 local Python checks. Keep code out of the shared profile. See [release notes](docs/VERCEL.md#private-paper-homework).
- **v0.76 public trial** adds [Chapter 2](https://haoni0818.github.io/cs-learning-platform/?v=96#chapter-2) to the daily goals, flashcards, practice and shared challenges. Keep both chapters’ existing activity IDs stable. Check the chapter switch with an unfinished Daily three and keep Week 1 homework on Chapter 1. See [Chapter selection](docs/VERCEL.md#chapter-selection).
- **v0.75 public trial** adds inline coaching for Chapter 1. Keep the order of practice items in sync with the feedback index. A pattern is a possible explanation, never a claim about the student’s method. See [feedback and privacy](docs/VERCEL.md#practice-feedback).
- **v0.74 public trial** adds Question Studio and optional password changes. Keep the order of the 370 Chapter 1 items and the six builder tools stable. Preserve original marking when rewriting. All required conditions belong in the question, including the channel count for audio calculations. The class release needs the matching Firestore rules in deploy/firebase. See [operations](docs/VERCEL.md#question-studio).
- **v0.73 public trial** adds four guided labs, two free play studios and shareable settings. Keep lab IDs 0 through 3 stable. Use generated scenes and audio. Only the final check enters Mistakes.
- **v0.72 public trial** adds two optional Chapter 1 activities in Practice. Keep the 18 case positions in each bank stable for links, saved work and retries. The examples are authored and use no student responses or live AI.
- **v0.71 public trial** adds an isolated public class board, 32 warm-ups, targeted feedback after submission and a suggested teaching point. Keep the teacher dashboard off the projector. Warm-up links contain only fixed public item IDs.
- **v0.70 public trial** brings Saved and a seven-day summary to the hosted classroom. Daily rounds now distinguish known hint use from unavailable historical data. Verify the deployed assets with scripts/verify_class_pages.py.
- **v0.69 public trial** adds optional friend challenges using fixed question and hint IDs. Keep version 1 IDs stable. A correct scheduled review with a hint keeps the current stage and schedules a new question tomorrow. Older records retain their dates without gaining unverified independent passes.
- **v0.68 public trial** adds three unlockable home scenes and a shortcut to practise the remaining skills in one topic. The new artwork is included in the Pages allowlist and the single-file handout.
- **v0.67 public trial** introduces the optional guided first lesson, a two-goal week view and in-place corrections. Daily practice and rated cards both count towards the streak.
- **v0.66 public trial** adds account sync, teacher collection, optional quiz feedback and next-day homework review. School service v0.65 stays on schema 34.
- **v0.65** adds [Week 1](docs/WEEK-01.md) and separate concept recall. The first local profile continues earlier guest records on the same origin and path. Follow the [public build instructions](docs/VERCEL.md) and [school release checks](deploy/README.md#v065-release-checks).
- **v0.64** adds [private review rounds](docs/PROGRESS.md#reviewing-flags) and resumes saved required work on Today. The gateway adds one student GET route. Schema 34 is unchanged. The v0.64 project site used 14 generated files on the dedicated `gh-pages` branch. The site has no school API. Updating `main` alone does not republish this branch.
- **v0.63** adds [submission edits](docs/PROGRESS.md#editing-a-submission), [private question flags](docs/PROGRESS.md#flagging-a-question) and [delayed homework review](docs/PROGRESS.md#returning-to-a-homework-skill). Use the [schema 34 upgrade and recovery instructions](deploy/README.md#v063-release-checks). A loopback preview works only on the computer running it. Starting a fresh preview creates new synthetic accounts.
- **v0.62** adds [optional practice](docs/PROGRESS.md#practising-after-feedback) under a published teacher mark. Review the current outcome in **Class insights → Follow-ups**. Reissuing a mark starts a fresh revision. Check the [school upgrade and recovery steps](deploy/README.md#v062-release-checks) before migrating to schema 33. Keep saved question keys and their generators stable across releases.
- **v0.61** links [teacher assignment](docs/PROGRESS.md#assigning-an-exam-question) with a student’s [new feedback](docs/PROGRESS.md#reading-teacher-feedback). Check for a stable cursor when a mark arrives during a different question. A comment-only revision should notify the learner again. See the [schema 32 release checks](deploy/README.md#v061-release-checks).
- **v0.60** adds [private homework drafts](docs/PROGRESS.md#private-homework-drafts). Assign a Chapter 1 or 2 exam question to a synthetic learner. Open it from Today, enter an indented answer and wait for Draft saved. Reopen from Homework, compare edits in two tabs, submit once and reload the receipt. Verify that the teacher sees only the final submission and the original screen is still available via Back. See the [release checks](deploy/README.md#v060-release-checks). A draft row blocks schema rollback even after its text has been cleared.
- **v0.59** focuses on [Today and homework](docs/PROGRESS.md#today-and-homework), the first two chapters and discussion after a mark. Keep the daily check-in and teacher tasks visible. Keep independent practice folded until the learner opens it. Check a phone and desktop with and without homework. Verify Back, reload and the saved scroll position when opening a discussion over feedback. Use the authorised full catalog for original scans. A fresh profile has no graded work. See the [school release checks](deploy/README.md#v059-release-checks) for the schema 30 upgrade and rollback conditions.

- **v0.49** ran on the original computer. Its mobile home prioritised Chapter 1 and its flashcard results focused on retrying forgotten cards. The [v0.49 walkthrough](docs/ui-preview-v049.html) is retained for comparison.
- **v0.50** adds a return to unfinished past-paper corrections. Once corrected, the next day’s review uses a fresh, locally authored problem. Further successes schedule reviews after three and seven days. Dates follow Shanghai time. These reviews leave grades and XP unchanged. Teacher tasks and work already in progress keep priority.
- **v0.58** adds [Chapter 2](docs/PROGRESS.md#chapter-2-communication). Run `py -3.13 home_preview.py --class-examples --port 18081` and open [the path](http://127.0.0.1:18081/#chapter2). Check a missed step, reload, correct it and compare the [notebook](http://127.0.0.1:18081/#recall) with the [teacher view](http://127.0.0.1:18081/?view=teacher#chapter-class). The network course uses separate receipts. Preserve version 1 questions, the shuffle and skill order for replay. Follow the [schema 29 upgrade](deploy/README.md#v058-release-checks) and [recovery instructions](deploy/README.md#roll-back-from-v058) before using school records.
- **v0.57** adds [Chapter 1 quick review](docs/PROGRESS.md#chapter-1-quick-review) and mobile daily goals. Run `py -3.13 home_preview.py --class-examples --daily-examples --port 18077`, then open [Today](http://127.0.0.1:18077/#today). Answer one review, reload and check the remaining count. Finish the round and reopen [the recap](http://127.0.0.1:18077/#quick-review). Check the [v0.57 release steps](deploy/README.md#v057-release-checks) before deployment. Schema 28 and grants remain unchanged.
- **v0.56** adds [Class warm-up](docs/PROGRESS.md#class-warm-up) and an optional offline question library. For the sample class, run `py -3.13 home_preview.py --class-examples --daily-examples --port 18074` and open [the teacher view](http://127.0.0.1:18074/?view=teacher#daily-review) and [Daily three](http://127.0.0.1:18074/#daily) in separate windows. A new answer updates the teacher’s open report. Check the [v0.56 release steps](deploy/README.md#v056-release-checks) before deployment. Schema 28 and grants remain unchanged.
- **v0.55** adds [Daily three history](docs/PROGRESS.md#daily-three-history) for school accounts. Check a day with no passes, a corrected question and a first try in the same week. Look in `daily_history.py` and `web/school-ui/daily-history.js`. Schema 28 and grants stay the same. Update the gateway and run the [release checks](deploy/README.md#v055-release-checks). The guest edition still has its own seven-day recap on the current device.
- **v0.54** keeps schema 28. Review the [release checklist](deploy/README.md) before changing the service. New short review variants use the Daily three generator flag. Older receipts retain the old builder. A rollback after new writes needs compatible readers or a tested recovery plan. A [guest-only offline export](docs/VERCEL.md) works without a Vercel account.
- **v0.53** adds independent questions for corrected Chapter 1 skills. See [Progress](docs/PROGRESS.md#independent-checks) and [the student service](deploy/STUDENT-HOST.md). Keep [the public build](docs/VERCEL.md) separate from all school services. Deploy only the dedicated guest export to a public site.
- **v0.52** keeps schema 27. Check [My progress](docs/PROGRESS.md) after a corrected skill or a timed practice review. The default four-question home preview includes sample Chapter 1 receipts. Adding an approved full bank starts a clean student profile.
- **v0.51** adds timed papers with optional marking and a weekly class challenge based on Helpful votes. A phone and desktop can share saved progress. The standalone study sample is a static reading page.
- Check the live mobile and desktop layouts and a clean Docker start. In an authorised school staging environment with the full bank, check all six sets of four Chapter 1 past-paper parts, retries, next-day review and cross-device continuation. School deployment is pending. The student proxy preflight expects **82 allowed method and path pairs and 82 denial checks**.
- Start with `web/school.html`, `web/school.js` and `web/school-ui/`. Look in `study-plan.js` and `lesson-path.js` for Today, `recall.js` for mistakes and `paper-drill.js` for past-paper practice. The API starts in `production_api.py`. Recommendations and reviews use `student_path.py`, `recall.py`, `paper_practice.py` and `paper_variants.py`. See `timed_paper.py`, `timed_marking.py` and `class_quest.py` for the new routes. The database schema is **28**.

## Switch machines safely

Before editing a clean checkout, run `git pull --ff-only`. When finished, stage only the intended files, review `git diff --cached`, commit and push. Pull again on the other computer. Git only transfers committed files that have been pushed. Chat history, local services and uncommitted edits stay on the original machine.

Keep names, marks, submissions, accounts, paper banks, scans, official grading files, credentials, databases and runtime reports outside Git. Some historical report links only work on the original machine. Never import preview records into school systems.

## Release boundary

The proposed pilot covers seven approved G11 students and their teacher. Ordinary study has no seat limit. The private voice service allows five simultaneous calls across all workers. The school must approve each identity, account mapping, off-site HTTPS access and content controls. Invitations and teacher credentials alone cannot grant school approval. Submit stable releases to IT for review and deployment. Pushing to GitHub does not deploy the application. See the [school IT handover](SCHOOL-IT.md).
