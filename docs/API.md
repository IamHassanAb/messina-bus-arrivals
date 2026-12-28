# API contract

**Not used in version 1.** This is the contract for the backend option in [OPTIONS](OPTIONS.md). Version 1 uses [DATA-CONTRACT](DATA-CONTRACT.md).

Status: draft v0.2 · 2026-12-26 · Base path `/api/v1`. JSON over HTTPS, read-only. The formal OpenAPI file is generated from the code later and must match this.

## Endpoints

| Method and path | Purpose | Cache |
|---|---|---|
| `GET /stops` | All stops: `id`, `name`, `lat`, `lon`, `routes[]`. `name` is the feed's `stop_desc`, repaired as in [DATA-CONTRACT.md](DATA-CONTRACT.md) | Long (the frontend may cache it for hours) |
| `GET /stops/{id}` | One stop | Long |
| `GET /stops/nearby?lat=&lon=&radius_m=&limit=` | Nearest stops, with distance | None |
| `GET /stops/{id}/arrivals?limit=8` | Next arrivals, live where available | 15 s |
| `GET /stops/{id}/timetable?date=YYYY-MM-DD` | All scheduled departures that day | Long, keyed by date |
| `GET /routes` | Routes with colours | Long |
| `GET /healthz` | Process is alive | None |
| `GET /readyz` | Timetable loaded | None |
| `GET /status` | Timetable valid-until, last import, live-data age, live coverage | None |

## Arrivals response (illustrative values)

```json
{
  "stop": { "id": "103", "name": "Via Cesare Battisti - Università" },
  "generated_at": "2026-12-24T14:05:12+01:00",
  "status": "live",
  "live_age_s": 9,
  "timetable_valid_until": "2026-12-31",
  "arrivals": [
    {
      "trip_id": "17360",
      "route": "1N",
      "headsign": "P.zzo Satellite",
      "scheduled": "2026-12-24T14:20:00+01:00",
      "expected": "2026-12-24T14:21:10+01:00",
      "live": true,
      "delay_s": 70,
      "uncertainty_s": 600,
      "vehicle": "2314"
    }
  ]
}
```

- `status`: `live`, `scheduled_only`, `timetable_expired`. (`warming_up` is signalled by `503` on `/readyz` and arrivals.)
- For scheduled arrivals, `expected` equals `scheduled`, `live` is `false` and `delay_s`, `uncertainty_s` and `vehicle` are `null`.
- Cancelled trips are not listed.

## Conventions
- Times: ISO 8601 with the Europe/Rome offset.
- Messages are codes, not text; the frontend writes the wording and chooses the language.
- Errors: `{ "error": { "code": "stop_not_found", "message": "..." } }` with `400`, `404`, `429` or `503`.
- Inputs: `id` matches `^[0-9]{1,6}$`; `limit` 1 to 20; `radius_m` up to 2000; `date` within the timetable's range.
- Rate limit: small in-memory per-IP limit, with `429` and `Retry-After`.
- CORS: allow-list of the frontend origin(s).
- Versioning: `/api/v1`; breaking changes go to `/api/v2`.
