# The 8 pillars: decisions

Status: draft v0.3 · 2026-12-27 · Proportionate to an open source project that nobody actively operates. Rule: automate checks, make failures visible, and avoid anything that needs a person on a schedule.

## 1. Observability
- The build job's log, and GitHub's built-in failure email.
- The page shows when the data was last built and how long the timetable is valid.
- No uptime monitor, metrics or analytics.
- Done when: a failed build produces an email and the page shows the build date.

## 2. Testing
- Unit tests for the build script and the arrival engine: calendars, service days past midnight, DST, live overlay, `CANCELED`, `NO_DATA`.
- The JavaScript engine is checked against golden outputs from the Python reference and the recorded runs.
- Validation gates run on every build.
- One smoke test after deploy.
- Done when: CI runs these on every change to `main`.

## 3. Security
- No server, database, accounts or personal data.
- The repository is public: secret scanning on, and nothing sensitive or scraped is committed. The build needs no secrets.
- Dependabot security alerts; few dependencies. The one outside script (the map library) is pinned by hash.
- Text from the timetable and the live feed is shown as text, never as HTML.
- The identification sent to BusOne names the project, not a person.
- Done when: a review finds no secret or personal detail in the repository.

## 4. CI/CD
- GitHub Actions: lint, tests, build, deploy to Cloudflare Pages. Deploy only after checks pass.
- Rollback: revert the commit or re-run an earlier deployment.
- Done when: a merged change deploys and a bad one can be rolled back.

## 5. Data integrity and backup
- The build is validated; a failed build leaves the previous deployment online.
- Nothing irreplaceable is stored. Recovery is re-running the build.
- Done when: a deliberately broken input does not replace the published data.

## 6. Reliability and performance
- Timeouts on the live fetch; on any failure the page shows `scheduled_only`.
- Poll every 30 s, only while a stop page is visible.
- Done when: blocking BusOne leaves scheduled arrivals working.

## 7. Documentation and maintainability
- This `docs/` folder, one topic per file, plus the README with "run your own copy" steps.
- One short `TROUBLESHOOTING` page for the failure modes below.
- Licence file, short `CONTRIBUTING`, and credits for ATM, BusOne and OpenStreetMap.
- Done when: a stranger can deploy a copy from the README.

## 8. Operational readiness
- Best effort. No SLOs, no on-call.
- Kill switch: `live_overlay` in `config.json`.
- Failure modes when unattended:

| What goes wrong | What users see | What fixes it |
|---|---|---|
| Timetable expires and no new one is published | `timetable_expired` warning | ATM publishes; the daily build picks it up |
| BusOne extends the calendar provisionally | A provisional warning | ATM publishes the real timetable |
| BusOne is down or revokes access | `scheduled_only` | Nothing needed; or switch the overlay off |
| The build fails | Yesterday's data | Read the failure email |
| GitHub disables the scheduled workflow after long repository inactivity | Old build date | Re-enable the workflow (check GitHub's current rule) |

## What we deliberately don't do
A server, a database, staging, backups, metrics, tracing, load tests, SLOs, on-call, accounts.
