# Decision log

Status: draft v0.4 · 2026-12-27 · One record per decision, with its effect on the architecture and what changes if you choose otherwise. Add new decisions at the bottom; change the status of old ones instead of deleting them.

**Project model (decision 018):** open source, run best-effort by one person with no operations resources. Simplicity wins.

## Decisions

| # | Decision | Status | Why |
|---|---|---|---|
| 001 | The timetable is the foundation; live data is an optional overlay | Accepted | BusOne had live data for only about half of the vehicles the pole showed as live |
| 002 | BusOne plus the timetable is the product's data; the Smart Pole is a private cross-check only | Accepted | The pole is scrape-only and its terms are unchecked |
| 003 | Python with FastAPI | Accepted for the build script; FastAPI deferred (022). The arrival engine is JavaScript | Validated code is already in Python |
| 004 | Supabase Postgres as the store | Deferred (022) | Free and managed; your choice |
| 005 | Render free web service | Deferred (022) | Free, no server to run; your choice |
| 006 | No standing BusOne connection; fetch on demand, 15 s cache, one request at a time | Deferred (022); the browser polls every 30 s while a stop page is visible | Render free services sleep; also caps BusOne traffic |
| 007 | JSON for the live feed | Accepted | About 49 KB gzipped vs protobuf's 42 KB; easier to debug |
| 008 | Timetable import runs in GitHub Actions once a day | Accepted; the job now builds and deploys the snapshot (022) | The timetable changes rarely; fewer runs, fewer failures |
| 009 | Timetable versioning with an active flag | **Superseded** by 016 | Too much machinery for a service nobody manages |
| 010 | Single environment (production) | Accepted | Simplicity |
| 011 | Alerts by email, from a free uptime monitor and GitHub's failure emails | Changed (022): GitHub failure emails only | Zero setup; Telegram only if the monitor supports it |
| 012 | Backups | **Dropped** | Nothing irreplaceable is stored; recovery is re-running the import |
| 013 | The stop list is served through the API | Deferred (022) | The map works while Supabase is paused; no database key in the browser |
| 014 | API returns codes and ISO times, not display text | Deferred (022) | Frontend owns wording and language |
| 015 | Load the timetable into memory at start from the database tables | Deferred (022) | Boot simulation: every strategy is fast; this is the simplest |
| 016 | One copy of the timetable, replaced atomically by each import | Deferred (022) | Simplest safe approach; a failed import changes nothing |
| 017 | No separate cache service; the API caches in-process | Deferred (022) | One instance, so an in-process cache is enough; drops Key Value |
| 018 | Open source, best effort; code under a permissive licence | Accepted; MIT chosen 2026-12-27 | Owner has no operations resources |
| 019 | Configuration and kill switches only by environment variables | Changed (022): the kill switch is `config.json` | Removes the config and health tables |
| 020 | Stop display name is the feed's `stop_desc`, with its bad expansions ("Mestat. SSina") undone; no registry enrichment | Accepted | `stop_desc` is present on all 1,490 stops and readable; avoids a data source with an unclear licence |
| 021 | Keep Render awake with a free uptime monitor; no own domain or CDN | Moot (022) | One tool does keep-awake and downtime alerts; avoids cost and DNS work |
| 022 | Static-first: GitHub Pages plus a daily build, with the browser computing arrivals and calling BusOne directly | **Accepted** 2026-12-27 | BusOne allows browser calls (CORS tested); removes every service we would have to keep running. See [PROPOSAL-static-first](PROPOSAL-static-first.md) |
| 023 | No app builders; the app is built in this repository with Claude Code | Accepted | Keeps the code and hosting free of a vendor; see [OPTIONS](OPTIONS.md) |
| 024 | Map: MapLibre GL JS 5.24.2 from jsDelivr, pinned by hash, with OpenFreeMap tiles | Accepted 2026-12-27 | Free with no key; dark style and rotation. Leaflet with OpenStreetMap tiles is smaller and was the research recommendation |
| 025 | Stops show from street level (no clusters); two stops within 30 m that are each other's nearest share one marker and are listed together | Accepted 2026-12-27 | Half of all stops have a neighbour within 12 m, too close to tap separately |
| 026 | The map shows only the buses still on their way to the chosen stop, from BusOne's vehicle positions | Accepted 2026-12-27 | Answers "where is my bus" without covering the map; a bus that reports no stop is left out |
| 027 | A private trial may show the Smart Pole beside BusOne, from a local server kept out of the repository | Accepted 2026-12-27 | To learn how often the two differ before asking ATM. Decision 002 still governs the public site |
| 028 | Vue with Vite for the page and FastAPI for a backend; the backend only adds extras, and arrivals never wait for it. Extends 022 | Accepted 2026-12-27 | Synced favourites, lateness records and the pole comparison need a server; a free one sleeps and takes about a minute to wake |
| 029 | Semantic Versioning, starting at 0.1.0; 1.0.0 is the public launch ([VERSIONING](VERSIONING.md)) | Accepted 2026-12-27 | One clear rule for what each release may change |
| 030 | Changes reach `main` only by pull request, with Conventional Commits and passing checks; the sources are checked daily ([CONTRIBUTING](../CONTRIBUTING.md)) | Accepted 2026-12-27 | A review habit, and a change in BusOne, the timetable or the map library is noticed within a day |
| 031 | Host on Cloudflare Pages from 0.2.0, not GitHub Pages | Accepted 2026-12-27 | A preview link for every pull request serves as staging, and an earlier deployment can be restored from its dashboard. Changes the host in 022 |
| 032 | The map and 3D libraries come from npm and are served with the site, not from jsDelivr | Accepted 2026-12-27 | The CDN made the browser tests flaky; `package-lock.json` fixes the versions. Changes where the library in 024 comes from |
| 033 | The site's address is `bus.hassanab.com`, and publishing doesn't wait for ATM's next timetable | Accepted 2026-12-27 | A name of its own, and the site can be tried on real phones now; the page already says when the timetable has ended |
| 034 | Bus positions are also fetched when BusOne's WebSocket says there are new ones. The 30 s check stays underneath, and live times use only that. Narrows 006; changes how often 026 asks | Accepted 2026-12-28 | New positions come every few seconds, so a marker could be half a minute behind for no reason. Server-Sent Events would suit, but BusOne offers none |
| 035 | The same header on every page, holding only the name, the four pages and the light/dark switch; a grouped footer, and a short one on the map screen; the build ships the third-party licences | Accepted 2026-12-28 | Page buttons beside the navigation and a footer of equal lines looked disorganised; MapLibre's licence text was missing from the built site |
| 036 | Stops are found in the page's own list, under the search box. A stop is chosen by a tap or Enter, never while typing. | The browser's `datalist`: it chose stop 1 as soon as "103" was begun, looks different in every browser and does not ignore accents. A ready-made autocomplete: about 19 KB for a page kept under 40. |
| 037 | "Near me" watches the position and keeps the best one under 30 s old. Stops are listed only if it is good to 250 m; "Found you" names how close. | One reading, up to 30 s old: a phone handed over one hours old and 2 km out, and the app used it. |
| 038 | The user can set their position by tapping the map, and it stands until the next "Near me". | Trusting the device alone: no page can make it report the right place. |
| 039 | Live position is off until asked for, follows until the user moves the map, and pauses with the page. Stops near the user are listed again after 50 m, until they pick something else. | Following from the start: battery, and the path shows in the map images loaded without being asked for. |
| 040 | The arrivals page may be 45 KiB before the map, up from 40: the stop list, "Near me", setting the position and live position took it there. | Loading them only when first used: a wait on the first tap, on a phone network, to save about 3 KiB. |
| 041 | The data file names each trip's last stop, with the time and place in the trip, beside the trip itself (data format 2). `departures` still lists only where one can board. | Listing the last stop among the departures: every reader would have to take it out again. |
| 042 | Journeys are found in the browser by the project's own route finder (RAPTOR), on the data file already loaded: no position leaves the device. | A hosted planner (Transitous): it would receive where the user is and wants to go, and had no ATM buses after 31 December. An existing library: GPL-3.0, or a second data file for every date. |
| 043 | A stop up to 500 m away is walked to; one up to 1 km only when that arrives at least 10 minutes sooner. | 500 m alone: from Torre Faro at 22:00 it offered the next morning. 1 km alone: a quarter of an hour on foot to save a minute. |
| 044 | Directions are a second view of the arrivals page, loaded when first opened. The start and destination are not put in the address. | A page of its own: the map, live data and position would load again. Shareable links: they would tell the host where the user is going. |
| 045 | Well-known places are a short list in the app, one record each with a fixed id, with coordinates from OpenStreetMap. They move to the database with the backend (0.6.0). | An address search: it sends what is typed to another company. Stop names alone: none says "Duomo" or "Ospedale". |
| 046 | The lines' paths are a second data file, cut at the stops by the build and fetched only to draw a journey. | Accepted 2026-12-29 | The arrivals page stays as small as before, and the browser only joins pieces. The daily source check watches that its stops still lie on their lines. Cutting in the browser would mean a bigger download, and a line that passes a stop twice is easier to get wrong there. |
| 047 | On 1 January 2027 the build takes the weekday service off, and the app says so. A dated list of one; it does nothing once ATM's calendar says so itself. | Accepted 2026-12-29 | ATM removes it on its other listed holidays but forgot this one, which would list some 1,750 buses that very likely will not run. Publishing the feed as it is would mislead; guessing every holiday would override ATM where it may mean what it says. |

## How each decision shapes the architecture

| # | What it means for the architecture | If you choose otherwise |
|---|---|---|
| 001 | The arrival engine works on the timetable alone. The live overlay is a separate module behind a switch, which gives the `scheduled_only` state. | Live-first: every answer depends on BusOne; an outage becomes an app outage. |
| 002 | Two external data dependencies. No scraper; no traffic from our servers to the pole. | Adding the pole: a scraper, a legal review, parsing quirks and extra load. |
| 003 | The validated logic is ported, and replay tests reuse the recordings. | TypeScript: rewrite the engine (about 150 lines) and re-validate. |
| 004 | Postgres tables with row-level security; 500 MB cap; pauses after about a week of low activity. | SQLite or files: Render's free tier has no disk, so data would live in the repo or object storage. |
| 005 | Sleep behaviour drives the no-standing-connection design; no workers, no cron inside Render. | A VPS: possible standing connection and own cron, but you manage the machine. |
| 006 | No listener component. Live data is at most 15 s old, refreshed only on demand. BusOne sees about 4 requests a minute at most. | An always-on connection needs a paid always-on service. |
| 007 | No protobuf library. | Protobuf: extra dependency to save about 7 KB per fetch. |
| 008 | The import is separate from the API and needs write credentials in GitHub secrets. | Edge Function with `pg_cron`: no GitHub dependency, but harder to test. |
| 010 | Deploys go straight to production; CI and replay tests carry the risk. | Staging: a second Supabase project and Render service, and the free 750-hour pool is shared. |
| 011 | No alert sender to build. | Telegram or others: one more integration to configure. |
| 012 | No backup job or repository. | Dump job: more to maintain for no data worth saving. |
| 013 | Stops come from memory, cached by the frontend. The API has one more endpoint. | Direct from Supabase: the map depends on Supabase and a key ships in the browser. |
| 014 | The frontend owns wording and languages. | Server text: the API must hold translations. |
| 015 | The API reads tables at start (about 1 to 3 s, up to about 7 s pessimistically) and serves from memory. | Snapshot: faster but a second artifact to keep in sync. Per request: every request needs Supabase awake. See [boot simulation](background/boot-time-simulation-2026-12.md). |
| 016 | No `feed_id` columns, no active flag. Rollback is re-running the import of a good source. | Versions: instant rollback but every query and constraint carries `feed_id`. |
| 017 | Single-flight and the 15 s cache live in one process. Only valid because there is one instance. | Key Value: needed only with several instances. |
| 018 | The repository is public: no secrets or scraped data in it, and each deployer supplies their own contact header. | Closed source: no change to the architecture. |
| 019 | A change to a switch needs a restart or redeploy. | Config table: instant changes, but another table and code path. |
| 020 | No `stop_display` table and no import of the registry. | Registry names: nicer text for 1,416 stops, but an unclear-licence data file in the project. |
| 021 | One extra external tool, no DNS. Every request reaches Render directly, so the API rate-limits itself. | CDN with own domain (about €10 a year): fewer requests reach Render, but caching headers become load-bearing and there is DNS to manage. |
| 022 | A daily build and a static site; the arrival engine and live overlay run in the browser. | A backend: see [OPTIONS](OPTIONS.md). |
| 023 | All code is written and reviewed in the repository. | A builder: its hosting and framework defaults would need converting. |
| 024 | The map is loaded after the arrivals from two outside services and the page works without either. | Leaflet: about a sixth of the download, no WebGL, no dark style. |
| 025 | The browser pairs stops when it loads; the data file is unchanged. | One marker per stop: pairs overlap and are hard to tap. |
| 026 | A second BusOne request every 30 s while the map is shown. | All buses: a busier map and no link to the stop. |
| 027 | Nothing changes in the published site. | A public pole comparison: needs a server and ATM's permission. |
| 028 | From 0.2.0 a Vite build; from 0.6.0 (first planned as 0.4.0) a server and a database, both optional to the page. | Arrivals computed on the server: a minute's wait after sleep, and no offline use. |
| 029 | A version in `package.json`, the page footer and a tag. | Dates as versions: simpler, but say nothing about what changed. |
| 030 | Three workflows: checks, deploy, sources. Browser tests use an installed Chrome and no test framework; `npm ci` builds the site for them. | Playwright: better tooling, but brings npm before Vue does. |
| 031 | A Cloudflare account and a deploy token in GitHub secrets; the daily build publishes there. | GitHub Pages: nothing new to sign up for, but no previews without building them. |
| 032 | The site serves its own map and 3D code, so no visitor's browser asks a CDN for it. | A CDN: a smaller repository setup, but one more outside service and a hash to keep by hand. |
| 033 | A DNS record on `hassanab.com` points at the host. The reuse questions to ATM and BusOne still come before 1.0.0. | The free `*.pages.dev` address: no DNS to set up. |
| 034 | A connection to BusOne while the map shows, and small extra fetches of positions (about 500 bytes each) as they are published. | Polling only: simpler, with markers up to 30 s behind. |
| 035 | Buttons that act on one thing sit on it. The map screen's footer leaves the map credits to the map's own control. | A menu button on phones: a shorter header, but the pages are hidden behind it. |
