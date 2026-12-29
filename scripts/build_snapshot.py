"""Build web/public/data/snapshot.json from BusOne's timetable (format: docs/DATA-CONTRACT.md).

    python scripts/build_snapshot.py                      # download and build
    python scripts/build_snapshot.py --zip gtfs.zip       # build from a local file

Standard library only. A failed validation gate exits non-zero and writes nothing.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from build_paths import build_paths

# Holidays ATM's calendar adds the holiday service on without taking the weekday one off, so that
# both would show (docs/DECISIONS.md, 047). One per date, checked by hand: nothing is guessed.
FORGOTTEN_HOLIDAYS = ("2027-01-01",)

BASE_URL = "https://proxy.busone.app/messina/"
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "data" / "snapshot.json"
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

# The feed's long stop names come from expanding abbreviations with find-and-replace, which also
# hit them inside words: "ss" became "stat. SS" (Messina reads "Mestat. SSina") and "sp" became
# "st. pr. SP". These put the words back and leave road numbers alone. Order matters.
NAME_REPAIRS = [(re.compile(pattern), repair) for pattern, repair in (
    (r"stat\. SSant\.", "SS."),             # SS. Annunziata
    (r"(?<=FF)stat\. SS(?! ?\d)", "SS"),     # FFSS, the state railway
    (r"(?<=[A-Za-z])stat\. SS(?! ?\d)", "ss"),
    (r"st\. pr\. SPA\b", "SpA"),
    (r"(?<=[A-Za-z])st\. pr\. SP(?!\.? ?\d)", "sp"),
    (r"st\. pr\. SP(?=[a-z])", "Sp"),
    (r"st\. pr\. SP(?!\.? ?\d)", "SP"),     # no road number follows
    (r"(?<=[a-z])(?=Superiore)", " "),      # "FaroSuperiore"
)]


class GateError(Exception):
    """The source data failed a validation gate."""


def download(name: str) -> bytes:
    client = os.environ.get("BUSONE_CLIENT", "messina-bus-arrivals")
    request = urllib.request.Request(BASE_URL + name, headers={
        "User-Agent": client,  # BusOne answers 403 to Python's default
        "X-BusOne-Client": client,
        "X-BusOne-Use": "personal",
    })
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def iso(yyyymmdd: str) -> str:
    return datetime.strptime(yyyymmdd, "%Y%m%d").date().isoformat()


def seconds(hms: str) -> int:
    h, m, s = hms.split(":")
    return int(h) * 3600 + int(m) * 60 + int(s)


def stop_name(row: dict) -> str:
    """The long name with the source's bad expansions undone, or else the short one."""
    name = row.get("stop_desc") or ""
    for pattern, repair in NAME_REPAIRS:
        name = pattern.sub(repair, name)
    return (name or row["stop_name"]).strip()


def colour(value: str, default: str) -> str:
    return "#" + (value or default).lower()


def build_snapshot(zip_bytes: bytes, status: dict | None = None,
                   built_at: datetime | None = None) -> dict:
    built_at = built_at or datetime.now(timezone.utc)
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        def rows(name: str, required: bool = True) -> list[dict]:
            if name not in z.namelist():
                if required:
                    raise GateError(f"{name} is missing")
                return []
            with z.open(name) as f:
                return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline="")))

        stops = {r["stop_id"]: [stop_name(r),
                                round(float(r["stop_lat"]), 6), round(float(r["stop_lon"]), 6)]
                 for r in rows("stops.txt")}
        routes = {r["route_id"]: [r["route_short_name"], r.get("route_long_name", ""),
                                  colour(r.get("route_color", ""), "ffffff"),
                                  colour(r.get("route_text_color", ""), "000000")]
                  for r in rows("routes.txt")}
        trips = {r["trip_id"]: [r["route_id"], r["service_id"], r.get("trip_headsign", "")]
                 for r in rows("trips.txt")}
        calendar_rows = rows("calendar.txt")
        calendar = {r["service_id"]: ["".join(r[d] for d in WEEKDAYS),
                                      iso(r["start_date"]), iso(r["end_date"])]
                    for r in calendar_rows}
        calendar_dates: dict[str, dict[str, int]] = {}
        for r in rows("calendar_dates.txt", required=False):
            calendar_dates.setdefault(iso(r["date"]), {})[r["service_id"]] = int(r["exception_type"])
        stop_times = rows("stop_times.txt")
        feed_info = rows("feed_info.txt", required=False)

    for name, table in (("stops", stops), ("routes", routes), ("trips", trips),
                        ("stop_times", stop_times), ("calendar", calendar)):
        if not table:
            raise GateError(f"{name} is empty")

    services = set(calendar) | {s for day in calendar_dates.values() for s in day}
    for trip_id, (route_id, service_id, _) in trips.items():
        if route_id not in routes:
            raise GateError(f"trip {trip_id} uses unknown route {route_id}")
        if service_id not in services:
            raise GateError(f"trip {trip_id} uses unknown service {service_id}")

    last_sequence: dict[str, int] = {}
    for r in stop_times:
        if r["trip_id"] not in trips:
            raise GateError(f"stop_times uses unknown trip {r['trip_id']}")
        if r["stop_id"] not in stops:
            raise GateError(f"stop_times uses unknown stop {r['stop_id']}")
        sequence = int(r["stop_sequence"])
        last_sequence[r["trip_id"]] = max(sequence, last_sequence.get(r["trip_id"], -1))

    departures: dict[str, list] = {}
    # Nobody boards at a trip's last stop, so it is no departure; a journey still ends there.
    for r in stop_times:
        sequence = int(r["stop_sequence"])
        if sequence == last_sequence[r["trip_id"]]:
            arrival = seconds(r["arrival_time"] or r["departure_time"])
            trips[r["trip_id"]] += [r["stop_id"], arrival, sequence]
            continue
        if r.get("pickup_type") == "1":
            continue
        departure = seconds(r["departure_time"] or r["arrival_time"])
        arrival = seconds(r["arrival_time"] or r["departure_time"])
        departures.setdefault(r["stop_id"], []).append((departure, arrival, r["trip_id"], sequence))
    # A trip that calls nowhere has no end to name, and no departure that could mention it.
    trips = {trip_id: trip for trip_id, trip in trips.items() if trip_id in last_sequence}
    # Same order as the Python reference, so ties list identically.
    departures = {stop: [[d, trip, seq] for d, _, trip, seq in sorted(entries)]
                  for stop, entries in sorted(departures.items())}

    dates = [day for day, entry in calendar_dates.items() if 1 in entry.values()]
    valid_from = min([c[1] for c in calendar.values()] + dates)
    valid_to = max([c[2] for c in calendar.values()] + dates)
    provisional = bool((status or {}).get("calendar", {}).get("provisional")) or any(
        "provisional" in r.get("feed_version", "") for r in feed_info)

    return {
        "format": 2,
        "meta": {
            "built_at": built_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source_sha256": hashlib.sha256(zip_bytes).hexdigest(),
            "valid_from": valid_from,
            "valid_to": valid_to,
            "provisional": provisional,
        },
        "stops": stops,
        "routes": routes,
        "trips": trips,
        "departures": departures,
        "calendar": calendar,
        "calendar_dates": calendar_dates,
    }


def correct_holidays(snapshot: dict) -> None:
    """
    Takes the weekday service off a forgotten holiday, and names the dates so the app can say so.
    Does nothing once the feed adds or removes that service itself.
    """
    corrected = []
    for day in FORGOTTEN_HOLIDAYS:
        services = snapshot["calendar_dates"].get(day, {})
        if services.get("festivo") == 1 and "feriale" not in services:
            services["feriale"] = 2
            corrected.append(day)
    snapshot["meta"]["corrected"] = corrected


def timetable_end(snapshot: dict) -> str:
    """The last day of the weekly calendars. Dates added one by one do not extend it."""
    return max(end for _, _, end in snapshot["calendar"].values())


def check_not_expired(snapshot: dict, today: str) -> None:
    if timetable_end(snapshot) < today:
        raise GateError(f"timetable ended on {timetable_end(snapshot)}")


def write(path: Path, data: dict) -> None:
    """Whole or not at all: a reader never sees half a file."""
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    temporary.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--zip", type=Path, help="local gtfs.zip instead of downloading")
    parser.add_argument("--status", type=Path, help="local status.json (only with --zip)")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--allow-expired", action="store_true",
                        help="publish even if the timetable has ended (used for code deploys)")
    args = parser.parse_args()

    try:
        if args.zip:
            zip_bytes = args.zip.read_bytes()
            status = json.loads(args.status.read_text("utf-8")) if args.status else None
        else:
            zip_bytes = download("gtfs.zip")
            status = json.loads(download("status.json"))
        snapshot = build_snapshot(zip_bytes, status)
        correct_holidays(snapshot)
        if not args.allow_expired:
            check_not_expired(snapshot, datetime.now(timezone.utc).date().isoformat())
    except (GateError, OSError, KeyError, ValueError, zipfile.BadZipFile) as error:
        print(f"build failed: {type(error).__name__}: {error}", file=sys.stderr)
        return 1

    args.out.parent.mkdir(parents=True, exist_ok=True)
    write(args.out, snapshot)
    # The lines' paths only draw journeys on the map: trouble with them must not hold back the times.
    try:
        paths = build_paths(zip_bytes)
    except Exception as error:  # noqa: BLE001  (a damaged member can fail in many ways)
        print(f"no line paths: {type(error).__name__}: {error}", file=sys.stderr)
        paths = {"format": 1, "source_sha256": snapshot["meta"]["source_sha256"], "paths": [], "trips": {}}
    write(args.out.with_name("paths.json"), paths)
    print(f"wrote {len(paths['paths'])} line paths for {len(paths['trips'])} trips")
    meta = snapshot["meta"]
    print(f"wrote {args.out}: {len(snapshot['stops'])} stops, {len(snapshot['trips'])} trips, "
          f"valid {meta['valid_from']} to {meta['valid_to']}, provisional={meta['provisional']}, corrected={meta['corrected']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
