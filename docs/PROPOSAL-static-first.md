# Proposal: static-first on GitHub Pages

Status: **accepted** 2026-12-27 (decision 022), without app builders (decision 023) · Kept as the record of the choice. The current design is in [ARCHITECTURE](ARCHITECTURE.md).
## The two routes

| | Route 1: static site | Route 2: app builders |
|---|---|---|
| Idea | A static site on GitHub Pages. A daily build produces the data; the browser does the rest. | Use an app-building tool to generate the initial application. |
| Verdict | Recommended for version 1 | Use only for the interface, once a data contract exists |

## Route 1 in brief

```mermaid
flowchart LR
  GH[GitHub Actions, daily] -->|download| BZ[BusOne gtfs.zip]
  GH -->|validate, build snapshot, deploy| PG[GitHub Pages: site + snapshot]
  U[Phone browser] --> PG
  U -->|live feed, direct| BO[BusOne GTFS-RT]
```

- **Daily build:** download the timetable, run the validation gates, build one compressed snapshot (about 0.8 MB, per the [boot simulation](background/boot-time-simulation-2026-12.md)) and deploy it with the site.
- **In the browser:** load the snapshot, compute arrivals with the same rules as [ARRIVAL-RULES](ARRIVAL-RULES.md), fetch the live feed (about 35 KB gzipped) and overlay it.
- **Removed from the architecture:** Render, Supabase, the uptime monitor, cold starts and the database pause risk.
- **Deploying a copy:** fork the repository and enable Pages. It stays free.

## Evidence that it is possible
Tested on 2026-12-27 with a request carrying a foreign `Origin` header:
- BusOne returns `access-control-allow-origin: *` on the live feed and on `gtfs.zip`.
- The preflight request for the headers `X-BusOne-Client` and `X-BusOne-Use` returns `204` with `access-control-allow-headers: *` and methods `GET, HEAD, OPTIONS`.
- BusOne's responses carry a warning: identification headers `X-BusOne-Client` and `X-BusOne-Use` will be required soon. A browser can send both.

Not yet tested: a real browser page making these calls. That is the first step of any build.

## Costs and mitigations

| Cost | Mitigation |
|---|---|
| The arrival engine must be written in JavaScript (about 150 lines) | Check it against golden outputs from the Python reference and the recorded runs; this doubles as validation |
| Every open page polls BusOne itself, not 4 requests a minute in total | Poll every 30 s, only while a stop page is visible, pause when the tab is hidden. If BusOne objects, add a small shared cache or use the Render backend described in [ARCHITECTURE](ARCHITECTURE.md) |
| No server-side kill switch | A small config file on Pages, read on load, can switch the live overlay off |
| No central rate limit or circuit breaker | Not needed for a static site; the page falls back to scheduled-only on any live-feed failure |
| Everyone's browser holds the identification header | Identify the project, not a person: the client name plus the repository URL |

## Route 2 in brief
App builders generate a framework, authentication and a database connection by default. That conflicts with "simple and unattended", and they do not replace the validated arrival logic. Use one, if at all, to produce the screens, giving it the data contract and keeping the generated code in the repository we control and review.

## What stays valid if Route 1 is chosen
- All validation evidence, the arrival rules, the degradation states (they move into the browser) and the eight-pillar decisions that still apply (testing, security of the repository, CI/CD, documentation).
- The Render and Supabase design stays documented as a later option. The snapshot is the same index that backend would load, so switching later is not a rewrite.

## What changed on acceptance
| Document | Change |
|---|---|
| ARCHITECTURE | v0.3: GitHub Actions, GitHub Pages and the browser replace Render, Supabase and the monitor |
| API | Replaced by a data contract: the snapshot format, the live-feed join rules, the config file |
| DATA-MODEL | Marked as future (only needed for the optional backend) |
| PILLARS | Observability becomes a build-status check plus a "last built" date on the page; backup and database items drop out |
| DECISIONS | New decision 022; decisions 004, 005 and 013 to 017 marked as deferred |
| RISKS-AND-OPEN-QUESTIONS | Q2 (contact) is solved by identifying the repository; a BusOne-load risk is added |

## Accounts and domain
- A domain is not needed: GitHub Pages serves `username.github.io/repository`.
- The student email works for accounts and for the GitHub Student Developer Pack. Do not commit it to the repository. Student addresses usually expire after graduation, so use the repository URL for BusOne identification.
- The pack lists a free first-year domain through Name.com ([GitHub Education](https://education.github.com/pack?sort=popularity&tag=Domains)). People report [redemption problems](https://github.com/orgs/community/discussions/211253), and the Namecheap .me offer is reported to be [limited to certain countries](https://github.com/github-education-resources/Student-Developer-Pack-Current-Partners-FAQ/issues/13). Check the pack's current terms before relying on it.

## Still open
Frontend framework, map library and offline support are decided while building.
