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
| `delayed_check_result` | `lag` (`next_day`/`day_7`/`later`), `outcome` |
| `return_after_gap` | `gap_bucket`, `returned` |
| `due_backlog_snapshot` | class `backlog_median`, `active_students` headcount |

Never collected: student identity or IDs, names, answers, question IDs or
content, scores, device/session identifiers, timestamps finer than a day,
free text. Private practice therefore cannot surface as personal-level data
on the teacher side — there is no personal-level data to surface.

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
