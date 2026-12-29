# Data sources

Status: draft v0.3 · 2026-12-29 · Evidence snapshots are in [background/](background/).

| Source | Used for | In the product? |
|---|---|---|
| ATM static timetable (GTFS), republished by BusOne at `proxy.busone.app/messina/gtfs.zip` | Stops, routes, trips, times, calendars | Yes |
| BusOne GTFS-Realtime (`trip-updates`, `vehicle-positions`) | Live delays, cancellations, vehicle positions | Yes, as an optional overlay |
| OpenStreetMap, looked up once with its Nominatim search (28 Dec 2026) | Coordinates of the well-known places offered as destinations (`web/src/data/landmarks.json`); © OpenStreetMap contributors, ODbL | Yes |
| ATM Smart Pole pages (`smartpoles2.php`) | Private cross-check of the two above | **No** |
| Stop registry from 2021 (`datiStops.json`) | Validation only | **No**; the feed's `stop_desc` is used for names |

## Timetable
- Published by Azienda Trasporti Messina S.p.A.; BusOne re-checks it about every 6 hours.
- Current version (counted 29 Dec 2026): 28 Dec 2026 to 31 Dec 2027, 70 routes, 2,293 trips, 96,488 stop times, 1,487 stops. BusOne's `status.json` marks it as not provisional.
- Download: `https://proxy.busone.app/messina/gtfs.zip`; calendar status: `https://proxy.busone.app/messina/status.json`.
- Its `shapes.txt` gives the path of each line, drawn for journeys. BusOne says some of those paths come from OpenStreetMap (ODbL), which the map credits.
- On a holiday, `calendar_dates.txt` adds the holiday service (`festivo`) and takes off the weekday one (`feriale`). **1 January 2027 lacks the removal**, so both would run: 2,257 trips, against 443 on Sunday 3 January. The build takes the weekday service off that day (decision 047). Easter Monday (29 March) and 4 October, a national holiday again since 2026, have no entry at all.
- Before this one: the 2026 timetable (1 Aug to 31 Dec, 72 routes, 2,357 trips), to which BusOne added `provisional` dates for 1–3 Jan 2027. The app warns when the timetable is provisional.
- ATM's own file: `https://www.atmmessinaspa.it/GTFS/GTFS_ATM_SPA.zip`. Compared on 29 Dec 2026: its stops, stop times, calendars and agency files are byte-identical to BusOne's, so the 1 January gap is ATM's. Its routes, trips and shapes files differ.

## Live feed
- Trip updates carry per-stop `arrival`/`departure` with `delay`, absolute `time` and `uncertainty` (600 s or 30 s).
- All 135 trips and 5,989 stop entries in a snapshot matched the timetable.
- Coverage is partial: 51 of the 86 trips scheduled to be running appeared in one snapshot. Against the Smart Pole in the afternoon, BusOne had live data for 53% of the pole's live entries.
- Size over the wire is about 49 KB with gzip (JSON) or 42 KB (protobuf).

## Terms
- BusOne: free for individuals, non-profits and NGOs, non-commercial. Other organisations need written consent. Commercial use needs an agreement. Redistribution and derived products are allowed for non-commercial use.
- Required credit: **"BusOne (https://busone.app) e fonte originale"** plus the original source (ATM). Map data: OpenStreetMap.
- ATM and BusOne have not stated an open reuse licence for the timetable or the aggregated live data.
- Clients should send `X-BusOne-Client` and `X-BusOne-Use` (`personal`, `nonprofit` or `commercial`); BusOne warns they will become required. It answered 403 to Python's default `User-Agent`, so the build sends the project name there too.

## Evidence
Measured on the 2026 timetable, as were the live feed figures above.

| Check | Result |
|---|---|
| Scheduled times vs Smart Pole | 219 of 219 exact matches (22 Dec); minute-level agreement in two later runs (23 Dec) |
| Live times vs Smart Pole, when both have the bus | Median difference about 0 to 1.4 min |
| Registry stops found in the feed | 1,416 of 1,440; the other 24 are known stops with no service |
| Gaps still to measure | Morning peak, evening, Sunday and holidays |

Full detail: [background/validation-report-2026-12.md](background/validation-report-2026-12.md).
