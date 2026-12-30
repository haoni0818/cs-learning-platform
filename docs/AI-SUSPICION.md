# AI-assistance possibility hints ("Worth a chat", v1)

Purpose: a teacher cannot stop a student asking an AI and pasting the
answer. This feature surfaces *possibility hints with reasons* — "worth a
chat" （值得聊聊） — never a verdict. It is teacher-only: students never see
a hint, no marks are deducted, and nothing happens automatically. The
suggested action is a short conversation or an independent check. That
keeps the final word with the platform's
evidence model (independent work in a later week), not with a heuristic.

**Collection is off by default and must stay off until the
teacher/school privacy review approves it.** Enabling takes three
deliberate steps, all after that review:

1. Load `web/school-ui/ai-suspicion.js` on the school page and wire
   `CSAISuspicion.attach(field, label)` into answer surfaces (not wired
   in v1 — see parity/wiring debt below).
2. Set `window.CS_AI_SUSPICION_ENABLED = true` on that page.
3. Set `CS_AI_SUSPICION_ENABLED=1` on the server (and optionally
   `CS_AI_SUSPICION_STORE=/path/to/store.json`; without it, records live
   in memory only and vanish on restart).

While off: the collector script is not loaded, no listeners exist, the
ingest endpoint records nothing, and the teacher tab shows a
"not switched on" empty state.

## What is collected (feature counts only)

Only these counts, computed on the student's device; anything else is
rejected with 422, not stripped (`ai_suspicion.py` is the allowlist):

| Field | Meaning |
|---|---|
| `answer_chars` | length of the submitted answer |
| `paste_chars`, `paste_events` | pasted length / paste count (content discarded) |
| `duration_s`, `idle_before_input_s` | open→submit seconds; idle before first input |
| `markdown_markers`, `structured_lines`, `ai_phrase_hits` | style-marker counts from the answer text, counted locally |
| `edit_events`, `run_events`, `hint_events` | process counters |
| `label` | one of the fixed surface labels below |

The only accepted labels are `Arrays · Trace`, `Arrays`, `Loops`, `Daily practice`,
`Chapter practice`, `Homework`, `Paper practice` and `Programming`. The browser
uses a fixed same-origin endpoint and checks the session at attachment and
before sending. Turning collection off discards unfinished counts. A new
session requires a new attachment.

The server ignores client claims about full marks and sudden changes in
attainment. Both signals require separate server-side evidence. The global
switches alone do not record consent. Keep the collector disconnected until
the school has reviewed collection, retention and individual withdrawal.

Never collected: answer text, keystroke content, question content,
names, free text, device/session identifiers, timestamps finer than a
day. The record is attributed server-side to the same opaque roster
`view` slot teacher diagnostics already use; clients cannot supply or
spoof it. The ingest response carries no score or level, so a student
learns nothing from submitting.

Weak submissions (score < 2) store **no hint record at all**. Their
feature counts still join the student's rolling baseline (last 30
samples) so calibration reflects their normal way of working. Records
and baselines are pruned after 90 days (`RETENTION_DAYS` — exact period
is a privacy-review decision). Deleting the store file deletes the data.

## Scoring (`ai_suspicion.score`)

Points per signal family; bands: 0–1 not shown/stored, 2–3 low,
4–5 medium, 6+ high possibility.

| Family | Points | Trigger sketch |
|---|---|---|
| Paste | 1–2 | ≥80 chars & ≥60% of answer (1); ≥200 & ≥80% (2); long idle then paste upgrades 1→2 |
| Speed | 1–2 | ≥200 *typed* chars (pasted text excluded) at ≥600 chars/min incl. thinking (1), ≥900 (2) |
| Style | 1–2 | markdown ≥3, structured lines ≥4, stock AI phrasing ≥2 hits; capped 2, or 1 without baseline |
| Ability jump | 1 or 3 | server-side only: sudden jump (1); full marks unsupported by recent independent work / failed delayed check (3) |
| Process missing | 1 | long answer, first-try full marks, no edits/runs/hints |

False-alarm guards (misses preferred over false alarms):

- No single family can reach medium (max 3 < 4): one odd signal alone
  never raises a serious hint.
- Personal baseline calibration (≥5 past samples): habitual pasters,
  fast typists and habitual markdown writers are compared with
  themselves — paste/style points are dropped and speed thresholds rise
  when the behaviour matches the student's own history.
- Without a baseline the level is capped at medium and style evidence
  is discounted.
- Wording is always "possibility" + "worth a chat" （值得聊聊）; the words
  for cheating never appear in output.
- Teacher list is grouped by student name, never ranked by score/count.

`ability_jump` is accepted by the engine but forced to `none` on the
student ingest route; wiring it from existing evidence (topic history +
delayed-check results) is a server-side follow-up.

## Teacher view

Class insights → **Worth a chat** (`#worth-a-chat`), read-only
`GET /v1/teacher/ai-suspicion`, scoped to the teacher's class. Each hint
shows the topic label, day, possibility level, the reasons in plain
language, and the suggested next step. Empty and switched-off states are
explicit; an empty list is the normal state.

## Parity / wiring debt (registered, not silently skipped)

- **Public (guest/class) surface:** no teacher roster and no data source
  there, so no hints and no teacher view; school surface only. Revisit
  only if that surface gains authenticated classes.
- **Collector wiring:** `ai-suspicion.js` provides `attach()` but no
  answer surface calls it yet, and the script is deliberately not loaded
  by `web/school.html`. Wiring each answer surface (daily, chapter,
  paper, homework) is part of the post-privacy-review enablement step,
  so that "off" currently means "absent", not merely "inert".
- **`ability_jump` server wiring:** needs a caller that joins topic
  history / delayed-check outcomes; engine and tests already cover it.
- **Clearance wiring:** `Store.clear()` removes a student's hints once
  independent evidence settles them, but nothing calls it yet; until the
  verification flow is wired to it, hints leave only by 90-day expiry.
  The teacher UI therefore does not promise automatic clearance.
- **Store backend:** the file store reloads on change and writes via a
  per-process temp file, but concurrent workers can still race; a
  database table with the same pruning is the production answer.
- **Client trust model:** feature counts are client-reported, so a
  determined student can under-report and avoid hints (accepted: misses
  over false alarms) but cannot frame anyone else — attribution is
  derived server-side from the signed-in identity, and the collector
  sends the app's auth headers so shared-browser sessions cannot
  misattribute evidence.

## Open decisions for Aaron / privacy review

- Thresholds and weights above (especially speed chars/min and the
  visible floor) — tune on synthetic/consented data only.
- Retention period (90 days placeholder) and whether baselines may be
  kept at all.
- Whether students/parents are told hints exist (transparency) even
  though scores are never shown.
- Store location: file store vs database table with the same pruning.
