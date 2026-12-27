"""Are the outside services still what the app expects? Run daily, so a change is noticed.

    python scripts/check_sources.py

Checks BusOne's timetable and live feeds, the pinned map library and the map styles.
Reads them once each. Standard library and Node; exits non-zero and lists what drifted.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
import sys
import tempfile
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "scripts"), str(ROOT / "tests")]

from build_snapshot import build_snapshot, check_not_expired, download  # noqa: E402
from parity import compare  # noqa: E402

MAX_FEED_AGE = 300  # seconds; well past the 60 the app accepts, so only real trouble fails
MIN_JOINED = 0.9    # share of live trips that must exist in the timetable
TRIES = 3           # a map host has refused GitHub once and answered minutes later
RETRY_AFTER = 20    # seconds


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


def library_problems() -> list[str]:
    source = (ROOT / "site" / "map.js").read_text(encoding="utf-8")
    constant = lambda name: re.search(rf"const {name} = '([^']+)'", source)[1]  # noqa: E731
    found = []
    # Each address on its own, so that one refusal does not hide the rest.
    for file, pinned in (("maplibre-gl.js", "SCRIPT_HASH"), ("maplibre-gl.css", "STYLE_HASH")):
        try:
            digest = base64.b64encode(hashlib.sha256(fetch(constant("LIBRARY") + file)).digest()).decode()
            if f"sha256-{digest}" != constant(pinned):
                found.append(f"{file} no longer matches the hash in map.js, so browsers will refuse it")
        except OSError as error:
            found.append(str(error))
    for style in ("liberty", "dark"):
        try:
            json.loads(fetch(constant("TILE_STYLES") + style))["layers"]
        except (OSError, ValueError, KeyError) as error:
            found.append(f"{style} map style: {error}")
    return found


def timetable_problems() -> tuple[list[str], dict]:
    zip_bytes = download("gtfs.zip")
    snapshot = build_snapshot(zip_bytes, json.loads(download("status.json")))
    found = []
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
    steps = [("timetable", None), ("trip-updates", None), ("vehicle-positions", None), ("map", None)]
    for name, _ in steps:
        try:
            if name == "timetable":
                problems, trips = timetable_problems()
            elif name == "map":
                problems = library_problems()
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
