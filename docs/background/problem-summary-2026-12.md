# ATM Messina Smart Poles — Problem Summary

*Status as of 22 Dec 2026 · Phase: data validated, ready to prototype the backend · Scope v1: bus stops only (no trams)*

> **Bottom line.** We now have a verified current timetable and a working way to compute the next arrivals for any stop. Against ATM's own Smart Pole pages, the calculation matched all 219 scheduled entries exactly. Live data is still the open part. BusOne's feed is the only usable source for the app, but it is modelled, revocable and non-commercial. The Smart Pole pages are scrape-only and their terms are unchecked, so they should not be a public data source. Plan: build a backend on BusOne plus the timetable, then add the map and stop pages.

| **1,490** | **1,416 / 1,440** | **219 / 219** | **9 days** |
| :-: | :-: | :-: | :-: |
| stops in BusOne's timetable (ATM's own file has 1,527; 37 are unused by any trip) | registry bus stops found in it | scheduled arrivals matching the Smart Pole exactly | until the timetable's calendars end (31 Dec 2026) |

## What we have

**Data**
- **Current timetable** (`messina-gtfs.zip`, BusOne's copy of ATM's feed): 72 routes, 2,357 trips, 96,481 stop times, valid 1 Aug – 31 Dec 2026. No broken references. Stop names are now readable (abbreviated).
- **Stop registry** (1,440 bus stops from the 2021 file): 1,416 exist in the new feed, and 1,397 are within 1 m of it. Six stops differ by more than 25 m (930, 123, 966, 248, 120, 1269) and should be checked on a map.
- **The extra stops are real:** 19 of the 22 old GTFS-only stops are still in the feed, all on 3 BIS (401–406, 974, 982–988, 1401–1405). The other three (10000, 11571, 11981) are gone, which fits 11571 returning no arrivals.
- **Route 3 BIS** has 28 trips, Mon–Sat only. 401 and 1401 are opposite directions. 982 and 974 are only on the Galati S. Lucia direction.
- **Live feed (BusOne):** GTFS-RT as protobuf or JSON, WebSocket ticks every few seconds, no API key. Trip, route and stop IDs are the same as in the timetable, so no mapping table is needed.

**Code**
- `claudscriptse/gtfs_arrivals.py`: next arrivals for one stop from the zip. It handles trips past midnight, skips each trip's last stop, and can apply per-trip delays from the live feed.
- `claudscriptse/fetch_poles.py` and `pole_dumps/`: Smart Pole fetcher and a 40-snapshot dump used for verification.
- `atm_gtfs_2026_validation.md`: full numbers behind this summary.

## Gaps & risks

- **Stop count explained (V1):** ATM's own `GTFS_ATM_SPA.zip` has 1,527 stops; BusOne's copy has 1,490. The 37 extra stops are used by no trip, and BusOne dropped them. Stop times, calendars and agency files are byte-identical to ATM's; only route colours (ATM's are all white), shape IDs on 10 trips and the shapes file differ.
- **24 registry stops have no service:** all 24 exist in ATM's own file but no trip stops at them (e.g. 997, 998, 1997, 1998, 1776–1816). Three look renumbered (579→1579, 1381→381, 1816→816). Confirmed on the Smart Pole (V6): all 24 are known stops (HTTP 200, correct names) with no arrivals, while unknown stop IDs return 404. Meanwhile 74 feed stops are not in the registry (19 known + 55 new, e.g. 3001–3023).
- **Timetable expires 31 Dec.** After that the calculator returns nothing. BusOne may extend a missing period by reusing weekdays from the nearest schedule (marked `provisional` in its `status.json`; currently `false`), so treat any extended timetable as a guess. `festivo` and `sabato` end earlier (27 and 26 Dec). 1 Jan and 6 Jan are not set as holidays.
- **Live feed read for the first time (V2):** all 135 trip updates join to the timetable (trip, route, stop and stop sequence, 0 mismatches). But only 51 of the 86 trips scheduled to be running at 13:27 appeared in it, 44 with real data, 35 with a vehicle. 3 trips were `CANCELED` and carry no stop times. Compared against the Smart Pole at night and in the afternoon (V3): scheduled times agree to the minute, and live times agree within about a minute when both sources have the bus.
- **Neither source sees every vehicle (V3):** in the afternoon BusOne had live data for only 53% of the entries the pole showed as live, and showed 75 entries as live that the pole listed as scheduled. A BusOne-only app will label some live buses as scheduled.
- **Smart Pole oddities (V3):** a "live" entry stuck for 35 cycles up to 21 min past its time, a line (S39) that isn't in the timetable, time strings without leading zeros ("4:24"), and about 10–27% of in-window entries missing at busy stops. At 1125 the pole and BusOne named different vehicles for one trip.
- **BusOne predictions are modelled:** `uncertainty` is 600 s on 52% of predictions and 30 s on the rest (meaning of the 30 s group unclear). Median delay +3.8 min, 19% of predictions at 16 min or more. some predicted delays of 16–32 min are unverified, and only 59 of 86 expected trips have a visible vehicle.
- **BusOne is a dependency we don't control:** free for personal, non-profit, non-commercial use, identifying headers required, access revocable at any time. BusOne hasn't verified a reuse licence for ATM's data.
- **Smart Pole is scrape-only:** server-rendered HTML, desktop browsers get 403, mobile get 200, ATM's terms are unchecked. Data is thin (HH:MM only, capped at 8, entries flicker at the edge). The second number on the pages (e.g. 103 (1408)) is still unexplained.
- **Contact in headers:** `claudscriptse/socket_pool.py` puts a personal email in the identifying header. Use a project address before going public.

## Suggested approach

**1. Scope (decided).** Friends-and-self now, public later. Non-commercial, no ads either way; revisit licensing before it goes public.

**2. Source strategy.**
- **Timetable + BusOne live** is the app's data. Show "scheduled" and "live" separately, and don't present modelled predictions as exact.
- **Smart Pole** is a private cross-check only (decided) until ATM says reuse is fine. Don't scrape it from a public app.
- Email ATM and BusOne about reuse, and ask BusOne where the CC BY 4.0 vehicle feed is published.

**3. Build the backend first** (Python, one service):
- one WebSocket listener; fetch each new protobuf once and cache it
- stop list from the new `stops.txt`
- `GET /api/stops` and `GET /api/stops/{id}/arrivals`
- scheduled-only fallback when the live feed is down
- scheduled re-download of the zip, with a "timetable expired" state

**4. Validate live data (two runs done: 04:00 and 14:30; peak, evening and Sunday still to do).** `claudscriptse/collector.py` polls the Smart Pole and BusOne for the same stops at the same moments. Run it at the morning peak, midday, evening, and on a Sunday and a holiday before 31 Dec. Use the results to set how the UI labels live times. Backend work waits until this is done.

**5. Then the frontend:** a map of the stops, a stop page with up to 8 arrivals, and credits to ATM (source) and BusOne (aggregator).

**6. Resolve the open questions** (1,527 vs 1,490, the 24 missing stops, the 6 moved stops) once the prototype runs. None of them block it.

*Existing solutions: [Moovit](https://moovitapp.com/index/en/public_transit-lines-Messina-2806-3396909) already covers ATM Messina with real-time updates. [Transitland's copy](https://www.transit.land/feeds/f-sqg1-atm~aziendatrasportidimessina) of the ATM feed is years out of date. Keep separate: 401 and 1401 share a name but serve opposite directions; ignore 11571.*

Sources: [BusOne ATM Messina feed](https://proxy.busone.app/messina/) · [BusOne readme](https://proxy.busone.app/messina/readme)
