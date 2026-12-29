"""Are the outside services still what the app expects? Run daily, so a change is noticed.

    python scripts/check_sources.py

Checks BusOne's timetable, live feeds and notices, and the map styles.
Reads them once each. Standard library and Node; exits non-zero and lists what drifted.
"""
from __future__ import annotations

import csv
import io
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "scripts"), str(ROOT / "tests")]

from build_paths import build_paths  # noqa: E402
from build_snapshot import build_snapshot, check_not_expired, download  # noqa: E402
from parity import compare  # noqa: E402

MAX_FEED_AGE = 300  # seconds; well past the 60 the app accepts, so only real trouble fails
MIN_JOINED = 0.9    # share of live trips that must exist in the timetable
TRIES = 3           # a map host has refused GitHub once and answered minutes later
RETRY_AFTER = 20    # seconds
NOTICES_URL = "wss://proxy.busone.app/messina/ws"
# Node has a WebSocket of its own; Python's standard library does not.
HEAR_NOTICE = """
const socket = new WebSocket(process.argv[1]);
const end = (code, why) => { if (why) console.log(why); process.exit(code); };
socket.onmessage = ({ data }) => {
  const notice = JSON.parse(data);
  if (notice.type === 'vehicle_positions' && Number.isInteger(notice.timestamp)) end(0);
};
socket.onerror = () => end(1, 'could not connect');
setTimeout(() => end(1, 'no vehicle_positions notice with a timestamp in 90 s'), 90000);
"""


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "messina-bus-arrivals source check"})
    for attempt in range(1, TRIES + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except OSError as error:  # includes HTTP errors, which don't say which address
            if attempt == TRIES:
                raise OSError(f"{url}: {error} ({TRIES} tries)") from error
            print(f"{url}: {error}; trying again")  # kept in the log even if the retry works
            time.sleep(RETRY_AFTER)


def feed_problems(name: str, feed: dict, trips: dict, now: float) -> list[str]:
    """What in a live feed no longer matches docs/DATA-CONTRACT.md. An empty feed is fine."""
    age = now - feed["header"]["timestamp"]
    found = [f"{name}: header is {age:.0f} s old"] if age > MAX_FEED_AGE else []
    ids = []
    for entity in feed.get("entity", []):
        try:
            if name == "trip-updates":
                update = entity["trip_update"]
                ids.append(update["trip"]["trip_id"])
                if update["trip"].get("schedule_relationship") != "CANCELED":
                    update["trip"]["start_date"]
                    for stop in update.get("stop_time_update", []):
                        stop["stop_sequence"]
            else:
                vehicle = entity["vehicle"]
                ids.append(vehicle["trip"]["trip_id"])
                vehicle["position"]["latitude"], vehicle["position"]["longitude"], vehicle["timestamp"]
        except (KeyError, TypeError) as error:
            return [*found, f"{name}: a field is missing ({error})"]
    joined = sum(trip in trips for trip in ids)
    if ids and joined / len(ids) < MIN_JOINED:
        found.append(f"{name}: only {joined} of {len(ids)} trips are in the timetable")
    if name == "vehicle-positions" and ids and not any(
            "current_stop_sequence" in e["vehicle"] for e in feed["entity"]):
        found.append(f"{name}: no vehicle reports a current_stop_sequence")
    return found


def notice_problems() -> list[str]:
    """Without the notices the app still works, only slower, so nothing else would tell."""
    heard = subprocess.run(["node", "-e", HEAR_NOTICE, NOTICES_URL], capture_output=True, text=True, timeout=120)
    return [] if heard.returncode == 0 else [f"notices: {(heard.stdout or heard.stderr).strip()}"]


def map_problems() -> list[str]:
    source = (ROOT / "web" / "src" / "map" / "stopMap.js").read_text(encoding="utf-8")
    styles = re.search(r"const TILE_STYLES = '([^']+)'", source)[1]
    found = []
    # Each address on its own, so that one refusal does not hide the rest.
    for style in ("liberty", "dark"):
        try:
            json.loads(fetch(styles + style))["layers"]
        except (OSError, ValueError, KeyError) as error:
            found.append(f"{style} map style: {error}")
    return found


def assumption_problems(zip_bytes: bytes) -> list[str]:
    """What the route finder takes for granted about stop times (docs/JOURNEY-RULES.md)."""
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z, z.open("stop_times.txt") as file:
        rows = list(csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig", newline="")))
    ends: dict[str, tuple[int, int]] = {}  # trip -> its first and last stop_sequence
    for r in rows:
        sequence = int(r["stop_sequence"])
        first, last = ends.get(r["trip_id"], (sequence, sequence))
        ends[r["trip_id"]] = (min(first, sequence), max(last, sequence))
    waits = boarding = alighting = 0
    for r in rows:
        first, last = ends[r["trip_id"]]
        sequence = int(r["stop_sequence"])
        waits += bool(r["arrival_time"] and r["departure_time"] and r["arrival_time"] != r["departure_time"])
        boarding += r.get("pickup_type") == "1" and sequence != last
        alighting += r.get("drop_off_type") == "1" and sequence != first
    return [f"journeys: {count} stop times {what}" for count, what in (
        (waits, "leave after they arrive"),
        (boarding, "forbid boarding before the last stop"),
        (alighting, "forbid alighting after the first stop")) if count]


def path_problems(zip_bytes: bytes, trips: int) -> list[str]:
    """The lines' paths, which draw journeys on the map (docs/DATA-CONTRACT.md)."""
    paths = build_paths(zip_bytes)
    calls = sum(len(path["seq"]) for path in paths["paths"])
    found = []
    if len(paths["trips"]) < 0.9 * trips:
        found.append(f"line paths: only {len(paths['trips'])} of {trips} trips have one")
    # About 1 in 400 on 28 Dec 2026. Many more would mean the feed's distances no longer mean kilometres.
    if paths["far"] > 0.02 * calls:
        found.append(f"line paths: {paths['far']} of {calls} stops are far from their line")
    return found


def timetable_problems() -> tuple[list[str], dict]:
    zip_bytes = download("gtfs.zip")
    snapshot = build_snapshot(zip_bytes, json.loads(download("status.json")))
    found = assumption_problems(zip_bytes) + path_problems(zip_bytes, len(snapshot["trips"]))
    today = datetime.now(timezone.utc).date()
    try:
        check_not_expired(snapshot, today.isoformat())
    except Exception as error:  # noqa: BLE001  (reported with the rest)
        found.append(str(error))
    # The browser's arithmetic must still agree with the Python reference on the real data.
    end = date.fromisoformat(snapshot["meta"]["valid_to"])
    days = sorted({(day + timedelta(days=n)).isoformat() for day in (today, end) for n in (-1, 0, 1)})
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder, "gtfs.zip")
        path.write_bytes(zip_bytes)
        count, mismatches = compare(path, days)
    if mismatches:
        found.append(f"engine and reference disagree in {len(mismatches)} of {count} queries")
    return found, snapshot["trips"]


def main() -> int:
    found, trips = [], {}
    steps = [("timetable", None), ("trip-updates", None), ("vehicle-positions", None), ("notices", None), ("map", None)]
    for name, _ in steps:
        try:
            if name == "timetable":
                problems, trips = timetable_problems()
            elif name == "notices":
                problems = notice_problems()
            elif name == "map":
                problems = map_problems()
            else:
                problems = feed_problems(name, json.loads(download(f"{name}.json")), trips, time.time())
        except Exception as error:  # noqa: BLE001  (one broken source must not hide the others)
            problems = [f"{name}: {type(error).__name__}: {error}"]
        print(f"{name}: {'ok' if not problems else 'DRIFT'}")
        found += problems
    for problem in found:
        print(f"  - {problem}", file=sys.stderr)
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
