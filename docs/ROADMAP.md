# Roadmap

Status: 2026-12-28 · One section per version ([VERSIONING](VERSIONING.md)). Order matters more than dates, and none are promised. Built in this repository with Claude Code, without app builders.

| Version | Theme | Needs a server |
|---|---|---|
| 0.1.0 | Arrivals, map, live times, buses on the way | No |
| **0.2.0** | Vue, the new pages, online | No |
| 0.3.0 | Installable app and favourites | No |
| 0.4.0 | Backend: favourites on all your devices | Yes |
| 0.5.0 | How late buses usually run | Yes, always on |
| 1.0.0 | Public launch | |

## Watch first: the timetable ends
The calendars end on 31 Dec 2026. BusOne has added only 2 Jan, for line 34, marked provisional. Until ATM publishes a new timetable, most stops will show no departures from 1 Jan, whatever the version.

## 0.1.0
- Build script, snapshot and tests; the Python reference in `reference/`.
- Stop page with scheduled and live times, search and nearby stops.
- Map with paired stops (decisions 024, 025) and buses on their way to the chosen stop (026).
- Checked in desktop Edge (headless) at phone size. Not deployed, and not tried on a real phone.

## 0.2.0: Vue, new pages, online
Released 2026-12-28; the checks on real phones below are still to do. The step-by-step plan is [PLAN-0.2.0](PLAN-0.2.0.md).
- Page code moves to Vue with Vite. The timetable, live, bus and pairing modules stay as they are, with their tests.
- Home, Contact and Privacy, and the bus app at `/app/`, each laid out for phones, tablets, laptops and large screens.
- The look follows the owner's portfolio: cream and plum, terracotta and sage, Fraunces with JetBrains Mono, light and dark. Fonts are served from the site.
- Home has a three.js scene of the Strait with the city's landmarks and the university. It loads after the text and stays still when motion is turned off. Contact and Privacy have smaller drawings of their own.
- Publish on Cloudflare Pages (decision 031), with a preview link on every pull request.
- Add the checks listed as not in place yet in [STANDARDS](STANDARDS.md).
- Check on a real Android phone and an iPhone: tapping paired stops, reading in sunlight, `web/live-test.html`.

Done when: every page is online and the bus app does all that 0.1 did.

## 0.3.0: install and favourites
- First, right after 0.2.0: hear from BusOne's WebSocket (`/messina/ws`) when new data is published and fetch it then, instead of every 30 s. It falls back to the 30 s check if the connection drops, and the Privacy page changes with it. Buses still move only as often as they report their position.
- A manifest and service worker for `/app/` only: it installs as an app and the timetable works offline. Live data is never cached. Other pages can still be added by hand; no browser lets a site prevent that.
- Favourite stops, saved on the device.

Done when: the installed app shows arrivals with the phone offline, on Android and iPhone.

## 0.4.0: backend
- FastAPI, with Postgres on Supabase (Render's free database expires after 30 days; see [OPTIONS](OPTIONS.md)).
- Favourites on all your devices, using a sync code rather than an account, so no names or emails are stored.
- Arrivals never wait for the backend: a sleeping server delays only the sync.

Done when: a favourite added on one phone appears on another, and the app works with the server switched off.

## 0.5.0: how late buses run
- A collector records BusOne's predictions; the stop page shows, for example, "usually 4 min late".
- It must run all the time, so a free server that sleeps is not enough. Choose its host before starting.
- Ask BusOne whether storing their data is allowed.
- These are records of predictions, not of when buses actually arrived, and the page must say so.

## 1.0.0: public launch
- Accuracy checked at morning peak, evening, Sunday and holidays.
- Reuse questions to ATM and BusOne answered; credits shown.
- Troubleshooting page written.

## Not given a number
- **Smart Pole comparison in the app.** Waits for ATM's permission; it goes into the next MINOR version after a yes. Until then it is a private local trial (decision 027).
- Alerts, trams, a full-day timetable.
