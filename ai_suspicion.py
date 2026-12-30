"""AI-assistance possibility hints for teachers ("worth a chat", v1).

Design: docs/AI-SUSPICION.md. This module never decides that a student did
anything wrong. It turns a small set of *feature counts* about one submitted
answer into a low/medium/high possibility that AI help may have been used,
plus the reasons, so a teacher who knows the student can judge and, if
useful, ask a follow-up question or schedule an independent check.

Privacy rules (hard):
- Collection is OFF unless CS_AI_SUSPICION_ENABLED=1, and must stay off
  until the teacher/school privacy review approves it. The student-side
  collector script is not even loaded by the school page in v1.
- Only feature counts are accepted (paste length, durations, style-marker
  counts, process counters). Answer text, keystroke content and free text
  are rejected, never stripped, so a buggy client fails loudly.
- Weak signals are not stored and not shown: a submission scoring below
  the visible floor leaves no record at all (only the student's rolling
  baseline aggregates are updated, still feature counts only).
- Students never see a score, a level or any hint of this system; the
  ingest response carries no result. No marks are deducted and nothing
  is automatic: the only suggested action is a conversation / an
  independent check, which clears the hint when passed.
- Misses are preferred over false alarms: no single signal family can
  reach "medium", let alone "high"; without a personal history baseline
  the level is capped at "medium" and style evidence is discounted.
"""
import hashlib
import json
import os
import re
import statistics
import threading
from datetime import date, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from datetime import datetime

# Records and baseline aggregates older than this are pruned on read/write.
# Short by design; the exact period is a privacy-review decision (see docs).
RETENTION_DAYS = 90
# Personal-history samples needed before baseline calibration is trusted.
BASELINE_MIN_SAMPLES = 5
# Rolling baseline keeps at most this many recent samples per student.
BASELINE_MAX_SAMPLES = 30

# Score bands. Below VISIBLE_FLOOR nothing is shown or stored.
VISIBLE_FLOOR = 2
MEDIUM_FLOOR = 4
HIGH_FLOOR = 6

LEVELS = ("low", "medium", "high")
LEVEL_LABELS = {
    "low": {"en": "Low possibility of AI help", "zh": "AI 协助可能性低"},
    "medium": {"en": "Medium possibility of AI help", "zh": "AI 协助可能性中"},
    "high": {"en": "High possibility of AI help", "zh": "AI 协助可能性高"},
}
# Suggested teacher action per level: a conversation, never a sanction.
LEVEL_ACTIONS = {
    "low": {"en": "Probably nothing; only worth a chat if it repeats.",
            "zh": "多半没事；若反复出现，再值得聊聊。"},
    "medium": {"en": "Worth a chat: ask them to talk through one step, "
                     "or set an independent check.",
               "zh": "值得聊聊：请他讲一讲其中一步，或安排一次独立验证。"},
    "high": {"en": "Ask the student to explain a similar question independently.",
             "zh": "值得和学生聊聊，请学生独立讲解一道类似的题。"},
}

ABILITY_JUMPS = ("none", "mild", "strong")
# Keep in sync with the local collector. Even two words of arbitrary
# input could be a name. Never use caller-provided prose as a label.
SURFACES = frozenset({
    "Arrays · Trace", "Arrays", "Loops", "Daily practice", "Chapter practice",
    "Homework", "Paper practice", "Programming",
})

# Allowlisted feature fields. Anything else (answer text, keystrokes, names,
# question content, ...) is rejected. All values are counts / durations /
# small enums derived on the student's device; the text itself never leaves.
def _int_between(low, high):
    def check(value):
        if isinstance(value, bool) or not isinstance(value, int) \
                or not low <= value <= high:
            raise ValueError(f"expected int {low}..{high}")
        return value
    return check

def _bool(value):
    if not isinstance(value, bool):
        raise ValueError("expected bool")
    return value

def _enum(options):
    def check(value):
        if value not in options:
            raise ValueError(f"expected one of {options}")
        return value
    return check

FEATURE_FIELDS = {
    # Answer shape (counts only).
    "answer_chars": _int_between(0, 20000),
    # Paste behaviour: total pasted characters and number of paste events.
    "paste_chars": _int_between(0, 20000),
    "paste_events": _int_between(0, 200),
    # Timing: seconds from opening the question to submitting, and the
    # longest idle stretch before input began (0 if unknown/not measured).
    "duration_s": _int_between(0, 4 * 3600),
    "idle_before_input_s": _int_between(0, 4 * 3600),
    # Style-marker counts computed locally from the answer text.
    "markdown_markers": _int_between(0, 500),
    "structured_lines": _int_between(0, 500),   # numbered / bulleted lines
    "ai_phrase_hits": _int_between(0, 100),
    # Process counters: edits after first input, code runs, hints opened.
    "edit_events": _int_between(0, 100000),
    "run_events": _int_between(0, 1000),
    "hint_events": _int_between(0, 100),
    "first_try_full_marks": _bool,
    # Server-side context the client cannot know: set by the caller from
    # existing evidence (e.g. topic previously failing + delayed check
    # failed = "strong"). Clients may omit it; it defaults to "none" and
    # the ingest route forces "none" so students cannot self-report it.
    "ability_jump": _enum(ABILITY_JUMPS),
}
# Fields a student client must send; the rest default to 0 / False / "none".
REQUIRED_FIELDS = ("answer_chars",)
FORBIDDEN_FIELDS = frozenset({
    "answer", "answer_text", "text", "keystrokes", "keys", "content",
    "question", "question_id", "name", "student", "student_id", "learner",
    "learner_id", "user_id", "email", "score", "grade", "view", "tenant_id",
    "subject_id", "device_id", "session_id", "ip", "user_agent", "note",
    "free_text", "timestamp",
})

_DEFAULTS = {name: (False if check is _bool else "none" if name == "ability_jump" else 0)
             for name, check in FEATURE_FIELDS.items()}


def validate_features(payload):
    """Return a complete feature dict or raise ValueError.

    Rejects (never silently strips) unknown or forbidden fields.
    """
    if not isinstance(payload, dict):
        raise ValueError("features must be an object")
    extra = set(payload) - set(FEATURE_FIELDS)
    if extra:
        raise ValueError(f"fields not allowed: {sorted(extra)}")
    missing = [name for name in REQUIRED_FIELDS if name not in payload]
    if missing:
        raise ValueError(f"missing fields: {missing}")
    out = dict(_DEFAULTS)
    for name, value in payload.items():
        out[name] = FEATURE_FIELDS[name](value)
    if out["paste_chars"] > out["answer_chars"] + 200:
        # Pasted more than the final answer can happen after edits, but a
        # wild mismatch means the client is broken; fail loudly.
        raise ValueError("paste_chars far exceeds answer_chars")
    return out


# --- Style feature extraction (reference implementation) -------------------
# The student-side collector computes these counts locally so the answer
# text never leaves the device. This Python twin exists for tests and for
# a possible future teacher-side recompute over answers already stored for
# marking; the ingest route never accepts text.
_AI_PHRASES = (
    "in conclusion", "in summary", "furthermore", "moreover", "additionally",
    "it is important to note", "it's important to note", "delve", "crucial",
    "plays a vital role", "plays a crucial role", "overall,", "firstly,",
    "secondly,", "thirdly,", "on the other hand", "in today's world",
    "综上所述", "总而言之", "值得注意的是", "此外，", "首先，", "其次，", "最后，",
)
_MARKDOWN_RE = re.compile(r"(^|\n)\s{0,3}(#{1,6}\s|>\s)|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`")
_STRUCTURED_RE = re.compile(r"(?m)^\s*(?:[-*+•]|\d{1,2}[.)])\s+\S")


def style_features(text):
    """Count style markers in an answer. Returns counts, never the text."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    lowered = text.lower()
    return {
        "markdown_markers": len(_MARKDOWN_RE.findall(text)),
        "structured_lines": len(_STRUCTURED_RE.findall(text)),
        "ai_phrase_hits": sum(lowered.count(phrase) for phrase in _AI_PHRASES),
    }


# --- Personal baseline ------------------------------------------------------
def baseline_from_samples(samples):
    """Summarise a student's own past feature samples for calibration.

    `samples` is a list of feature dicts (oldest first). Returns medians
    used to avoid flagging habits: a student who always pastes from their
    own draft, types fast, or habitually writes markdown is compared with
    themselves, not with the class.
    """
    samples = [s for s in (samples or []) if isinstance(s, dict)]
    if not samples:
        return {"samples": 0, "paste_samples": 0, "typing_samples": 0}
    paste_ratios = [s["paste_chars"] / s["answer_chars"] for s in samples
                    if s.get("answer_chars", 0) >= 40]
    # Typing speed counts only characters actually typed here, so a
    # habitual paster's baseline is not inflated by pasted text.
    typing = [max(0, s["answer_chars"] - s.get("paste_chars", 0)) * 60 / s["duration_s"]
              for s in samples
              if s.get("answer_chars", 0) - s.get("paste_chars", 0) >= 40
              and s.get("duration_s", 0) >= 10]
    rate = lambda key, floor: round(  # noqa: E731
        sum(1 for s in samples if s.get(key, 0) >= floor) / len(samples), 3)
    return {
        "samples": len(samples),
        "paste_samples": len(paste_ratios),
        "typing_samples": len(typing),
        "paste_ratio_median": statistics.median(paste_ratios) if paste_ratios else None,
        "chars_per_minute_median": statistics.median(typing) if typing else None,
        "markdown_rate": rate("markdown_markers", 3),
        "structured_rate": rate("structured_lines", 4),
        "phrase_rate": rate("ai_phrase_hits", 2),
    }


def _reason(signal, points, en, zh):
    return {"signal": signal, "points": points, "en": en, "zh": zh}


def score(features, baseline=None):
    """Score one submission's features against the student's own baseline.

    Returns {score, level, visible, reasons, families, baseline_samples}.
    `level` is None and `visible` False below the floor: weak signals are
    neither shown nor stored. No single family can reach "medium"
    (max 3 points, medium starts at 4), so one odd signal alone can never
    raise a serious hint.
    """
    f = validate_features(features)
    base = baseline or {"samples": 0}
    # Calibration is per signal: five one-line submissions are not a
    # baseline for paste or speed. A median supplied without sample
    # counts (direct API use) is taken at face value.
    def qualified(count_key, median_key):
        count = base.get(count_key)
        if count is None:
            return base.get(median_key) is not None
        return count >= BASELINE_MIN_SAMPLES
    paste_calibrated = qualified("paste_samples", "paste_ratio_median")
    speed_calibrated = qualified("typing_samples", "chars_per_minute_median")
    style_calibrated = base.get("samples", 0) >= BASELINE_MIN_SAMPLES
    # "Calibrated" overall (for the high-band cap) needs a real history
    # for both behavioural signals, not just any five samples.
    calibrated = paste_calibrated and speed_calibrated
    reasons = []

    answer = f["answer_chars"]
    paste_ratio = f["paste_chars"] / answer if answer else 0.0

    # 1. Paste behaviour (max 2).
    paste_points = 0
    if f["paste_chars"] >= 200 and paste_ratio >= 0.8:
        paste_points = 2
    elif f["paste_chars"] >= 80 and paste_ratio >= 0.6:
        paste_points = 1
    if paste_points and paste_calibrated and base.get("paste_ratio_median") is not None \
            and paste_ratio <= base["paste_ratio_median"] + 0.2:
        paste_points = 0  # pasting is this student's normal way of working
    # A long idle stretch followed by a paste corroborates the paste
    # signal (question open, nothing typed, then a complete answer).
    idle_dump = paste_points == 1 and f["idle_before_input_s"] >= 180
    if idle_dump:
        paste_points = 2
    if paste_points:
        reasons.append(_reason(
            "paste", paste_points,
            f"Pasted {f['paste_chars']} characters "
            f"({round(paste_ratio * 100)}% of the answer) instead of typing it here"
            + (f", after {f['idle_before_input_s']}s with no input"
               if idle_dump else ""),
            f"粘贴了 {f['paste_chars']} 字（占答案 {round(paste_ratio * 100)}%），"
            "不是在这里逐字输入的"
            + (f"，且粘贴前 {f['idle_before_input_s']} 秒无输入" if idle_dump else "")))

    # 2. Speed vs length (max 2). Sustained output incl. thinking time;
    #    thresholds sit well above fast typing, and rise further for a
    #    student whose own history is fast.
    speed_points = 0
    # Only typed characters count: pasted text already earns paste
    # points, and one paste must not also manufacture a speed signal.
    typed = max(0, answer - f["paste_chars"])
    cpm = typed * 60 / f["duration_s"] if f["duration_s"] else 0.0
    if typed >= 200 and f["duration_s"]:
        strong_at, mild_at = 900, 600
        if speed_calibrated and base.get("chars_per_minute_median"):
            own = base["chars_per_minute_median"]
            strong_at = max(strong_at, own * 2.5)
            mild_at = max(mild_at, own * 1.8)
        if cpm >= strong_at:
            speed_points = 2
        elif cpm >= mild_at:
            speed_points = 1
    if speed_points:
        reasons.append(_reason(
            "speed", speed_points,
            f"{typed} typed characters submitted {f['duration_s']}s after "
            "opening the question — faster than typing and thinking usually allow",
            f"打开题目 {f['duration_s']} 秒就提交了 {typed} 个手打字，"
            "快过通常打字加思考的速度"))

    # 3. Style markers (max 2; discounted to max 1 without a baseline,
    #    because some students simply write formally / use markdown).
    style_points = 0
    style_bits_en, style_bits_zh = [], []
    habitual = lambda key: style_calibrated and (base.get(key) or 0) >= 0.5  # noqa: E731
    if f["markdown_markers"] >= 3 and not habitual("markdown_rate"):
        style_points += 1
        style_bits_en.append("markdown formatting")
        style_bits_zh.append("markdown 格式")
    if f["structured_lines"] >= 4 and not habitual("structured_rate"):
        style_points += 1
        style_bits_en.append(f"{f['structured_lines']} numbered/bulleted lines")
        style_bits_zh.append(f"{f['structured_lines']} 行编号/条目")
    if f["ai_phrase_hits"] >= 2 and not habitual("phrase_rate"):
        style_points += 1
        style_bits_en.append("stock phrasing often seen in AI answers")
        style_bits_zh.append("出现 AI 回答常见的套话")
    style_points = min(style_points, 2 if style_calibrated else 1)
    if style_points:
        reasons.append(_reason(
            "style", style_points,
            "Writing style markers: " + ", ".join(style_bits_en),
            "文风标记：" + "、".join(style_bits_zh)))

    # 4. Ability jump (max 3, the strongest signal): full marks where the
    #    student's own recent evidence says otherwise. Set server-side
    #    from existing records, never by the client.
    jump_points = {"none": 0, "mild": 1, "strong": 3}[f["ability_jump"]]
    if jump_points:
        reasons.append(_reason(
            "ability_jump", jump_points,
            "Full marks on a topic their recent independent work does not "
            "support yet" if f["ability_jump"] == "strong" else
            "A sudden jump above their recent work on this topic",
            "该 topic 近期独立作答还不支持满分，这次却满分"
            if f["ability_jump"] == "strong" else
            "这次明显高于该 topic 近期表现"))

    # 5. Process missing (max 1): a long, first-try, full-marks answer with
    #    no edits, runs or hints. Weak on its own; only corroborates.
    if answer >= 150 and f["first_try_full_marks"] \
            and f["edit_events"] == 0 and f["run_events"] == 0 \
            and f["hint_events"] == 0:
        reasons.append(_reason(
            "process_missing", 1,
            "Long answer right first try with no edits, runs or hints",
            "长答案一次做对，且无修改、无运行、无提示使用记录"))

    total = sum(r["points"] for r in reasons)
    if total < VISIBLE_FLOOR:
        level = None
    elif total < MEDIUM_FLOOR:
        level = "low"
    elif total < HIGH_FLOOR:
        level = "medium"
    else:
        level = "high"
    if level == "high" and not calibrated:
        level = "medium"  # no personal history: stay conservative
    return {
        "score": total,
        "level": level,
        "visible": level is not None,
        "reasons": reasons,
        "families": sorted({r["signal"] for r in reasons}),
        "baseline_samples": base.get("samples", 0),
        "calibrated": calibrated,
    }


def describe(result):
    """Teacher-facing summary strings for a score() result (or None)."""
    if not result or not result.get("visible"):
        return None
    level = result["level"]
    return {
        "level": level,
        "label_en": LEVEL_LABELS[level]["en"],
        "label_zh": LEVEL_LABELS[level]["zh"],
        "action_en": LEVEL_ACTIONS[level]["en"],
        "action_zh": LEVEL_ACTIONS[level]["zh"],
        "reasons_en": [r["en"] for r in result["reasons"]],
        "reasons_zh": [r["zh"] for r in result["reasons"]],
    }


# --- Storage: visible hints + rolling baseline aggregates -------------------
def today_shanghai():
    return datetime.now(ZoneInfo("Asia/Shanghai")).date()


class Store:
    """Per-student hint records and baseline samples, feature counts only.

    Keyed by (tenant, view): `view` is the same opaque roster slot the
    teacher diagnostics already use, derived server-side from the signed-in
    identity — clients never supply it. Delete the file = delete the data.
    """

    def __init__(self, data=None):
        data = data or {}
        self.records = list(data.get("records", []))
        self.baselines = dict(data.get("baselines", {}))
        self.seen = list(data.get("seen", []))  # [day, fingerprint] dedup
        self._lock = threading.Lock()

    def _prune(self, today):
        cutoff = (today - timedelta(days=RETENTION_DAYS)).isoformat()
        self.records = [r for r in self.records if r.get("day", "") >= cutoff]
        self.seen = [item for item in self.seen if item[0] >= cutoff]
        for key in list(self.baselines):
            entry = self.baselines[key]
            # Samples are dated individually: a fresh submission must not
            # extend the life of old ones past the retention period.
            entry["samples"] = [sample for sample in entry.get("samples", [])
                                if sample.get("day", "") >= cutoff]
            if not entry["samples"]:
                del self.baselines[key]

    def baseline_for(self, tenant, view, day=None):
        with self._lock:
            self._prune(day or today_shanghai())
            entry = self.baselines.get(f"{tenant}|{view}") or {}
            return baseline_from_samples(
                [sample["features"] for sample in entry.get("samples", [])])

    def clear(self, tenant, view, label=None):
        """Remove hints after independent evidence settles them.

        Called by the (future) verification wiring when a student passes
        an independent check; label=None clears all of the student's
        hints. Returns how many records were removed.
        """
        with self._lock:
            before = len(self.records)
            self.records = [r for r in self.records
                            if not (r.get("tenant") == tenant
                                    and r.get("view") == view
                                    and (label is None or r.get("label") == label))]
            return before - len(self.records)

    def record(self, tenant, view, label, features, result, day=None):
        """Store a visible hint (if any) and fold features into the baseline.

        Returns True if a hint record was stored. Weak submissions store
        no hint; their feature counts still join the rolling baseline so
        calibration reflects the student's normal way of working.
        """
        day = day or today_shanghai()
        with self._lock:
            self._prune(day)
            # Exact resubmissions (double finish(), retries) must not
            # duplicate hints or manufacture a baseline history.
            fingerprint = hashlib.sha256(json.dumps(
                [tenant, view, label, day.isoformat(), features],
                sort_keys=True).encode()).hexdigest()
            if any(item[1] == fingerprint for item in self.seen):
                return False
            self.seen.append([day.isoformat(), fingerprint])
            key = f"{tenant}|{view}"
            entry = self.baselines.setdefault(key, {"samples": []})
            entry["samples"] = (entry["samples"] + [
                {"day": day.isoformat(), "features": dict(features)}
            ])[-BASELINE_MAX_SAMPLES:]
            if not result.get("visible"):
                return False
            summary = describe(result)
            self.records.append({
                "tenant": tenant, "view": view, "label": label,
                "day": day.isoformat(), "level": result["level"],
                "score": result["score"],
                "reasons_en": summary["reasons_en"],
                "reasons_zh": summary["reasons_zh"],
                "action_en": summary["action_en"],
                "action_zh": summary["action_zh"],
            })
            return True

    def hints_for_tenant(self, tenant, day=None):
        """Teacher read: this tenant's hints only, oldest first.

        Ordering is by day then label — never ranked by score, so the
        list cannot be read as a league table. The UI groups by student
        name.
        """
        with self._lock:
            self._prune(day or today_shanghai())
            rows = [{k: v for k, v in r.items() if k != "tenant"}
                    for r in self.records if r.get("tenant") == tenant]
        return sorted(rows, key=lambda r: (r["day"], r["label"], r["view"]))

    def to_json(self):
        return json.dumps({"version": 1, "records": self.records,
                           "baselines": self.baselines, "seen": self.seen},
                          sort_keys=True)

    @classmethod
    def from_json(cls, text):
        payload = json.loads(text)
        if payload.get("version") != 1 \
                or not isinstance(payload.get("records"), list) \
                or not isinstance(payload.get("baselines"), dict):
            raise ValueError("unsupported ai-suspicion store file")
        return cls(payload)


class FileStore:
    """Store JSON on disk (school server only)."""

    def __init__(self, path):
        self.path = Path(path)
        self._mtime = None
        self.store = Store()
        self._reload()

    def _reload(self):
        # Pick up another worker's writes instead of overwriting them
        # from a stale snapshot. (Still a file store: a database table
        # is the multi-worker answer, registered in docs/AI-SUSPICION.md.)
        if self.path.exists():
            mtime = self.path.stat().st_mtime_ns
            if mtime != self._mtime:
                self.store = Store.from_json(self.path.read_text())
                self._mtime = mtime
        elif self._mtime is not None:
            # A subsequent teacher read must not recreate deleted records.
            self.store = Store()
            self._mtime = None

    def _save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(
            f"{self.path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
        tmp.write_text(self.store.to_json())
        tmp.replace(self.path)
        self._mtime = self.path.stat().st_mtime_ns

    def baseline_for(self, tenant, view, day=None):
        self._reload()
        return self.store.baseline_for(tenant, view, day)

    def record(self, *args, **kwargs):
        self._reload()
        stored = self.store.record(*args, **kwargs)
        self._save()
        return stored

    def hints_for_tenant(self, tenant, day=None):
        self._reload()
        rows = self.store.hints_for_tenant(tenant, day)
        if self._mtime is not None:
            self._save()  # persist retention pruning, not just memory
        return rows


def enabled(env=None):
    return (os.environ if env is None else env).get("CS_AI_SUSPICION_ENABLED") == "1"


def store_path(env=None):
    return (os.environ if env is None else env).get("CS_AI_SUSPICION_STORE") or None


def routes(student, teacher, budget):
    """POST feature counts (students); GET hints (teachers, read-only).

    The student's identity is used only to attribute the record to their
    roster slot and to scope the teacher read to their class; it is never
    accepted from the request body. The ingest response deliberately
    carries no score or level: students must learn nothing from it.
    """
    from fastapi import APIRouter, Depends, HTTPException, Request
    from student_accounts import account_slot

    router = APIRouter()
    state = {"store": None}

    def store():
        if state["store"] is None:
            path = store_path()
            state["store"] = FileStore(path) if path else Store()
        return state["store"]

    @router.post("/v1/ai-suspicion/features", status_code=202)
    async def ingest(request: Request, who=Depends(student)):
        await budget(request, who, "ai-suspicion-features", 120)
        if not enabled():
            return {"enabled": False}
        try:
            payload = await request.json()
            if not isinstance(payload, dict):
                raise ValueError("payload must be an object")
            label = payload.get("label", "")
            if not isinstance(label, str) or label not in SURFACES:
                raise ValueError("unknown answer surface")
            raw = {k: v for k, v in payload.items() if k != "label"}
            features = validate_features(raw)
        except (ValueError, KeyError, TypeError):
            raise HTTPException(422, "Invalid feature fields")
        # Only an authenticated, server-side marking record could support
        # either claim. Both remain unavailable on this client-only route.
        features["ability_jump"] = "none"
        features["first_try_full_marks"] = False
        tenant = who["tenant_id"]
        # Match diagnostics' roster-view rule exactly, including the
        # desktop-preview local slots, so hints land on the same view
        # the teacher roster shows.
        slots = getattr(request.app.state, "local_slots", None)
        view = (slots.get((tenant, who["subject_id"]))
                if slots is not None
                else account_slot(tenant, who["subject_id"]))
        if not view or (slots is not None and
                        (tenant, who["subject_id"]) not in getattr(request.app.state, "local_names", {})):
            return {"enabled": True}  # outside the preview roster: drop
        result = score(features, store().baseline_for(tenant, view))
        store().record(tenant, view, label, features, result)
        return {"enabled": True}

    @router.get("/v1/teacher/ai-suspicion")
    async def report(request: Request, who=Depends(teacher)):
        await budget(request, who, "ai-suspicion-report", 60)
        if not enabled():
            return {"enabled": False, "day": today_shanghai().isoformat(),
                    "rows": []}
        rows = [row for row in store().hints_for_tenant(who["tenant_id"])
                if row.get("label") in SURFACES]
        slots = getattr(request.app.state, "local_slots", None)
        if slots is not None:
            # Preview roster restriction, enforced server-side (the UI
            # filter is presentation, not access control).
            names = getattr(request.app.state, "local_names", {})
            allowed = {slot for (tenant, learner), slot in slots.items()
                       if tenant == who["tenant_id"]
                       and (tenant, learner) in names}
            rows = [row for row in rows if row["view"] in allowed]
        return {"enabled": True, "day": today_shanghai().isoformat(),
                "rows": rows}

    return router
