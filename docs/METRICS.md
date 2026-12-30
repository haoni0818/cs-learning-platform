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

- Server: `CS_METRICS_ENABLED=1` enables ingest; unset/`0` records nothing.
  `CS_METRICS_STORE=/path/counters.json` persists counters (otherwise
  in-memory only, lost on restart).
- Client: `window.CS_METRICS_ENABLED === true` enables sending; default off
  on both the school and public surfaces.
- Retention: keep weekly counters for at most 13 months (one school year
  plus comparison term), then delete. Counters contain no personal data,
  but the limit keeps the purpose bounded.
- Who can see it: teachers (dashboard endpoint) and whoever holds the
  counters file on the school server. Students never see class metrics.
- Export: copy the counters JSON or use `--json`. Deletion: delete the
  counters file and restart (or unset `CS_METRICS_ENABLED` to stop
  collection immediately; the dashboard is read-only).

## Before enabling for real students

1. Teacher/school privacy review of this document and the event list.
2. Confirm the active-student headcount source for snapshots.
3. Decide the baseline week and redesign week.
4. Confirm proxy/server logs do not retain request bodies for
   `/v1/metrics/events` (bodies are anonymous, but keep the habit).
