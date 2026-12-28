"""Next arrivals at one stop, computed from a static GTFS zip (+ optional GTFS-RT delays).

    python gtfs_arrivals.py messina-gtfs.zip 103                  # now, Europe/Rome
    python gtfs_arrivals.py messina-gtfs.zip 103 --at 2026-12-22T11:14:35 --limit 8

Standard library only. Reads the zip directly (no extraction needed).

How it works
------------
* stop_times are indexed once by stop_id (load ~1 s, 96k rows).
* A trip runs on a *service date* when calendar.txt says so for that weekday/date
  range, adjusted by calendar_dates.txt (1 = added, 2 = removed).
* GTFS times are "seconds after midnight of the service date" and go past 24:00:00
  (the feed has times up to 32:34). So at 01:10 on Tuesday we must also look at
  *Monday's* service day for times >= 25:10. We scan yesterday, today and tomorrow.
* Times are added to local midnight as wall-clock seconds. That is off by 1 h only on the two
  DST-change nights, for trips running past 03:00 (spec says 'noon minus 12 h'); ignored here.
* A board shows departures, so the last stop of a trip is skipped, as is any stop that
  forbids boarding (pickup_type = 1).
* Realtime: `apply_delays()` shifts a scheduled arrival by a per-trip delay using GTFS-RT
  propagation rules (a delay at stop N applies to every later stop until the next update).
"""
from __future__ import annotations

import argparse
import bisect
import csv
import io
import zipfile
from collections import defaultdict
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta

try:
    from zoneinfo import ZoneInfo
    ROME = ZoneInfo("Europe/Rome")      # Windows needs: pip install tzdata
except Exception:                        # pragma: no cover
    ROME = None

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def hms(s: str) -> int:
    h, m, sec = s.split(":")
    return int(h) * 3600 + int(m) * 60 + int(sec)


@dataclass(frozen=True)
class Arrival:
    trip_id: str
    route: str                 # route_short_name, e.g. "3 BIS"
    headsign: str
    service_date: date
    stop_sequence: int
    scheduled: datetime        # tz-aware
    expected: datetime         # == scheduled unless a realtime delay was applied
    realtime: bool = False

    @property
    def delay_s(self) -> int:
        return int((self.expected - self.scheduled).total_seconds())


class Timetable:
    def __init__(self, zip_path: str):
        with zipfile.ZipFile(zip_path) as z:
            def rows(name):
                with z.open(name) as f:
                    yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline=""))
            self.stops = {r["stop_id"]: r for r in rows("stops.txt")}
            self.routes = {r["route_id"]: r["route_short_name"] for r in rows("routes.txt")}
            self.trips = {r["trip_id"]: r for r in rows("trips.txt")}
            self.calendar = {r["service_id"]: r for r in rows("calendar.txt")}
            self.exceptions: dict[tuple[str, str], int] = {}
            if "calendar_dates.txt" in z.namelist():
                for r in rows("calendar_dates.txt"):
                    self.exceptions[(r["service_id"], r["date"])] = int(r["exception_type"])
            # stop_id -> sorted [(dep_secs, arr_secs, trip_id, stop_sequence)]
            self.by_stop: dict[str, list] = defaultdict(list)
            self.last_seq: dict[str, int] = {}
            for r in rows("stop_times.txt"):
                seq = int(r["stop_sequence"])
                if seq > self.last_seq.get(r["trip_id"], -1):
                    self.last_seq[r["trip_id"]] = seq
                if r["pickup_type"] == "1":          # no boarding
                    continue
                dep = hms(r["departure_time"] or r["arrival_time"])
                arr = hms(r["arrival_time"] or r["departure_time"])
                self.by_stop[r["stop_id"]].append((dep, arr, r["trip_id"], seq))
        for stop, lst in self.by_stop.items():
            self.by_stop[stop] = sorted(e for e in lst if e[3] != self.last_seq[e[2]])
        ends = [r["end_date"] for r in self.calendar.values()]
        self.calendar_end = max(ends) if ends else None

    # -- service calendar ---------------------------------------------------
    def service_active(self, service_id: str, d: date) -> bool:
        key = d.strftime("%Y%m%d")
        exc = self.exceptions.get((service_id, key))
        if exc == 1:
            return True
        if exc == 2:
            return False
        c = self.calendar.get(service_id)
        return bool(c and c["start_date"] <= key <= c["end_date"] and c[WEEKDAYS[d.weekday()]] == "1")

    # -- main query ----------------------------------------------------------
    def next_arrivals(self, stop_id: str, now: datetime, limit: int = 8,
                      grace_s: int = 0, horizon_h: int = 24) -> list[Arrival]:
        """Scheduled departures from `stop_id`, soonest first. `now` must be tz-aware (or naive Rome)."""
        if now.tzinfo is None and ROME is not None:
            now = now.replace(tzinfo=ROME)
        entries = self.by_stop.get(stop_id, [])
        out: list[Arrival] = []
        lo_cut = now - timedelta(seconds=grace_s)
        hi_cut = now + timedelta(hours=horizon_h)
        for offset in (-1, 0, 1):
            sd = now.date() + timedelta(days=offset)
            midnight = datetime.combine(sd, datetime.min.time(), tzinfo=now.tzinfo)
            lo = int((lo_cut - midnight).total_seconds())      # wall-clock arithmetic (same tzinfo)
            i = bisect.bisect_left(entries, (lo,))
            for dep, arr, trip_id, seq in entries[i:]:
                t = midnight + timedelta(seconds=dep)
                if t > hi_cut:
                    break
                trip = self.trips[trip_id]
                if not self.service_active(trip["service_id"], sd):
                    continue
                out.append(Arrival(trip_id, self.routes[trip["route_id"]], trip["trip_headsign"],
                                   sd, seq, t, t))
        out.sort(key=lambda a: (a.scheduled, a.route))
        return out[:limit]


# GTFS-RT overlay ---------------------------------------------------------------
def apply_delays(arrivals: list[Arrival], trip_updates: dict[str, list[tuple[int, int]]]) -> list[Arrival]:
    """trip_updates: trip_id -> [(stop_sequence, delay_seconds), ...] taken from stop_time_updates.

    GTFS-RT propagation: the delay of the latest update at or before this stop_sequence applies;
    if every update is *after* this stop, we have no information (stay scheduled).
    """
    out = []
    for a in arrivals:
        ups = sorted(trip_updates.get(a.trip_id, []))
        delay = None
        for seq, d in ups:
            if seq <= a.stop_sequence:
                delay = d
            else:
                break
        if delay is None:
            out.append(a)
        else:
            out.append(replace(a, expected=a.scheduled + timedelta(seconds=delay), realtime=True))
    out.sort(key=lambda a: (a.expected, a.route))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("zip")
    ap.add_argument("stop_id")
    ap.add_argument("--at", help="ISO local time, default now")
    ap.add_argument("--limit", type=int, default=8)
    a = ap.parse_args()
    tt = Timetable(a.zip)
    if a.stop_id not in tt.stops:
        raise SystemExit(f"stop {a.stop_id} not in timetable")
    now = datetime.fromisoformat(a.at) if a.at else datetime.now(ROME)
    s = tt.stops[a.stop_id]
    print(f"{a.stop_id}  {s['stop_name']}  ({s['stop_desc']})   at {now:%Y-%m-%d %H:%M:%S}")
    if tt.calendar_end and now.strftime("%Y%m%d") > tt.calendar_end:
        print(f"!! timetable calendars ended {tt.calendar_end}")
    for x in tt.next_arrivals(a.stop_id, now, a.limit):
        print(f"  {x.scheduled:%H:%M}  {x.route:<8} -> {x.headsign}   (trip {x.trip_id}, service day {x.service_date})")


if __name__ == "__main__":
    main()
