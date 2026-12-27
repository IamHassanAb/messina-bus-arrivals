"""Compare the JavaScript engine with the Python reference.

    python tests/parity.py path/to/gtfs.zip      # every stop, at times around the calendar's edges
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "reference"), str(ROOT / "scripts")]

from build_snapshot import build_snapshot  # noqa: E402
from gtfs_arrivals import Timetable  # noqa: E402

TIMES = ["00:10:00", "04:30:00", "07:59:00", "08:00:00", "13:15:00", "23:50:00"]


def compare(zip_path: Path, days: list[str], times: list[str] = TIMES) -> tuple[int, list]:
    """Returns (number of queries, mismatches) over every stop."""
    snapshot = build_snapshot(zip_path.read_bytes())
    reference = Timetable(str(zip_path))
    queries, expected = [], []
    for stop in sorted(snapshot["stops"]):
        for day in days:
            for time in times:
                # Naive datetimes are Rome wall-clock time, as in the browser engine.
                now = datetime.fromisoformat(f"{day}T{time}")
                midnight = datetime.combine(now.date(), datetime.min.time())
                secs = int((now - midnight).total_seconds())
                queries.append({"stop": stop, "date": day, "secs": secs})
                expected.append([
                    [a.trip_id, a.route, a.headsign, a.service_date.isoformat(), a.stop_sequence,
                     int((a.scheduled.replace(tzinfo=None) - midnight).total_seconds())]
                    for a in reference.next_arrivals(stop, now)])
    with tempfile.TemporaryDirectory() as folder:
        snapshot_path = Path(folder, "snapshot.json")
        queries_path = Path(folder, "queries.json")
        snapshot_path.write_text(json.dumps(snapshot), "utf-8")
        queries_path.write_text(json.dumps(queries), "utf-8")
        output = subprocess.run(
            ["node", str(ROOT / "tests" / "run_engine.mjs"), str(snapshot_path), str(queries_path)],
            check=True, capture_output=True).stdout
    actual = json.loads(output)
    mismatches = [(q, e, a) for q, e, a in zip(queries, expected, actual, strict=True) if e != a]
    return len(queries), mismatches


def main() -> int:
    zip_path = Path(sys.argv[1])
    meta = build_snapshot(zip_path.read_bytes())["meta"]
    end = date.fromisoformat(meta["valid_to"])
    # A week before the end (all weekdays, holidays) and the days just past it.
    days = [(end + timedelta(days=offset)).isoformat() for offset in range(-12, 3)]
    count, mismatches = compare(zip_path, days)
    print(f"{count} queries, {len(mismatches)} mismatches, days {days[0]} to {days[-1]}")
    for query, expected, actual in mismatches[:3]:
        print(query, "\n  reference:", expected[:3], "\n  engine:   ", actual[:3])
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main())
