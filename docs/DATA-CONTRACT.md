# Data contract

Status: draft v0.1 · 2026-12-27 · What the build job publishes and how the browser reads it and the live feed. Arrival logic is in [ARRIVAL-RULES](ARRIVAL-RULES.md).

## Published files

| File | Made by | Read |
|---|---|---|
| `data/snapshot.json` | Build job | On load |
| `data/paths.json` | Build job | When there is first a journey to draw |
| `data/config.json` | Committed by hand | On load, not from cache |

## Snapshot (illustrative values)

```json
{
  "format": 2,
  "meta": {
    "built_at": "2026-12-27T03:00:00Z",
    "source_sha256": "…",
    "valid_from": "2026-08-01",
    "valid_to": "2027-01-02",
    "provisional": true,
    "corrected": ["2027-01-01"]
  },
  "stops": { "103": ["Via Cesare Battisti - Università", 38.19, 15.55] },
  "routes": { "1N": ["1N", "long name", "#000000", "#ffffff"] },
  "trips": { "17360": ["1N", "feriale", "P.zzo Satellite", "2210", 53100, 31] },
  "departures": { "103": [[51600, "17360", 4]] },
  "calendar": { "feriale": ["1111110", "2026-08-01", "2026-12-31"] },
  "calendar_dates": { "2026-12-25": { "festivo": 1, "feriale": 2 } }
}
```

- `stops`: name (the feed's `stop_desc`, with its bad expansions undone), latitude, longitude.
- `routes`: short name, long name, colour, text colour.
- `trips`: route, service, headsign, then the last stop, the arrival there in seconds from service-day midnight, and its `stop_sequence`.
- `departures`: per stop, `[seconds from service-day midnight, trip, stop_sequence]`, sorted. A trip's last stop is left out, as nobody boards there; `trips` names it.
- `calendar`: weekday flags Monday to Sunday, start, end.
- `calendar_dates`: 1 adds the service on that date, 2 removes it.
- `meta.corrected`: dates on which the build took the weekday service off because ATM's calendar forgot to (decision 047). The app says so on those days.

The host, Cloudflare Pages, is expected to compress the file in transit. The first build (27 Dec 2026) was 1.96 MB, or 0.56 MB compressed.

## Line paths
The way each bus runs, for drawing journeys (`scripts/build_paths.py`).

```json
{
  "format": 1,
  "source_sha256": "…",
  "paths": [{ "line": [3819000, 1555000, 40, 30], "seq": [1, 2], "at": [0, 1] }],
  "trips": { "17360": 0 },
  "far": 0
}
```

- `source_sha256`: that of the download it was made from. If it differs from the snapshot's, the app ignores the file.
- `paths`: one for each line shape and list of stops. `line` holds latitude and longitude in hundred-thousandths of a degree, the first pair as it is and each later one as the step from the one before. `seq` are the `stop_sequence` values, and `at` the point of `line` at each.
- `trips`: each trip's place in `paths`. A trip without a usable shape is left out, and the app joins its two stops with a faint straight line. The app also joins each stretch of a path to the two stops, as a few stand well off their line.
- `far`: how many stops lie more than 150 m from their line.

The build cuts each shape at its stops, looking for a stop near the distance the feed states for it (`shape_dist_traveled`, in kilometres), so that a line passing a stop twice is cut at the right pass. It then drops points that move the line by 5 m or less. On 28 Dec 2026: 300 paths, 384 KB, or 65 KB compressed.

## Live feed

`GET https://proxy.busone.app/messina/trip-updates.json` with headers `X-BusOne-Client: <project name and repository URL>` and `X-BusOne-Use: personal` (BusOne accepts `personal`, `nonprofit` or `commercial`).

| Field | Use |
|---|---|
| `header.timestamp` | Feed age; older than 60 s means `scheduled_only` |
| `entity[].trip_update.trip.trip_id`, `start_date` | Which trip on which service date |
| `trip.schedule_relationship` | `CANCELED` removes the trip |
| `vehicle.id` | Vehicle code |
| `stop_time_update[].stop_sequence` | Which stop on the trip |
| `stop_time_update[].arrival.time`, `delay`, `uncertainty` | Expected time |
| `stop_time_update[].schedule_relationship` | `NO_DATA` means keep the scheduled time |

Join on trip, service date (`start_date`) and `stop_sequence`, so today's prediction is never applied to the same trip on another day. All times are computed in Europe/Rome.

## Vehicle positions

`GET https://proxy.busone.app/messina/vehicle-positions.json`, same headers, fetched only while a stop and the map are on screen.

| Field (under `entity[].vehicle`) | Use |
|---|---|
| `trip.trip_id` | Which trip, so which line and headsign |
| `position.latitude`, `longitude`, `bearing` | Where to draw the bus and its arrow |
| `current_stop_sequence` | The stop it is heading to or standing at |
| `current_status` | `STOPPED_AT` means standing at that stop |
| `timestamp` | Age of the fix; older than 300 s is not drawn |

A bus is shown if its trip calls at the chosen place and `current_stop_sequence` is not past that call. A bus with no `current_stop_sequence` is left out, because there is no telling whether it has gone by. In one sample on 27 Dec, 4 of 12 had none.

## Notices

`wss://proxy.busone.app/messina/ws`, open only while a stop and the map are on a visible page. BusOne sends a line of JSON when a feed changes, often more than once:

```json
{ "type": "vehicle_positions", "timestamp": 1798420364, "count": 4 }
```

A `vehicle_positions` notice with a `timestamp` newer than the positions held fetches them, at most every 5 s. A notice that comes sooner than that is remembered and fetched when the 5 s are up. Other types are ignored: live times keep their 30 s check. The page sends nothing. If the connection drops, or says nothing for a minute, it is opened again after 5 s, then 10 s and so on up to a minute, and the 30 s check goes on meanwhile.

## Config file

```json
{ "live_overlay": true }
```

`false` turns live data off for everyone on their next load. It is the kill switch. With it off, the page sends nothing to BusOne, for times or positions, and opens no connection for notices.
