#!/usr/bin/env python3
"""Print the P0 weekly metrics dashboard from aggregate counters.

Usage: python3 scripts/metrics_report.py COUNTERS.json [--redesign-week 2027-W03]
The counters file holds weekly aggregates only (see docs/METRICS.md);
this script never sees per-student data because none is stored.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import metrics  # noqa: E402


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("counters", help="CS_METRICS_STORE counters JSON file")
    parser.add_argument("--redesign-week", help="first post-redesign ISO week, e.g. 2027-W03")
    parser.add_argument("--json", action="store_true", help="emit JSON instead of a table")
    args = parser.parse_args(argv)
    # Same validation as the teacher API: dashboard() compares week strings
    # lexicographically, so a typo like 2027-W99 or 2027-3 would silently
    # mislabel every week baseline/post_redesign instead of failing.
    if args.redesign_week is not None and not metrics.valid_week(args.redesign_week):
        parser.error("--redesign-week must be a valid ISO week such as 2027-W03")
    try:
        counters = metrics.Counters.from_json(
            Path(args.counters).read_text(encoding='utf-8'))
    except (OSError, ValueError, RecursionError) as exc:
        parser.error(f"cannot read counters file: {exc}")
    report = metrics.dashboard(counters, args.redesign_week)
    if args.json:
        print(json.dumps(report, indent=2))
        return
    print("week      period         north-star  ttfa-med  daily%  fb->corr%  nextwk%  delayed%  return%  backlog  tch-min/sub")
    for row in report["weeks"]:
        ttfa = row["time_to_first_action_median"]
        def pct(value):
            return "  n/a " if value is None else f"{value * 100:5.1f}%"
        north = row["north_star_delayed_wins_per_active_student"]
        teacher_time = (row.get("teacher_time") or {}).get("overall") or {}
        tch = teacher_time.get("approx_minutes_per_submission")
        print(f"{row['week']}  {row['period']:<14} "
              f"{'n/a' if north is None else format(north, '.2f'):>8}    "
              f"{(ttfa['bucket'] if ttfa else 'n/a'):>7}  "
              f"{pct(row['daily_completion_rate'])}  {pct(row['feedback_to_correction_rate'])}    "
              f"{pct(row['next_week_success_rate'])}  {pct(row['delayed_success_rate'])}  "
              f"{pct(row['return_after_gap_rate'])}  "
              f"{row['backlog_median'] if row['backlog_median'] is not None else 'n/a':>7}  "
              f"{'n/a' if tch is None else format(tch, '.2f'):>11}")
    print(report["note"])


if __name__ == "__main__":
    main()
