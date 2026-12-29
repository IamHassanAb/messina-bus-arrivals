# Roadmap

Status: 2026-12-29 · One section per version ([VERSIONING](VERSIONING.md)). Order matters more than dates, and none are promised. Built in this repository with Claude Code, without app builders.

| Version | Theme | Needs a server |
|---|---|---|
| 0.1.0 | Arrivals, map, live times, buses on the way | No |
| **0.2.0** | Vue, the new pages, online | No |
| 0.3.0 | Finding your stop, and yourself | No |
| 0.4.0 | Journeys: from where you are to where you are going | No |
| 0.5.0 | Installable app and favourites | No |
| 0.6.0 | Backend: favourites on all your devices | Yes |
| 0.7.0 | How late buses usually run | Yes, always on |
| 1.0.0 | Public launch | |

## Watch first: holidays in the 2027 timetable
Since the night of 28 December 2026 BusOne has served ATM's 2027 timetable, so the departures no longer stop at the new year. Its calendar is not right for every holiday ([DATA-SOURCES](DATA-SOURCES.md)):
- **1 January:** weekday and holiday trips both run, 2,257 in all, against 443 on Sunday 3 January. The app is likely to show many buses that will not come, and it gives no warning.
- **29 March (Easter Monday) and 4 October:** national holidays that the timetable treats as ordinary Mondays.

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

## 0.3.0: finding your stop, and yourself
Asked for on 28 December 2026, after trying 0.2.0 on a phone. All of it is built and online, but not yet released as a version. One pull request each:
- Hear from BusOne's WebSocket when new bus positions are published (built, decision 034).
- Repair the stop names the feed garbles ("Mestat. SSina" for "Messina") (built).
- Stop search as a list on the page, by name, number or line, instead of the browser's dropdown (built).
- A better "Near me" (built). Measured with the location test page ([#24](https://github.com/IamHassanAb/messina-bus-arrivals/pull/24)): a phone's first answer was hours old and accurate only to 2 km, although the app asks for nothing older than 30 seconds; a fresh one a second later was good to 80 m, and to 5 m within half a minute. A laptop's first answer was 200 km wide. So: watch for a few seconds, keep the best recent reading, say how sure it is, and never list stops "near you" from a poor one.
- Set "I am here" by tapping the map, for when the device is wrong (built).
- Live position on the map, off until asked for, stopped when the page is hidden. The Privacy page changes with it (built).

Done when: all of the above is online, every stop can be found by typing, and "Near me" either lands where the user is or says that it can't.

## 0.4.0: journeys
From the user's position, or a chosen start, to a destination picked from stops, landmarks or the map: the lines to take, where to change, and the walks between. The route is worked out in the browser, so no service is told the start or the destination. The map still loads its pictures from OpenFreeMap for the area shown, which reveals roughly where that is.
- Each trip's last stop goes into the data (built).
- A route finder (RAPTOR) (built).
- Picking a destination, and up to three results (built, decisions 044 and 045).
- The journey drawn on the map (built, decision 046).

A date without a timetable says so, never "no route". Times without live data are labelled as scheduled. Address search is left out, since it would send what is typed to another company.

Done when: all of the above is online, and the page names the stops and lines between two points, or says truthfully why it can't.

## 0.5.0: install and favourites
- A manifest and service worker for `/app/` only: it installs as an app and the timetable works offline. Live data is never cached. Other pages can still be added by hand; no browser lets a site prevent that.
- Favourite stops, saved on the device.

Done when: the installed app shows arrivals with the phone offline, on Android and iPhone.

## 0.6.0: backend
- FastAPI, with Postgres on Supabase (Render's free database expires after 30 days; see [OPTIONS](OPTIONS.md)).
- Favourites on all your devices, using a sync code rather than an account, so no names or emails are stored.
- Arrivals never wait for the backend: a sleeping server delays only the sync.

Done when: a favourite added on one phone appears on another, and the app works with the server switched off.

## 0.7.0: how late buses run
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
