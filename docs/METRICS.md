# P0 metrics and acceptance dashboard (privacy-restrained)

Purpose: prove whether the P0 changes help, using class-level trends and
funnels. No personal ranking, ever. **Collection is off by default and must
stay off until the teacher/school privacy review approves it.**

North star: **weekly delayed independent wins per active student** — skills
previously missed / hinted / corrected that are later answered correctly
first try, without hints, on a new question at least a day later. The 7-day
success rate is the quality guardrail. DAU, question volume, XP and streak
are deliberately not success metrics.

## What is collected

Only these anonymous events, each with a calendar day and the listed
enum/count/bucket fields (`metrics.py` is the allowlist; anything else is
rejected with 422, not stripped):

| Event | Fields |
|---|---|
| `today_view` | — |
| `primary_task_click` | `task_type` enum |
| `first_action` | `seconds` since Today view (stored only as a bucket) |
| `daily_complete` | `first_try_correct` count |
| `feedback_open`, `correction_start`, `correction_complete` | — |
| `delayed_check_result` | `lag` (`next_week`/`later`), `outcome` |
| `return_after_gap` | `gap_bucket`, `returned` |
| `due_backlog_snapshot` | class `backlog_median`, `active_students` headcount |

Never collected: student identity or IDs, names, answers, question IDs or
content, scores, device/session identifiers, timestamps finer than a day,
free text. Private practice therefore cannot surface as personal-level data
on the teacher side — there is no personal-level data to surface.

## Call sites (wiring)

Wired on both surfaces; every call is a no-op while collection is off.

| Event | School surface | Public (guest) surface |
|---|---|---|
| `today_view` | `TodayTask.render` (shared module), once per page load | same shared module |
| `primary_task_click` | main-task CTA in `TodayTask.render`; kind mapped to the `task_type` enum (`followup`→`correction`, `verification`→`delayed_check`, `cards`→`flashcards`, `explore`→`other`) | same |
| `first_action` | first main-task or "After that" click after the Today render | same |
| `daily_complete` | `daily.js`, on the answer that finishes the Daily (reopening a finished Daily does not recount) | `study.js`, when today first becomes complete |
| `feedback_open` | expanding the teacher-feedback check (`feedback-check.js`), once per feedback item | opening the Daily recap dialog |
| `correction_start` | first feedback-check submit per item | first retry submit per recap open |
| `correction_complete` | feedback check passed | first successful retry per recap open |
| `delayed_check_result` | scheduled recall check answered (`recall.js`); weeks since last pass/correction anchor | scheduled review answered (`study.js`); weeks since prior review day |

`delayed_check_result` definition (natural-week rhythm, trial operation):
independent checks fall due in the calendar week after the correction
(Mon–Sun, Asia/Shanghai), not on a 1/3/7-day count. Only an unhinted
answer in a later calendar week than the correction/last pass counts —
hinted or same-week answers are never sent. Lag buckets: `next_week`
(the following week; a check deferred over a school holiday and answered
in the first week back still counts here), `later` (further out). School
holidays (configurable in `recall.py` / guest recall modules; currently
2027-02-05–2027-02-13 Spring Festival break): nothing falls due during
the break, a due date inside it moves to the first Monday after
(2027-02-15), nothing counts as overdue, and the weekly goal shrinks by
the holiday days in that week.

Teacher verification queue (school surface, Class insights →
Verification): `GET /v1/teacher/verification-queue` derives each
student's check states from the same recall schedule the student sees —
`failed` (latest check wrong) and `overdue` (undone past its due week)
are the only states shown open; `due`, `scheduled` and `passed` stay
folded. Rows carry only the opaque roster view, a topic/skill label,
state, stage and due/last-check dates — no answers, prompts or learner
ids, no ranking, and no new collection (metrics stay off by default).
Parity debt: the class (Firebase) teacher dashboard has no per-student
verification source — guest/class recall state is device-local and topic
shares are anonymous by design — so the queue is school-surface only
until a class-level sharing decision is made.

The school **Class insights → Aggregate** tab (`#aggregate`) uses the
teacher’s verification queue filtered to the current roster. It shows
current check states only. The tab makes no request for weekly counters,
which lack distinct student counts for these measures. Collection remains
off by default.

- Passes per student this week counts current passes dated since Monday
  divided by distinct students with a passed or failed result in that
  period. Dates use the queue’s Shanghai calendar day.
- Current pass rate divides passed checks by all passed and failed checks.
- Open checks counts entries marked failed, overdue or due. A scheduled
  entry is excluded until it is due. The median includes the whole roster,
  including students with zero open checks.

Each figure requires at least five distinct students in its group.
Both open figures stay hidden when one to four students have open checks.
For zero open checks the minimum applies to students represented in the
queue, or to the roster if the queue is empty. A valid empty queue can
establish zero open checks. An unavailable queue offers a retry. Neither
case supplies a pass rate. Suppressed values and group sizes are dropped.

Not wired yet: `return_after_gap` and
`due_backlog_snapshot` need a server-side/class-level source decision
(lag definition, gap definition, headcount source) before any client
call site is added. The correction-funnel definitions above are an
aggregate approximation (starts/opens per week, not per student) and
should be confirmed in the privacy review before enabling.

## Teacher time (marking-time metering, Phase 1)

Purpose: answer "does this save teacher time?" with aggregate evidence,
not impressions. **Collection is off by default** (same switches as
above) and must stay off until Aaron and the teacher/school privacy
review approve the definition below. Nothing measures or sends today:
the event, aggregation and teacher-authenticated ingest exist, but
`review.js` has no timing call site yet.

### What is timed

One event per published mark + feedback for one submission in the
marking queue (`PUT /v1/teacher/reviews/{attempt_id}` succeeding):

| Field | Values |
|---|---|
| `mode` | `ai_assisted` (an AI draft mark/feedback was shown for review) or `teacher_only` (marked from the mark scheme, incl. no-AI-consent submissions) |
| `seconds` | active marking duration, stored only as a bucket: `0-30s`, `30-60s`, `1-2m`, `2-5m`, `5-10m`, `10-30m` |

Proposed start/stop definition for the future `review.js` wiring
(**待 Aaron 确认**): start when a submission is first opened in the
queue; accumulate only while its card is the selected, visible one;
stop on successful publish. Discard (send nothing) when the teacher
abandons the submission, the answer changes under them (409), or
accumulated time exceeds 30 minutes — that is an interruption, not
marking. Idle handling (e.g. pausing after 2 minutes without input or
focus) is part of the same decision; without it, durations overstate
marking time and only week-to-week comparisons under the same
definition are meaningful.

Not timed: browsing the queue or verification list, lesson
preparation, feedback-check follow-up, or any student-side activity.
Those need their own definitions before anyone measures them.

### Aggregation, suppression, no ranking

- Events fold immediately into the same weekly counters as everything
  else (`teacher_time:<mode>:<bucket>`); raw events and raw seconds are
  never stored. `metrics.aggregate_teacher_time()` is the pure,
  testable definition; the dashboard row carries it as `teacher_time`.
- Per ISO week, overall and by `mode`: sample count, median duration
  bucket, approximate minutes per submission and approximate total
  minutes. Totals/means use bucket midpoints, so they are estimates —
  quote them as "about X minutes per submission", never as exact.
- **Small-sample suppression is stricter than the student metrics:**
  below 10 submissions in a week (overall or per mode) every figure,
  including the sample count, is suppressed. A small week can be one
  teacher's work. If either mode has fewer than 10 samples, both mode
  summaries stay hidden so the total cannot reveal the smaller group
  by subtraction. The threshold is a proposal for the privacy review.
- No teacher, student, class or question identifier is accepted (the
  validator rejects them, like every other event), so **there is no
  per-teacher figure and no ranking to produce**. There is also no
  per-class split within a tenant. The authenticated tenant determines
  which roster's counters a teacher can access. A client cannot choose
  the roster. Keep collection off if one tenant spans classes with
  separate access permissions.
- Honest limit: in a one-teacher subject the weekly aggregate *is*
  that teacher's marking time, however it is labelled. This data is
  for judging whether the workflow saves time, agreed with the
  teacher — never for appraisal or comparison between teachers.

### Transport and retention

- Teacher events use `POST /v1/teacher/metrics/teacher-time`
  (teacher-authenticated, so students cannot spoof them; identity
  authorises only and is never stored). They are deliberately **not**
  in the student event allowlist. The client helper is
  `CSMetrics.teacherReviewTime(mode, seconds)` in
  `web/school-ui/metrics.js`, behind the same default-off
  `window.CS_METRICS_ENABLED` switch.
- Retention follows the counters rule below: at most 13 months, then
  delete the counters file. Same audience: teachers via
  `GET /v1/teacher/metrics`, plus whoever holds the counters file.

### Reading the result honestly

Compare like with like: minutes per submission by mode across weeks
with a similar mix of question types and class sizes, ideally a
baseline week before a workflow change and the same measure after.
`ai_assisted` submissions may differ systematically from
`teacher_only` ones (consent, difficulty), so a mode gap alone does
not prove the AI draft caused the saving.

### 待 Aaron / 隐私评审确认 (before any enabling)

1. Start/stop/idle definition above, and whether timing starts on
   opening a submission or on first edit.
2. The 10-submission suppression threshold and who may see the weekly
   aggregate in a one-teacher subject.
3. Whether a per-class split is ever wanted, given the identification
   risk, or weekly school-level only is the permanent grain.
4. Baseline week for the before/after comparison, and which workflow
   change the first comparison is about.
5. Confirm server/proxy logs do not retain request bodies for
   `/v1/teacher/metrics/teacher-time` (bodies carry no identity, but
   keep the habit).

## How it is stored and shown

- Events are folded immediately into **weekly aggregate counters**; raw
  events are not stored anywhere. The counters JSON (`CS_METRICS_STORE` on
  the school server) is the only state.
- Ratios whose denominator is under 3 are suppressed (`null`), continuing
  the existing small-sample rule.
- Funnel ratios are aggregate weekly ratios (e.g. correction starts ÷
  feedback opens), not per-student linkage. That is the privacy trade-off.
- Teachers read `GET /v1/teacher/metrics` (optional
  `?redesign_week=2027-W03` labels baseline vs post-redesign weeks) or run
  `python3 scripts/metrics_report.py COUNTERS.json`.
- Baseline: run one week with collection on before P0-5/7/8 reach students
  (or backfill from existing records), then set the redesign week so the
  dashboard shows the before/after line.

## Switches, retention, export, deletion

- `CS_METRICS_ENABLED=1` enables recording and reports on the server.
  When disabled the report returns no weeks and no events are recorded.
  `CS_METRICS_STORE=/path/counters.json` places separate files under
  `/path/counters.json.d/`. Each filename is a SHA-256 digest of the
  authenticated tenant key. Limit access to that directory. Existing
  unscoped files stay untouched and are never imported automatically.
  Without a path, each tenant has in-memory counters until restart.
  Both stores assume a single server process.
- Client: `window.CS_METRICS_ENABLED === true` enables sending; default off
  on both the school and public surfaces.
- Retention: keep weekly counters for at most 13 months (one school year
  plus comparison term), then delete. Counters contain no personal data,
  but the limit keeps the purpose bounded.
- Who can see it: teachers (dashboard endpoint) and whoever holds the
  counters file on the school server. Students never see class metrics.
- Export the selected tenant's counters file or use `--json`. To delete
  its data, stop the process, remove that file and restart. Disabling
  collection preserves existing files.

## Before enabling for real students

1. Teacher/school privacy review of this document and the event list.
2. Confirm the active-student headcount source for snapshots.
3. Decide the baseline week and redesign week.
4. Confirm proxy/server logs do not retain request bodies for
   `/v1/metrics/events` (bodies are anonymous, but keep the habit).
