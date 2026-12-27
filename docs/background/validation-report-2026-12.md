# Registry vs current ATM timetable (BusOne `messina-gtfs.zip`)

Checked 22 Dec 2026 against `problem-understanding/messina-gtfs.zip`. Registry = the 1,440 bus records from the earlier validation (`atm_gtfs_stop_comparison.csv`; `datiStops.json` itself is not in the project folder).

## The feed
| | |
|---|---|
| Publisher / version | Azienda Trasporti Messina S.p.A., version 1 |
| Valid | 2026-08-01 to **2026-12-31** |
| Routes / trips / stop_times | 72 / 2,357 / 96,481 |
| Stops in `stops.txt` | **1,490** (all unique, all used by `stop_times`) |
| Referential integrity | clean: no orphan stops, trips or routes |
| Extra, non-standard files | `blocks.txt`, `busone_blocks.json` (BusOne-learned, `block_source=observed-learned`) |

**BusOne's readme says 1,527 stops; this zip has 1,490.** Explained in V1 below: ATM's own file has 1,527, and BusOne dropped 37 stops that no trip uses.

Stop names are now human-readable (the 2021–23 feed repeated the ID). They are abbreviated (`V. Nazionale- 238`), so keep the registry names for display and use the feed for IDs and times.

## Registry check (1,440 bus stops)
| Check | Result |
|---|---:|
| IDs found in the new feed | **1,416** |
| IDs missing from the new feed | **24** |
| Within 1 m of the registry point | 1,397 (median 7 cm) |
| Within 5 m | 1,402 |
| Over 5 m | 14 |
| Over 25 m | 6 |

Over 25 m: 930 (147 m), 123 (135 m), 966 (57 m), 248 (55 m), 120 (36 m), 1269 (26 m). Worth a look on a map; the largest may be a moved stop.

Missing (24): 155, 473, 509, 579, 580, 922, 923, 924, 997, 998, 1001, 1268, 1374, 1381, 1776, 1786, 1797, 1802, 1803, 1814, 1816, 1997, 1998, 2553.
Three have a same-position twin under another ID, which suggests renumbering: 579→1579 (both "Piazza d'Armi"), 1381→381, 1816→816. All 24 are in ATM's own file but no trip stops at them (V1 below).

1,440 − 24 + 74 = 1,490. So **74 feed stops are not in the registry**: the 19 below plus 55 new ones (e.g. 950–952, 1463–1472, 3001–3023).

## The 22 GTFS-only stops from the old feed
- **19 still exist**: 401–406, 974, 982–988, 1401–1405. All are on 3 BIS; 401–406 and 1401–1405 are now also on route 2.
- **3 are gone**: 10000 (night circular), 11571 (Sussidio 18), 11981 (Sussidio 1/29). That matches 11571 returning no arrivals.

## Route 3 BIS now ("Galati – S. Placido C.")
- 28 trips, **all `feriale`** (Mon–Sat; no Sunday or holiday service).
- Direction 1, headsign "Galati S. Lucia": 11 trips (plus one "ZIR" and one "S. Mar" variant) run 982 → 974 → … → 401–405 → 406. Stops 982 and 974 are only on this direction (12 trips).
- Direction 0: 12 trips "SMarg SS114 Km12-400", 3 "Cuppari-SP35 Km2630", run 406 → 1405…1401 → 330… 
- So **401 and 1401 are opposite directions**, as the summary notes. Stop 401 is served by 3 BIS dir 1 and 1 trip of route 2; 1401 by 3 BIS dir 0 and 2 trips of route 2.
- Stop 1401 on 22 Dec from 11:14: 3 BIS at 11:50, 12:40, 13:31, route 2 at 14:22, 3 BIS at 14:50, … The Smart Pole showed the same list.

## Computing next arrivals
Implemented in `claudscriptse/gtfs_arrivals.py` (standard library only, reads the zip directly):

```
python gtfs_arrivals.py ../problem-understanding/messina-gtfs.zip 103 --at 2026-12-22T11:14:35
```

Rules the feed forces on you:
1. A trip runs on a date if `calendar.txt` allows that weekday/date range, adjusted by `calendar_dates.txt` (1 = add, 2 = remove).
2. Times go past 24:00 (457 stop_times, max 32:34). At 01:10 you must also scan **yesterday's** service day. Tested: trip 18070 at "31:36" on service day 22 Dec appears at 07:36 on 23 Dec.
3. Skip the last stop of each trip (`pickup_type=1`); a departure board shouldn't list it.
4. Realtime: `apply_delays()` takes `{trip_id: [(stop_sequence, delay_s)]}` from `stop_time_updates` and carries a delay forward to later stops until the next update.

### Verification against ATM's Smart Pole
40 snapshots from `claudscriptse/pole_dumps/poll_20261222_111434.jsonl` (stops 103 and 1401, 11:14–11:19 on 22 Dec):
- **219 of 219** "Orario Schedulato" entries match a computed (line, HH:MM) exactly.
- **101 of 101** real-time entries have a scheduled trip on the same line within 30 min.
- Stop 1401: the computed 8 arrivals are identical to the pole's 8.

Limits: two stops, one weekday, five minutes. The delay overlay is tested on synthetic input only, not on a live trip-updates feed.

## Calendar horizon
The calendars end **31 Dec 2026**, 9 days from now. `festivo` ends 27 Dec and `sabato` 26 Dec. After 31 Dec the calculator returns nothing and prints a warning. 1 Jan and 6 Jan are not in `calendar_dates.txt`. The backend must re-download the zip on a schedule and show "timetable expired" rather than an empty board.

---

# V1 — Is BusOne's timetable ATM's real one?
Downloaded `https://www.atmmessinaspa.it/GTFS/GTFS_ATM_SPA.zip` (5.2 MB, `Last-Modified` 14 Aug 2026) and compared it with BusOne's zip.

| File | Same bytes? |
|---|---|
| `stop_times`, `calendar`, `calendar_dates`, `agency`, `feed_info`, `transfers` | **yes** |
| `stops` | no: ATM has **1,527**, BusOne **1,490**. No field differs among the 1,490 shared stops. |
| `trips` | same 2,357 trip IDs; BusOne adds `block_id`; `shape_id` differs on 10 trips |
| `routes` | same 72 IDs; ATM's `route_color` is white on all 72, BusOne fills in colours (as its readme says) |
| `shapes` | different shape IDs and point counts (BusOne 237,049 points, ATM 231,540) |

- The 37 stops BusOne dropped are used by **no** `stop_times` row in ATM's own file either. They include all 24 registry stops missing from BusOne's zip (155, 473, 509, 579, 580, 922–924, 997, 998, 1001, 1268, 1374, 1381, 1776, 1786, 1797, 1802, 1803, 1814, 1816, 1997, 1998, 2553) and 13 not in the registry (2, 3, 973, 995, 1279, 1460, 1865, 3000, 3003, 3004, 10000, 11571, 11981).
- So the readme's "1,527 stops" describes ATM's file; BusOne's published zip has the 1,490 used ones.
- The 24 are unserved stops, not data loss. Still to confirm: that the Smart Pole shows nothing for them.
- The ATM server returned the file to a mobile User-Agent; I did not test a desktop one.

# V2 — Does the live feed line up with the timetable?
Snapshot of `trip-updates.json` and `vehicle-positions.json` at 13:27 local on 22 Dec, plus `status.json`.

| Check | Result |
|---|---|
| Trip updates | 135 (`FULL_DATASET`, all with today's `start_date`) |
| `trip_id` in timetable | **135 / 135** |
| `route_id` matches the trip's route | **135 / 135** |
| `stop_id` in timetable | **5,989 / 5,989** |
| `(stop_sequence, stop_id)` equals timetable's | **5,989 / 5,989** |
| Vehicle positions whose trip is in the timetable | 54 / 54 |
| Trips scheduled to be running now | 86 (BusOne's `expected_trips`: 87) |
| ...of which present in trip updates | 51 |
| ...of which with real data (not all `NO_DATA`) | 44 |
| ...of which with a vehicle ID | 35 |
| ...of which in vehicle positions | 39 |
| Trip updates for trips not running now | 84 (future trips, or late buses past their scheduled end) |
| `CANCELED` trips | 3 (14907, 15266, 17740); they carry no stop times |
| Predictions >60 s in the past | 2 of 3,279 |

**How a prediction looks.** Each stop has `arrival` and `departure` with `delay` (s), absolute `time` (epoch) and `uncertainty` (s). Stops before the bus's first sighting are `NO_DATA`. The first data stop has `time` equal to the feed timestamp, i.e. where the bus is now.

**Delays.** Median +228 s, 95th percentile +1,925 s, max +2,526 s (42 min). 614 of 3,279 predictions (19%) are 16 min or more late.
**Uncertainty.** 1,710 predictions carry 600 s and 1,569 carry 30 s. The 30 s ones are mostly far in the future (median 68 min ahead), so they are not "observed" passes. What the two classes mean is unclear; ask BusOne or check against the Smart Pole.

**Feed timing.** The two feeds' header timestamps were 10 s apart (13:26:56 and 13:27:06). GPS fixes were 35–149 s old (median 55 s). The WebSocket reported 3 clients.

**Consequence for the backend.** Join on `(trip_id, stop_sequence)`, drop `CANCELED` trips, treat `NO_DATA` as scheduled, and expect only about 60% of running trips to have live data.

# V6 — Do the unserved stops show anything on the Smart Pole? (23 Dec, 04:09)
Queried `smartpoles2.php?palina=<id>` for the 24 registry stops missing from BusOne's zip, the 13 other unused stops in ATM's file, a control (103) and a made-up ID (99999).

| Group | Result |
|---|---|
| The 24 registry stops | all HTTP 200, `FERMATA` header, correct name, **0 arrivals** |
| 10000, 11571, 11981 | HTTP 200, named stops, 0 arrivals |
| 2, 3, 973, 995, 1279, 1460, 1865, 3000, 3003, 3004 and 99999 | **HTTP 404** (the pole does not know them) |
| 103 (control) | 8 arrivals |

At 04:11 the daytime-only stop 1401 listed departures from 06:27, so an empty list at that hour does mean "no service", not "nothing before dawn". **Confirmed: the 24 are known stops with no scheduled service.** 404 means unknown stop; 200 with no arrivals means a known stop with no service.

# V3 — Smart Pole vs timetable + BusOne, same stops, same moments
`collector.py` runs scored by `score_run.py`. "BusOne side" = timetable arrivals with BusOne's live times laid over them and cancelled trips removed (what a backend would show). A pole entry and a BusOne entry are the same bus if the line matches and they are within 20 min.

| | Night | Afternoon |
|---|---|---|
| Window | 23 Dec 04:11–04:24, 29 cycles | 23 Dec 14:31–14:46, 35 cycles |
| Stops | 103, 1125, 1571, 1401, 997 | 103, 1125, 1571, 1401, 401 |
| Pole errors | 0 | 0 |
| BusOne trip-update fetches | 29/29 ok, new data every cycle | 35/35 ok, new data every cycle |

**Scheduled times.** Where both show a scheduled bus, the two agree to the minute: median difference 0 at every stop. Stops 1401 and 401 (all scheduled in the afternoon) agreed on every entry. Share of pole entries with a counterpart: 88–100% by stop (103: 99.6% at night, 97% in the afternoon). The gaps at 1571 (night) and 1125 (afternoon) are the S39 line and the stale 14:25 entry described below.

**Live times, when both sources have the bus.**
- Night, stop 103: 57 comparisons, median 0.0 min, range −0.8 to +1.3.
- Afternoon, 103: 124 comparisons, median −0.1, range −2.9 to +5.1.
- Afternoon, 1125: 52 comparisons, median +1.4, range −1.8 to +5.3.
- Vehicle codes match when both sources give one: 103 had 135 of 135 (night and afternoon).

**Live coverage differs a lot between the two sources.** Counting each pole entry in each cycle:

| | Night | Afternoon |
|---|---|---|
| Both say live | 57 | 176 |
| Pole live, BusOne has no data for that trip | 2 | **157** |
| BusOne live, pole says scheduled | 29 | 75 |

- In the afternoon, BusOne had live data for 176 of 333 pole-live entries (53%). The 157 others were trips absent from BusOne's feed altogether, mostly on 1125 (lines 1, 24, 21) and 103 (lines 8, 21, 22, 1), and 11 on 1401 (3 BIS).
- The reverse happens too: 70 of the 75 BusOne-only live entries were at 1571, where the pole showed scheduled times.
- At night, with few buses out, the two agreed almost completely.
- **So neither source sees every vehicle.** A public app built on BusOne alone would label some buses scheduled that the pole shows live.

**Disagreements worth noting**
- **Stale pole entry:** at 1125 the pole showed line 1 at **14:25 as live** (vehicle 2338) in all 35 cycles, up to 21 min after that time. Timetable and BusOne put the scheduled trip around 14:40, and BusOne had no data for it. Pole "live" times can be stale.
- **Different vehicle for the same trip:** at 1125, line 24 at 14:41, the pole said vehicle 2328 and BusOne 2332 in all 24 cycles in which both gave a vehicle. Not explained.
- **Line not in the timetable:** at 1571 (night) the pole listed **S39** at 08:21 to "Citt.lla Universitar" in 29 of 29 cycles. No route called S39 exists in the feed (the S routes are S1, S2, ST).
- **Cancelled trips:** BusOne cancelled 8 trips in the afternoon and 1 at night. The evidence is thin. At night, trip 17383 (line 1N) was marked cancelled in the last cycle only, and the pole still listed it as live (vehicle 2314). In the afternoon the one cancelled trip that fell inside a pole's time window (line ST, 14:26) was not listed by the pole.
- **Pole omissions:** inside the pole's own time window (up to its last listed entry), the BusOne side had more future entries than the pole listed: about 10% at 103 and 27% at 1125 (counting live and scheduled). Cause unknown (edge flicker or the 8-entry cap).
- **Flicker:** mean entries changing per cycle was 1.2 (103) and 0.8 (1125) in the afternoon, and under 0.1 at night.

**The pole's time strings drop leading zeros** ("4:24" for 04:24, "15:3" for what appears to be 15:03). The `fetch_poles.py` sort is a string sort, which puts "4:24" last. Parse them as numbers.
