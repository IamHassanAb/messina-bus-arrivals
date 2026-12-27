# Arrival rules

Status: draft v0.1 · 2026-12-24 · These rules come from the validation work; the reference implementation is `gtfs_arrivals.py` in the validation workspace.

## Scheduled arrivals
1. A trip runs on a date if its service is active that weekday and inside the calendar's date range, after applying `calendar_dates` (1 adds, 2 removes).
2. Times are seconds from midnight of the service date and can exceed 24:00 (the feed goes to 32:34). Scan yesterday, today and tomorrow.
3. Skip the last stop of a trip (no boarding).
4. Use the departure time at the stop.
5. Sort by time, then route; return the first N.

## Live overlay
1. Join live updates to scheduled arrivals on `(trip_id, stop_sequence)` and the service date (the trip's `start_date`).
2. Use the update's absolute `arrival.time` as the expected time; mark the arrival live.
3. Trips with a `CANCELED` relationship are removed.
4. Stop entries with `NO_DATA` mean no information: keep the scheduled time and do not mark live.
5. Ignore a prediction more than 60 s in the past; the departure then shows as scheduled if its time is still to come.
6. A delay at one stop applies to later stops until the next update.
7. Expose `uncertainty_s`; do not present modelled times as exact. Above 60 s the app marks the time with ≈.
8. A stop marked `SKIPPED` is not listed for that trip.

## Presentation values
- Times are ISO 8601 with the Europe/Rome offset.
- Live and scheduled are always distinguishable.
- Arrival lists are capped at 8 by default to match the Smart Pole.

## Known source quirks
- The Smart Pole prints times without leading zeros ("4:24", "15:3"); parse them as numbers.
- A late bus whose scheduled time is already past must still be listed by its expected time; look back one hour on the scheduled side.
