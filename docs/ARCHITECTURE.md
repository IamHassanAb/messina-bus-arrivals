# Architecture

Status: v0.3 · 2026-12-27 · Static-first ([decision 022](DECISIONS.md)). Structure only. Other topics live elsewhere: [VISION](VISION.md), [DATA-CONTRACT](DATA-CONTRACT.md), [ARRIVAL-RULES](ARRIVAL-RULES.md), [DECISIONS](DECISIONS.md), [PILLARS](PILLARS.md). The server-based design is kept in [OPTIONS](OPTIONS.md).

## 1. Overview
A static web app that combines ATM's published timetable with BusOne's live updates and shows per-stop arrivals and timetables. A daily job builds the data; the phone's browser does the rest. There is no server of our own and no database.

**Principle:** the timetable is the foundation and is always available. Live data is an optional overlay that may be missing.

## 2. Diagram

```mermaid
flowchart LR
  GH[GitHub Actions, daily] -->|download| BZ[BusOne gtfs.zip]
  GH -->|validate, build snapshot, deploy| PG[Cloudflare Pages: site + data]
  U[Phone browser] -->|site, snapshot, config| PG
  U -->|live feed, direct| BO[BusOne GTFS-RT]
  U -->|map tiles| OF[OpenFreeMap]
```

The ATM Smart Pole is not part of the system. Only separate validation tooling uses it.

## 3. Components

| Component | Responsibility | Technology | Runs on |
|---|---|---|---|
| Build job | Download, validate, build the snapshot, deploy | Python script | GitHub Actions: daily, and on every change to `main` |
| Web app | Map (MapLibre), stop pages, arrival engine, live overlay | Vue and Vite, plain JavaScript | The phone's browser |
| Hosting | Serves the app, snapshot and config | Static files | Cloudflare Pages |
| Map services | Map library and background tiles; optional | OpenFreeMap | Third parties |
| Config file | Switches the live overlay off | JSON in the repository | Cloudflare Pages |

## 4. Flows

**Daily build**
1. Download `gtfs.zip` and `status.json` from BusOne.
2. Run the validation gates (counts, references, calendar end date). If they fail, stop: the previous deployment stays online and GitHub's failure email is the alert. Code changes still deploy after the timetable has ended, so the app can be fixed while waiting for a new one.
3. Build the snapshot ([DATA-CONTRACT](DATA-CONTRACT.md)), record the build time and whether BusOne marks the calendar `provisional`, and deploy it with the site.

**Opening a stop**
1. Load the app, the snapshot and the config file.
2. Compute scheduled arrivals in the browser ([ARRIVAL-RULES](ARRIVAL-RULES.md)).
3. If the live overlay is on, fetch the live feed from BusOne and overlay it. Repeat every 30 s while a stop page is visible; pause when the tab is hidden. While the map shows, BusOne's notices bring new bus positions sooner ([DATA-CONTRACT](DATA-CONTRACT.md#notices)).

## 5. Degradation states

| State | Trigger | Behaviour |
|---|---|---|
| `live` | Live feed fresher than 60 s | Scheduled arrivals with live times where available |
| `scheduled_only` | Live feed unavailable or stale, or overlay switched off | Scheduled arrivals only, flagged |
| `loading` | Snapshot not loaded yet | Loading screen |
| `load_failed` | Snapshot could not be downloaded or read | Error with a retry |
| `timetable_expired` | Today is past the timetable's end | Warning; arrivals only for dates still covered |

A `provisional` calendar adds a warning on top of any of these. A map that cannot load is hidden; without tiles, stops show on a blank background.

## 6. Deployment
GitHub Actions builds the site and uploads it to Cloudflare Pages: `main` is the site, and each pull request gets a preview. To run a copy, fork it and add your own Cloudflare secrets ([web/README](../web/README.md#publish-your-own-copy)). The identification sent to BusOne is the project's name and repository URL, never a person's address.

## 7. Constraints that shape the design
- Cloudflare Pages serves static files; the free plan has limits on builds and file sizes ([Cloudflare](https://developers.cloudflare.com/pages/platform/limits/)).
- Every open page polls BusOne itself. If BusOne objects, add a shared cache or move to the backend in [OPTIONS](OPTIONS.md).
- BusOne terms: free for individuals and non-profits, non-commercial, credit required ([DATA-SOURCES](DATA-SOURCES.md)).

## 8. Principles
1. Scheduled data always works; live data may not.
2. Fewest moving parts that do the job.
3. Fail visibly, never silently wrong.
4. Nothing irreplaceable: recover by re-running the build.
5. Anyone can run their own copy.

## Change log
| Date | Change |
|---|---|
| 2026-12-24 | v0.1 draft |
| 2026-12-26 | v0.2: simplified for an unattended, open source project. |
| 2026-12-27 | v0.3: static-first. GitHub Actions, GitHub Pages and the browser replace Render, Supabase and the uptime monitor. |
