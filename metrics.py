"""Privacy-restrained aggregate metrics for the P0 acceptance dashboard.

Design rules (see docs/METRICS.md):
- Collection is OFF unless CS_METRICS_ENABLED=1, and must stay off until the
  teacher/school privacy review approves real collection.
- Events carry only a type, a calendar day and small enum/count/bucket
  fields from the allowlist below. No student identifier, name, answer text
  or question content is ever accepted; unknown fields are rejected, not
  stripped, so a buggy client fails loudly instead of leaking.
- Nothing per-student is stored. Validated events are folded immediately
  into weekly aggregate counters; the counters file is the only state.
- Dashboard ratios with a denominator below MIN_SAMPLE are suppressed
  (the existing small-sample rule: groups under 3 are not shown).
"""
import asyncio
import json
import math
import os
import re
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from due_queue import backlog_median  # noqa: F401  (re-exported, single implementation)

try:
    SHANGHAI = ZoneInfo("Asia/Shanghai")
except ZoneInfoNotFoundError:  # Some Windows installations lack an IANA database.
    SHANGHAI = timezone(timedelta(hours=8))

MIN_SAMPLE = 3
TASK_TYPES = ("daily", "correction", "delayed_check", "flashcards", "homework", "other")
LAGS = ("next_week", "later")
LEGACY_LAGS = ("next_day", "day_7")  # pre-natural-week counters still aggregate
GAP_BUCKETS = ("3_6", "7_13", "14_plus")
# (upper bound seconds, label, midpoint used for the median estimate)
TTFA_BUCKETS = ((10, "0-10s", 5), (30, "10-30s", 20), (60, "30-60s", 45),
                (180, "60-180s", 120), (3601, "180s+", 240))

# Teacher marking-time metering (Phase 1, docs/METRICS.md "Teacher time").
# Deliberately NOT part of EVENT_FIELDS: the student ingest endpoint must
# never accept teacher-time events (a student could spoof them, and a
# teacher cannot use that endpoint). Teacher events go through the
# teacher-authenticated route only, and collection stays off by default.
# One event = one published mark+feedback for one submission. Duration is
# bucketed at validation, like first_action; raw seconds are never stored.
# No teacher, student, class or question identifier is accepted, so there
# is nothing to rank individuals by. The mode split is the comparison
# that answers "does this save time": reviewing an AI draft vs marking
# from the mark scheme alone.
TEACHER_TIME_MODES = ("ai_assisted", "teacher_only")
TEACHER_TIME_MAX_SECONDS = 1800  # longer = interrupted/idle, not marking
# (upper bound seconds, label, midpoint used for totals/medians)
TEACHER_TIME_BUCKETS = ((30, "0-30s", 15), (60, "30-60s", 45),
                        (120, "1-2m", 90), (300, "2-5m", 210),
                        (600, "5-10m", 450), (1801, "10-30m", 900))
# Stronger than MIN_SAMPLE: a week of marking can be one teacher's work,
# so teacher-time figures stay suppressed below this many submissions.
# Proposed value; confirm in the privacy review before enabling.
MIN_TEACHER_TIME_SAMPLES = 10

# Allowlisted fields per event. Values are validators returning the stored
# dimension string/number, or raising ValueError.
def _enum(options):
    def check(value):
        if value not in options:
            raise ValueError(f"expected one of {options}")
        return value
    return check

def _int_between(low, high):
    def check(value):
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            raise ValueError(f"expected int {low}..{high}")
        return value
    return check

def _ttfa_bucket(seconds):
    seconds = _int_between(0, 3600)(seconds)
    return next(label for bound, label, _ in TTFA_BUCKETS if seconds < bound)

def _teacher_time_bucket(seconds):
    seconds = _int_between(0, TEACHER_TIME_MAX_SECONDS)(seconds)
    return next(label for bound, label, _ in TEACHER_TIME_BUCKETS
                if seconds < bound)

def _bool(value):
    if not isinstance(value, bool):
        raise ValueError("expected bool")
    return value

def _non_negative_number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 10000:
        raise ValueError("expected number 0..10000")
    return float(value)

EVENT_FIELDS = {
    "today_view": {},
    "primary_task_click": {"task_type": _enum(TASK_TYPES)},
    "first_action": {"seconds": _ttfa_bucket},
    "daily_complete": {"first_try_correct": _int_between(0, 10)},
    "feedback_open": {},
    "correction_start": {},
    "correction_complete": {},
    "delayed_check_result": {"lag": _enum(LAGS), "outcome": _enum(("success", "fail"))},
    "return_after_gap": {"gap_bucket": _enum(GAP_BUCKETS), "returned": _bool},
    # Class-level snapshot only: a median and a headcount, never a roster.
    "due_backlog_snapshot": {"backlog_median": _non_negative_number,
                             "active_students": _int_between(0, 100000)},
}
OPTIONAL_FIELDS = {"due_backlog_snapshot": {"active_students"}}
FORBIDDEN_FIELDS = frozenset({
    "student_id", "student", "learner_id", "learner", "user_id", "name",
    "email", "answer", "answer_text", "question_id", "question", "content",
    "score", "grade", "class_id", "tenant_id", "subject_id", "device_id",
    "session_id", "ip", "user_agent", "timestamp", "free_text", "note",
})


def today_shanghai():
    return datetime.now(SHANGHAI).date()


def week_key(day):
    iso = day.isocalendar()
    return f"{iso.year:04d}-W{iso.week:02d}"


def valid_week(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-W[0-9]{2}", value):
        return False
    try:
        date.fromisocalendar(int(value[:4]), int(value[-2:]), 1)
    except ValueError:
        return False
    return True


def validate_event(event, *, default_day=None, today=None):
    """Return a sanitised {type, day, fields} or raise ValueError.

    Rejects (never silently strips) unknown or forbidden fields.
    """
    if not isinstance(event, dict):
        raise ValueError("event must be an object")
    kind = event.get("type")
    if not isinstance(kind, str) or kind not in EVENT_FIELDS:
        raise ValueError(f"unknown event type {kind!r}")
    allowed = set(EVENT_FIELDS[kind]) | {"type", "day"}
    extra = set(event) - allowed
    if extra:
        raise ValueError(f"fields not allowed for {kind}: {sorted(extra, key=repr)}")
    required = set(EVENT_FIELDS[kind]) - OPTIONAL_FIELDS.get(kind, set())
    missing = required - set(event)
    if missing:
        raise ValueError(f"missing fields for {kind}: {sorted(missing)}")
    raw_day = event.get("day")
    if raw_day is None:
        day = default_day or today or today_shanghai()
    elif isinstance(raw_day, str):
        day = date.fromisoformat(raw_day)  # calendar day only, no clock time
    else:
        raise ValueError("day must be an ISO date string")
    # Ingest passes today: a client-supplied day far from the server day
    # would backdate or future-date the weekly aggregates. The real client
    # sends no day at all; +-1 day only absorbs clock/timezone skew.
    if today is not None and abs((day - today).days) > 1:
        raise ValueError("day must be within one day of the server day")
    fields = {name: check(event[name]) for name, check in EVENT_FIELDS[kind].items()
              if name in event}
    return {"type": kind, "day": day, "fields": fields}




def validate_teacher_time_event(event, *, default_day=None):
    """Return a sanitised teacher-time event or raise ValueError.

    Same reject-don't-strip rule as validate_event. Only {type, day, mode,
    seconds} are accepted; seconds is stored only as a bucket label.
    """
    if not isinstance(event, dict):
        raise ValueError("event must be an object")
    if event.get("type") != "teacher_review_time":
        raise ValueError(f"unknown teacher-time event type {event.get('type')!r}")
    extra = set(event) - {"type", "day", "mode", "seconds"}
    if extra:
        raise ValueError(f"fields not allowed for teacher_review_time: {sorted(extra)}")
    missing = {"mode", "seconds"} - set(event)
    if missing:
        raise ValueError(f"missing fields for teacher_review_time: {sorted(missing)}")
    raw_day = event.get("day")
    if raw_day is None:
        day = default_day or today_shanghai()
    elif isinstance(raw_day, str):
        day = date.fromisoformat(raw_day)
    else:
        raise ValueError("day must be an ISO date string")
    return {"type": "teacher_review_time", "day": day,
            "fields": {"mode": _enum(TEACHER_TIME_MODES)(event["mode"]),
                       "seconds": _teacher_time_bucket(event["seconds"])}}


class Counters:
    """Weekly aggregate counters; the only persisted metrics state."""

    def __init__(self, data=None):
        self.data = dict(data or {})
        self._lock = threading.Lock()

    def _add(self, week, key, amount=1):
        slot = f"{week}|{key}"
        self.data[slot] = self.data.get(slot, 0) + amount

    def record(self, event):
        """Fold one validated event into counters. Returns nothing stored raw."""
        week = week_key(event["day"])
        kind, fields = event["type"], event["fields"]
        # Resolve every field before mutating so a malformed event cannot
        # leave a partial count behind.
        if kind == "primary_task_click":
            fields['task_type']
        elif kind == "first_action":
            fields['seconds']
        elif kind == "daily_complete":
            fields["first_try_correct"]
        elif kind == "delayed_check_result":
            fields['lag']; fields['outcome']
        elif kind == "return_after_gap":
            fields['gap_bucket']; fields['returned']
        elif kind == "due_backlog_snapshot":
            fields["backlog_median"]
        with self._lock:
            self._add(week, f"count:{kind}")
            if kind == "primary_task_click":
                self._add(week, f"task:{fields['task_type']}")
            elif kind == "first_action":
                self._add(week, f"ttfa:{fields['seconds']}")
            elif kind == "daily_complete":
                self._add(week, "daily_first_try_sum", fields["first_try_correct"])
            elif kind == "delayed_check_result":
                self._add(week, f"delayed:{fields['lag']}:{fields['outcome']}")
            elif kind == "return_after_gap":
                self._add(week, f"gap:{fields['gap_bucket']}:{'returned' if fields['returned'] else 'absent'}")
            elif kind == "teacher_review_time":
                self._add(week, f"teacher_time:{fields['mode']}:{fields['seconds']}")
            elif kind == "due_backlog_snapshot":
                self._add(week, "backlog_median_sum", fields["backlog_median"])
                self._add(week, "backlog_snapshots")
                if "active_students" in fields:
                    slot = f"{week}|active_students_max"
                    self.data[slot] = max(self.data.get(slot, 0), fields["active_students"])

    def get(self, week, key, default=0):
        with self._lock:
            return self.data.get(f"{week}|{key}", default)

    def weeks(self):
        with self._lock:
            return sorted({slot.split("|", 1)[0] for slot in self.data})

    def to_json(self):
        with self._lock:
            return json.dumps({"version": 1, "counters": dict(self.data)}, sort_keys=True)

    @classmethod
    def from_json(cls, text):
        def unique(pairs):
            keys = [key for key, _ in pairs]
            if len(set(keys)) != len(keys):
                raise ValueError("duplicate key in metrics counters file")
            return dict(pairs)
        payload = json.loads(text, object_pairs_hook=unique)
        if not isinstance(payload, dict) or type(payload.get("version")) is not int \
                or payload.get("version") != 1 \
                or not isinstance(payload.get("counters"), dict):
            raise ValueError("unsupported metrics counters file")
        # Counters are non-negative tallies; a negative or astronomical
        # value means a damaged file and must not reach dashboard maths.
        # record() only ever writes ints, except backlog_median_sum.
        def valid(k, v):
            # Keys are "<ISO week>|<counter>"; anything else (including
            # lone-surrogate weeks) is damage and must not reach the
            # dashboard, where it would break response encoding.
            if not isinstance(k, str) or len(k) > 200 \
                    or not valid_week(k.split("|", 1)[0]):
                return False
            if type(v) is int:
                return 0 <= v <= 10 ** 9
            return (k.endswith("|backlog_median_sum") and type(v) is float
                    and math.isfinite(v) and 0 <= v <= 10 ** 9)
        return cls({k: v for k, v in payload["counters"].items() if valid(k, v)})


def _ratio(numerator, denominator):
    """Suppressed (None) below the small-sample floor."""
    if denominator < MIN_SAMPLE:
        return None
    return round(numerator / denominator, 4)


def _ttfa_median(counters, week):
    total = counters.get(week, "count:first_action")
    if total < MIN_SAMPLE:
        return None
    seen = 0
    for _, label, midpoint in TTFA_BUCKETS:
        seen += counters.get(week, f"ttfa:{label}")
        if seen * 2 >= total:
            return {"bucket": label, "approx_seconds": midpoint, "samples": total}
    return None


def _teacher_time_summary(counters, week, mode=None):
    """Weekly marking-time aggregate for one mode (or all modes).

    Totals/means use bucket midpoints, so they are approximations of
    active marking time, labelled as such. Below
    MIN_TEACHER_TIME_SAMPLES everything is suppressed, sample count
    included: a small week can be a single teacher's work.
    """
    modes = (mode,) if mode else TEACHER_TIME_MODES
    samples = sum(counters.get(week, f"teacher_time:{m}:{label}")
                  for m in modes for _, label, _ in TEACHER_TIME_BUCKETS)
    if samples < MIN_TEACHER_TIME_SAMPLES:
        return {"suppressed": True, "samples": None,
                "median_bucket": None, "approx_minutes_per_submission": None,
                "approx_total_minutes": None}
    seen = 0
    median_bucket = None
    approx_seconds = 0
    for _, label, midpoint in TEACHER_TIME_BUCKETS:
        count = sum(counters.get(week, f"teacher_time:{m}:{label}")
                    for m in modes)
        approx_seconds += count * midpoint
        seen += count
        if median_bucket is None and seen * 2 >= samples:
            median_bucket = label
    return {"suppressed": False, "samples": samples,
            "median_bucket": median_bucket,
            "approx_minutes_per_submission":
                round(approx_seconds / samples / 60, 2),
            "approx_total_minutes": round(approx_seconds / 60, 1)}


def teacher_time_by_week(counters):
    """{week: {overall, by_mode}} for weeks with any teacher-time data."""
    out = {}
    for week in counters.weeks():
        if any(counters.get(week, f"teacher_time:{m}:{label}")
               for m in TEACHER_TIME_MODES
               for _, label, _ in TEACHER_TIME_BUCKETS):
            out[week] = {
                "overall": _teacher_time_summary(counters, week),
                "by_mode": {m: _teacher_time_summary(counters, week, m)
                            for m in TEACHER_TIME_MODES},
            }
    return out


def aggregate_teacher_time(events):
    """Pure aggregation: raw teacher-time events -> weekly aggregates.

    Validates every event (rejecting identifiers/content), folds them
    into throwaway counters and returns teacher_time_by_week(). This is
    the offline/testable form of the metering definition; the live path
    folds into the same counters, so the two cannot drift.
    """
    counters = Counters()
    for event in events:
        counters.record(validate_teacher_time_event(event))
    return teacher_time_by_week(counters)


def dashboard(counters, redesign_week=None):
    """One row per ISO week. Ratios are aggregate funnel ratios: events are
    anonymous, so e.g. correction conversion is starts/opens for the week,
    not a per-student linkage. That is the privacy trade-off, by design."""
    rows = []
    teacher_time = teacher_time_by_week(counters)
    for week in counters.weeks():
        get = lambda key: counters.get(week, key)  # noqa: E731
        delayed_success = sum(get(f"delayed:{lag}:success") for lag in LAGS + LEGACY_LAGS)
        delayed_total = sum(get(f"delayed:{lag}:{outcome}")
                            for lag in LAGS + LEGACY_LAGS for outcome in ("success", "fail"))
        next_week_success = get("delayed:next_week:success")
        next_week_total = next_week_success + get("delayed:next_week:fail")
        gap_returned = sum(get(f"gap:{bucket}:returned") for bucket in GAP_BUCKETS)
        gap_total = gap_returned + sum(get(f"gap:{bucket}:absent") for bucket in GAP_BUCKETS)
        active = get("active_students_max")
        snapshots = get("backlog_snapshots")
        rows.append({
            "week": week,
            "period": ("baseline" if redesign_week and week < redesign_week
                       else "post_redesign" if redesign_week else "unlabelled"),
            # North star: delayed independent wins per active student.
            "north_star_delayed_wins_per_active_student":
                round(delayed_success / active, 4) if active >= MIN_SAMPLE else None,
            "active_students": active if active >= MIN_SAMPLE else None,
            "time_to_first_action_median": _ttfa_median(counters, week),
            "daily_completion_rate": _ratio(get("count:daily_complete"), get("count:today_view")),
            "feedback_to_correction_rate": _ratio(get("count:correction_start"), get("count:feedback_open")),
            "correction_completion_rate": _ratio(get("count:correction_complete"), get("count:correction_start")),
            "next_week_success_rate": _ratio(next_week_success, next_week_total),
            "delayed_success_rate": _ratio(delayed_success, delayed_total),
            "return_after_gap_rate": _ratio(gap_returned, gap_total),
            "backlog_median": (round(get("backlog_median_sum") / snapshots, 2)
                               if snapshots and active >= MIN_SAMPLE else None),
            "teacher_time": teacher_time.get(week),
            "primary_task_mix": {task: get(f"task:{task}") for task in TASK_TYPES
                                 if get(f"task:{task}")},
            "counts": {kind: get(f"count:{kind}") for kind in EVENT_FIELDS},
            "suppression": f"ratios with denominator < {MIN_SAMPLE} are null",
        })
    return {"weeks": rows, "redesign_week": redesign_week,
            "note": "Aggregate anonymous counters only; no per-student data exists to show."}


def enabled(env=None):
    return (env or os.environ).get("CS_METRICS_ENABLED") == "1"


def store_path(env=None):
    return (env or os.environ).get("CS_METRICS_STORE") or None


_FILE_LOCK = threading.Lock()


@contextmanager
def _file_lock(path):
    """Require exclusive access across workers for each read-modify-write."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(path.with_name(path.name + ".lock"),
                 os.O_CREAT | os.O_RDWR, 0o600)
    try:
        # Bounded wait: a hung lock holder must degrade metrics to 503,
        # not pin a thread-pool thread (and every other to_thread job).
        deadline = time.monotonic() + 5
        while True:
            try:
                import fcntl
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except ImportError:
                try:
                    import msvcrt
                except ImportError as exc:
                    raise OSError("File locking unavailable") from exc
                try:
                    msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                    break
                except OSError:
                    if time.monotonic() >= deadline:
                        raise OSError("Metrics file lock unavailable") from None
                    time.sleep(0.05)
            except OSError:
                if time.monotonic() >= deadline:
                    raise OSError("Metrics file lock unavailable") from None
                time.sleep(0.05)
        yield
    finally:
        try:os.close(fd)
        except OSError:pass


class FileStore:
    """Counters JSON on disk (school server only). Delete file = delete data."""

    def __init__(self, path):
        self.path = Path(path)
        with _FILE_LOCK:
            self.counters = self._read()

    def _read(self):
        try:
            # Bounded read: stat-then-read can be bypassed by a growing
            # file or a FIFO whose st_size is 0.
            with self.path.open("rb") as handle:
                raw = handle.read(4 * 1024 * 1024 + 1)
            if len(raw) > 4 * 1024 * 1024:
                raise ValueError("Metrics counters file too large")
            return Counters.from_json(raw.decode("utf-8"))
        except FileNotFoundError:
            # Deleting the file resets the weekly totals, even for old handles.
            return Counters()

    def record_many(self, events):
        # Re-read under a process-wide lock and write via a unique temp
        # file: concurrent writers used to share one fixed ".tmp" name,
        # so one writer could replace (or lose) another's temp file and
        # silently drop counts. A damaged file still raises here instead
        # of being overwritten with cached counters.
        with _FILE_LOCK, _file_lock(self.path):
            updated = self._read()
            for event in events:
                updated.record(event)
            tmp = self.path.with_name(
                f"{self.path.name}.{uuid.uuid4().hex}.tmp")
            try:
                tmp.write_text(updated.to_json(), encoding="utf-8")
                tmp.replace(self.path)
                self.counters = updated
            finally:
                try:tmp.unlink(missing_ok=True)
                except OSError:pass


def routes(student, teacher, budget):
    """POST anonymous aggregate events (students); GET dashboard (teachers).

    The authenticated identity is used only for authorisation and rate
    limiting; it is never written into counters or logs by this module.
    """
    from fastapi import APIRouter, Depends, HTTPException, Request

    router = APIRouter()
    memory = _MemoryStore()

    def file_counters(path, events):
        store = FileStore(path)
        if events is not None:
            store.record_many(events)
        return store.counters

    async def counters(events=None):
        # Filesystem calls and cross-process lock waits must leave the event
        # loop free. In-memory batches stay synchronous and return snapshots.
        try:
            path = store_path()
            if path:
                return await asyncio.to_thread(file_counters, path, events)
            return memory.snapshot(events)
        except (ValueError, OSError, RecursionError):
            raise HTTPException(503, "Metrics unavailable") from None

    @router.post("/v1/metrics/events", status_code=202)
    async def ingest(request: Request, who=Depends(student)):
        await budget(request, who, "metrics-events", 120)
        if not enabled():
            return {"enabled": False, "recorded": 0}
        try:
            payload = await request.json()
            raw = payload["events"]
            if not isinstance(raw, list) or not 1 <= len(raw) <= 20:
                raise ValueError("events must be a list of 1..20")
            today = today_shanghai()
            events = [validate_event(item, today=today) for item in raw]
        except (ValueError, KeyError, TypeError, RecursionError):
            raise HTTPException(422, "Invalid metrics event fields")
        await counters(events)
        return {"enabled": True, "recorded": len(events)}

    @router.post("/v1/teacher/metrics/teacher-time", status_code=202)
    async def ingest_teacher_time(request: Request, who=Depends(teacher)):
        """Teacher marking-time events. Teacher-authenticated so students
        cannot spoof them; the identity authorises only and is never
        stored. Same default-off switch as all metrics."""
        await budget(request, who, "metrics-teacher-time", 120)
        if not enabled():
            return {"enabled": False, "recorded": 0}
        try:
            payload = await request.json()
            raw = payload["events"]
            if not isinstance(raw, list) or not 1 <= len(raw) <= 20:
                raise ValueError("events must be a list of 1..20")
            events = [validate_teacher_time_event(item) for item in raw]
        except (ValueError, KeyError, TypeError):
            raise HTTPException(422, "Invalid teacher-time event fields")
        store().record_many(events)
        return {"enabled": True, "recorded": len(events)}

    @router.get("/v1/teacher/metrics")
    async def report(request: Request, who=Depends(teacher)):
        await budget(request, who, "metrics-report", 60)
        redesign = request.query_params.get("redesign_week")
        if redesign is not None and not valid_week(redesign):
            raise HTTPException(422, "redesign_week must be a valid ISO week such as 2027-W03")
        return {"enabled": enabled(), **dashboard(await counters(), redesign)}

    return router


class _MemoryStore:
    def __init__(self):
        self.counters = Counters()
        self._lock = threading.Lock()

    def snapshot(self, events=None):
        with self._lock:
            for event in events or ():
                self.counters.record(event)
            return Counters(self.counters.data)
