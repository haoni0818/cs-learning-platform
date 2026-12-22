# CS Learning Platform · Project status

**v0.55 development · schema 28 · school rollout pending.** Continue from this private checkout. Start with the Chapter 1 student journey and the teacher’s view of the same work. Run design work and school preparation in parallel.

Use [the public practice build](docs/VERCEL.md) for guest practice only. Deliver the [private school service](deploy/STUDENT-HOST.md) through IT. No school account or assessment data is connected to the public site.

## Open the right preview

These links work only on the computer running each local service. Keep every preview on loopback. Anyone at the home preview can switch roles. Progress is disposable.

| Local entry | Scope |
| --- | --- |
| [Study history](http://127.0.0.1:18072/#records) · [Daily three history](http://127.0.0.1:18072/#daily-history) | v0.55 one-off local session with synthetic practice on ten dates. See unfinished steps, first tries, corrections and earlier versions. A standard home preview starts without this custom sequence. |
| [Full catalog](http://127.0.0.1:18073/#today) | v0.55 local preview with 970 authorised questions and 970 verified images. Disposable learner history. The bank stays on this machine. |
| [Teacher follow-up](http://127.0.0.1:18063/?view=teacher#chapter-class) · [Today](http://127.0.0.1:18063/#today) · [Progress](http://127.0.0.1:18063/#progress) | v0.53 simulated class. Use `--port 18063 --class-examples` with the sample bank. Send a question on Storage units, then switch to the student. |
| [Full local practice](http://127.0.0.1:18064/#today) | v0.53 with an approved private catalog. Use `--port 18064 --class-examples` and the local catalog flag. Practice starts with a fresh profile. |
| [My progress](http://127.0.0.1:18061/#progress) · [Today](http://127.0.0.1:18061/#today) · [Community](http://127.0.0.1:18061/#community) | v0.52 full local bank, empty practice history. Run the home preview with `--port 18061 --class-examples` and the approved bank below. |
| [Practice example](http://127.0.0.1:18062/#progress) | v0.52 simulated progress. Run the home preview with `--port 18062 --class-examples` and no bank. Open Number systems to see a completed set with one first try and three corrections. |
| [Today](http://127.0.0.1:18060/#today) · [Community](http://127.0.0.1:18060/#community) · [Flashcards](http://127.0.0.1:18060/#flashcards) · [Timed practice](http://127.0.0.1:18060/#timed) | v0.51 local preview. Run `py -3.13 home_preview.py --port 18060 --class-examples` with the optional approved bank below. Three synthetic classmates share tips and two have marked a peer's post helpful. No school accounts or paid AI calls. |
| [Personal preview](http://127.0.0.1:18057/) · [Chapter 1](http://127.0.0.1:18057/#chapter1) · [Class park](http://127.0.0.1:18057/park) · [Teacher review](http://127.0.0.1:18057/park?view=teacher) | Integrated pilot. Run `py -3.13 home_preview.py --port 18057`. Synthetic student and teacher roles use temporary PostgreSQL and Redis. The park opens from the chapter map and becomes the main action after all 30 passes. |
| [Today](http://127.0.0.1:18055/#today) · [Daily three](http://127.0.0.1:18055/#daily) · [Teacher](http://127.0.0.1:18055/?view=teacher) | Current development preview with the full approved 9618 bank, synthetic users and shorter daily calculations. Requires private bank files on the authorised computer. |
| [Student](http://127.0.0.1:18050/) · [Teacher](http://127.0.0.1:18050/?view=teacher) | Default home preview. Run `py -3.13 home_preview.py` with Docker or add `--local-services` for installed PostgreSQL and Redis. Four sample questions only. No live AI, marking worker or voice. [Setup and switching computers](HANDOFF.md) · [Offline tour](docs/ui-preview-v050.html) |
| [Standalone park](http://127.0.0.1:18056/) | Run `py -3.13 docs/park_preview.py` to try a local GLB and seven simulated seats. Restart resets the scene. No connection to learning records or the integrated pilot. |
| [Original personal workspace](http://127.0.0.1:18086/) | Separate private service on the original computer. Leave its identities, records and running process untouched. |
| [Appearance studies](http://127.0.0.1:18054/reward-preview.html) | Earlier visual experiments for comparison. The 3D neon experiment is archived. |

For a full-bank preview on 18061, 18060, 18055 or 18057, add `--catalog "<approved-directory>/catalog.sqlite3"` to the home command with your chosen port. Keep the approved snapshot and its [matching supplements](QUESTION_BANK.md#authorised-home-preview) read-only and outside Git. Full-bank mode starts without example progress. Ports alone do not select content.

## Current work

- **My learning** puts the current task first. Flashcards, badges and practice stay here. [Today](http://127.0.0.1:18060/#today) and the [offline study sheet](docs/STUDY_PREVIEW.md) no longer show experimental controls. The prototypes remain outside the web bundle.
- **Community** opens on approved posts from the class. A mark unlocks discussion of that question. Each week, three different readers can light the three lamps by marking peer posts helpful. The totals are anonymous and reflect withdrawals. [Duolingo's feed](https://blog.duolingo.com/core-tabs-redesign/) and [Friends Quests](https://blog.duolingo.com/friends-quests/) informed the simple reaction and shared goal.
- **Timed practice** supports complete Paper 1 and 2 sets, server deadlines, question flags, autosave, resume and a final review. Marking requires an explicit request. Allowed AI practice marking also needs consent and a privacy check. Blank questions count as zero. Pending marks keep the total hidden.
- **Accounts** support sign-in on multiple devices and sign-out per browser. An ordinary login consumes no voice capacity. Live feedback uses a separate event stream.
- [Park example](http://127.0.0.1:18057/park?example=1) shows a locally authored brass orrery. [Park design and pilot](docs/park-src/README.md) cover the chapter gate, private idea review and shared GLB files. [Park Studio](docs/MESHY.md) supports an independently approved, anonymous teacher brief. Paid generation remains unverified.
- **[My progress](docs/PROGRESS.md)** uses a single snapshot to suggest one activity and separate checked practice from card ratings and exam marks. End-of-set results group the actual skills passed first time and after correction. For spaced checks, timed work uses the submission or expiry time even if marking is requested later.
- **Independent checks** let a teacher select corrected skills, send one new question and distinguish waiting, correct and missed responses. A learner can have one pending check. No marks, attendance or XP change.
- **Daily three** lists the skills missed across all question variants from that day. View the exact skill in Mistakes or try another short question. Scheduled and optional reviews skip a matching unanswered teacher question. Prior unrecorded voluntary practice cannot be reconstructed.
- **Guest practice** includes a local mistake book and daily sets that bring due skills back. [The offline build](docs/VERCEL.md) keeps practice useful when a temporary hosting trial expires. Its ratings and practice records have no connection to school accounts.

## Evidence already recorded

- **Practice checks.** Temporary PostgreSQL and API checks covered changed marks, consent withdrawal, repeated attempts, class boundaries, mixed sets and crossing midnight before requesting marks. The phone preview linked a due skill to the correct question and returned to that skill.
- **Local checks.** The approved local snapshot yielded 66 complete timed papers. Temporary databases covered concurrent saves, isolation, consent and teacher review. The 390 px phone layout and desktop flow were checked with synthetic posts. No real AI latency or grading accuracy is implied.
- **Bank verification.** The [release inventory](QUESTION_BANK.md) covers 970 numbered questions with original images and matching mark schemes. Verified breakdowns cover 3,176 parts across 844 questions. The remaining 126 use whole-question marks. The older strict import covers only 52.
- **Exam display.** The [optional display files](QUESTION_BANK.md#optional-display-files) cover all 970 scans with lossless WebP (78.21% fewer image bytes) and 183 written questions with positional paper layouts. Original scans remain available.
- **Park pilot.** Temporary PostgreSQL and Redis checks covered authenticated role boundaries, a concurrent idea and object competing for one reward, teacher rejection, model publication, hiding and cross-class isolation. The pilot has seven exhibition slots. Teacher review stays local and no brief is automatically sent to a model. The school deployment excludes these tables and routes.
- **Marking.** The [970-question workflow check](OPENAI_GRADING.md#verification) used simulated model responses. The separate live diagram check returned the expected 1/2. A de-identified mock evaluation exists. Accuracy on unseen papers remains open.
- **Voice.** The [v0.24 platform retest](VOICE.md#five-session-platform-retest-in-v024) completed five concurrent synthetic English calls. First-audio p95 was 1.588 seconds, the slowest of five. This excludes physical microphones, speakers and school network latency.

## Priorities and acceptance

| Order | In the code or preview | Next work before sign-off |
| --- | --- | --- |
| 1 · Student | [Today](web/school-ui/study-plan.js), Chapter 1, flashcards, quick drills, exam corrections and [mistake review](web/school-ui/recall.js). | Check English phone and desktop flows with one main action per screen. Prioritise assigned and unfinished work. Check Chapter 1 cards after refresh, original scans and zoom, all six sets of four exam parts, automatic feedback, retries and cross-device resume. Preserve old daily questions on replay. Optional practice must leave marks, check-ins, XP and review dates unchanged. |
| 2 · Teacher and records | Class insights, assignments, moderation and [Student Memory exchange](STUDENT_MEMORY_EXCHANGE.md). | Reconcile seven approved G11 histories with the records project via its versioned local handover. Validate UUID mappings, duplicate deliveries and corrections. Leave that session’s working files and original teaching materials untouched. Verify targeted ADT practice and Chapter 1 revision after the Paper 2 mock. |
| 3 · Assessment | [Grading worker](OPENAI_GRADING.md), automatic results and teacher override. | Compare G11 and G12 mock parts against final teacher decisions. Preserve positive marking, mark-scheme evidence, annotated scans and right-margin reasons. Track disagreements, missed evidence, review rate, latency and cost on withheld examples. Keep practice estimates separate from final grades and paper thresholds. |
| 4 · Class participation | Question discussion, reactions, student cards and teacher review. The local park offers a preset object or a teacher-reviewed art idea for completing Chapter 1. | Verify discussion unlocks, reporting and withdrawal. Check the park on phones, review safe model handling and agree school moderation and retention before enabling it. Chapters 2–12 still need verified completion sources. Plan a separate invitation-only class GitHub repo with synthetic issues and reviewed pull requests. |

## Release gates

- **School first.** IT must approve individual identities for seven G11 students and one teacher, map roles and control content. Verify ordinary study access during five simultaneous voice sessions. A sixth voice request is declined until capacity is available. Students need approved HTTPS at school and home. Keep staff access internal or on VPN. Submit reviewed releases to IT. A GitHub push only synchronises code. [IT handover](SCHOOL-IT.md) · [Pilot](deploy/PILOT.md)
- **Data and cost.** Keep identities, work, grades, scans, licensed materials, credentials and runtime reports outside source control. Never send identifiable student data externally. Start on school infrastructure with manual marking and model keys unset. No paid calls, cloud purchases or external uploads. Meshy is optional and awaits explicit approval.
- **Operations.** Stage the [async API, PostgreSQL and Redis](PRODUCTION.md) with the matching worker, web client and bank. Verify role isolation, revocation, [proxy preflight](deploy/internet/README.md), failure recovery, backups, restore and rollback. Use focused checks now. Reserve load tests for release acceptance. [Deployment runbook](deploy/README.md)
- **Later scale.** Keep OpenAI as the requested AI provider. Before enabling it, review consent, permitted context, spend limits, [tutor evaluation](OPENAI_TEXT.md) and agent behaviour under retries or outages. Measure real device latency and learning outcomes separately. **500 online users and 100 live voice sessions** remain longer-term targets beyond the five-voice pilot.
