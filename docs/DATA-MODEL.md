# Data model

**Not used in version 1.** This belongs to the backend option in [OPTIONS](OPTIONS.md).

Status: draft v0.2 · 2026-12-26 · Supabase Postgres. Design only; migrations will live in the repo.

## Shape
One copy of the current timetable, replaced atomically by the daily import. There are no versions, no history and no user data. Everything can be rebuilt from the source.

## Tables

| Table | Key columns | Notes |
|---|---|---|
| `meta` | `source_hash`, `last_checked`, `last_changed`, `valid_from`, `valid_to`, `counts` | Exactly one row |
| `stops` | `stop_id`, `name`, `desc`, `lat`, `lon` | Display name is `desc` (present on all 1,490 stops; `name` is abbreviated) |
| `routes` | `route_id`, `short_name`, `long_name`, `color`, `text_color` | |
| `trips` | `trip_id`, `route_id`, `service_id`, `headsign`, `direction_id` | |
| `stop_times` | `trip_id`, `stop_sequence`, `stop_id`, `arrival_secs`, `departure_secs`, `pickup_type`, `drop_off_type` | Times as integer seconds; index on `(stop_id, departure_secs)` |
| `calendar` | `service_id`, weekday flags, `start_date`, `end_date` | |
| `calendar_dates` | `service_id`, `date`, `exception_type` | `exception_type` in (1, 2) |

## Constraints
- Primary and foreign keys on every table.
- `NOT NULL` on identifiers and times; `CHECK` on coordinates, seconds (0 to 172800) and `exception_type`.
- `meta` limited to one row.

## Import
Validation gates run before any write. Then one transaction empties and refills the tables and updates `meta`. A failed import changes nothing. When the hash is unchanged, only `meta.last_checked` is updated.

## Access
- Row-level security is on for every table, with no public policies: the browser never talks to the database.
- The API uses a read-only database role.
- The import job uses a separate write role.

## Size
About 100,000 rows and a few MB, far below the 500 MB free limit.
