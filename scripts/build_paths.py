"""The way each bus runs, for drawing a journey on the map (format: docs/DATA-CONTRACT.md).

Built beside the timetable by build_snapshot.py. Each distinct path is a line cut at its stops,
so the browser only has to take the piece between two of them. Standard library only.
"""
from __future__ import annotations

import csv
import hashlib
import io
import math
import zipfile
from bisect import bisect_left, bisect_right

SCALE = 100_000         # degrees become whole numbers, about 1.1 m apart
TOLERANCE = 5.0         # metres a drawn line may stray from the feed's
AROUND = 400.0          # metres searched either side of where the feed says a stop is,
STRETCH = 0.08          # and this share more, as its distances and its lines differ a little
FAR = 150.0             # metres: a stop this far from its line is counted, for the daily check
METRES_PER_DEGREE = 111_195.0


def _flat(point: tuple, east: float) -> tuple:
    """Metres on a flat map, good enough across one city."""
    return point[1] * METRES_PER_DEGREE * east, point[0] * METRES_PER_DEGREE


def _nearest(p: tuple, a: tuple, b: tuple) -> float:
    """How far along from a to b, from 0 to 1, lies the point nearest to p."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = dx * dx + dy * dy
    return 0.0 if not length else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))


def _between(a: tuple, b: tuple, f: float) -> tuple:
    return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f


def _place(flat: list, along: list, stop: tuple, low: float, high: float) -> tuple:
    """The point between `low` and `high` nearest the stop: how far off, its segment, share and metres along."""
    best = None
    first = max(0, bisect_left(along, low) - 1)
    last = min(len(flat) - 2, bisect_right(along, high) - 1)
    for i in range(first, max(first, last) + 1):
        span = along[i + 1] - along[i]
        f = _nearest(stop, flat[i], flat[i + 1])
        at = min(max(along[i] + f * span, low), high)
        f = (at - along[i]) / span if span else 0.0
        f = max(0.0, min(1.0, f))
        away = math.dist(stop, _between(flat[i], flat[i + 1], f))
        if best is None or away < best[0]:
            best = (away, i, f, along[i] + f * span)
    return best


def _simplify(points: list, east: float) -> list:
    """Douglas-Peucker: drops points that lie within TOLERANCE of the line without them."""
    flat = [_flat(p, east) for p in points]
    keep = {0, len(points) - 1}
    pieces = [(0, len(points) - 1)]
    while pieces:
        start, end = pieces.pop()
        widest, at = TOLERANCE, None
        for i in range(start + 1, end):
            f = _nearest(flat[i], flat[start], flat[end])
            away = math.dist(flat[i], _between(flat[start], flat[end], f))
            if away > widest:
                widest, at = away, i
        if at is not None:
            keep.add(at)
            pieces += [(start, at), (at, end)]
    return [points[i] for i in sorted(keep)]


def cut(points: list, stops: list) -> tuple:
    """
    The line simplified and cut at its stops. `points` are (lat, lon); `stops` are
    ((lat, lon), kilometres along or None) in the order the bus calls. Returns the new points,
    for each stop the index of the point where the line passes it, and how many are far off it.
    """
    east = math.cos(math.radians(points[0][0]))
    flat = [_flat(p, east) for p in points]
    along = [0.0]
    for a, b in zip(flat, flat[1:]):
        along.append(along[-1] + math.dist(a, b))
    cuts = []  # (segment, share of it)
    reached = 0.0
    far = 0
    for stop, kilometres in stops:
        low, high = reached, along[-1]
        if kilometres is not None:
            hint = kilometres * 1000
            reach = AROUND + hint * STRETCH
            low = min(max(reached, hint - reach), along[-1])
            high = max(low, min(along[-1], hint + reach))
        away, segment, share, reached = _place(flat, along, _flat(stop, east), low, high)
        far += away > FAR
        cuts.append((segment, share))

    line, at = [], []
    previous = None
    for segment, share in cuts:
        here = _between(points[segment], points[segment + 1], share)
        if previous is None:
            piece = [here]
        else:
            before, _ = previous
            piece = [_between(points[before], points[before + 1], previous[1]),
                     *points[before + 1:segment + 1], here]
            piece = _simplify(piece, east)
        line += piece if not line else piece[1:]
        at.append(len(line) - 1)
        previous = (segment, share)
    return line, at, far


def _encode(points: list) -> list:
    """Each point as its step from the one before, in whole numbers."""
    out, before = [], (0, 0)
    for lat, lon in points:
        here = (round(lat * SCALE), round(lon * SCALE))
        out += [here[0] - before[0], here[1] - before[1]]
        before = here
    return out


def build_paths(zip_bytes: bytes) -> dict:
    """`trips` gives each trip's place in `paths`. Trips without a usable line are left out."""
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        def rows(name: str):
            if name not in z.namelist():
                return []
            with z.open(name) as f:
                return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline="")))

        shapes: dict = {}
        for r in rows("shapes.txt"):
            shapes.setdefault(r["shape_id"], []).append(
                (int(r["shape_pt_sequence"]), float(r["shape_pt_lat"]), float(r["shape_pt_lon"])))
        stops = {r["stop_id"]: (float(r["stop_lat"]), float(r["stop_lon"])) for r in rows("stops.txt")}
        calls: dict = {}
        for r in rows("stop_times.txt"):
            kilometres = r.get("shape_dist_traveled")
            calls.setdefault(r["trip_id"], []).append(
                (int(r["stop_sequence"]), r["stop_id"], float(kilometres) if kilometres else None))
        shape_of = {r["trip_id"]: r.get("shape_id") for r in rows("trips.txt")}

    lines = {key: [(lat, lon) for _, lat, lon in sorted(points)] for key, points in shapes.items()}
    paths, trips, seen = [], {}, {}
    far = 0
    for trip_id, its_calls in calls.items():
        points = lines.get(shape_of.get(trip_id))
        if not points or len(points) < 2:
            continue
        its_calls.sort()
        # Trips that call at the same stops along the same line share one path.
        key = (shape_of[trip_id], tuple((sequence, stop) for sequence, stop, _ in its_calls))
        if key not in seen:
            line, at, strays = cut(points, [(stops[stop], km) for _, stop, km in its_calls])
            far += strays
            seen[key] = len(paths)
            paths.append({"line": _encode(line), "seq": [sequence for sequence, _, _ in its_calls], "at": at})
        trips[trip_id] = seen[key]

    return {
        "format": 1,
        "source_sha256": hashlib.sha256(zip_bytes).hexdigest(),
        "paths": paths,
        "trips": trips,
        "far": far,
    }
