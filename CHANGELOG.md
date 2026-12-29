# Changelog

Versions follow [docs/VERSIONING.md](docs/VERSIONING.md).

## Unreleased
- A test page, `/location-test.html`, shows what your browser reports as your position. The page keeps the results to itself.
- A tidier header and footer. The header is the same on every page; "Hide map" is on the map and "Pause motion" on the drawing. The footer is grouped, and the map screen has a short one.
- Stops are searched in a list under the box, by name, by number or by a line that leaves from there, with or without accents. Nothing is chosen until you tap a stop or press Enter, so a number such as 103 can be typed in full.
- The licences of the libraries and fonts the site is built from are linked from the footer.
- Buses on the map move as soon as BusOne has a new position, instead of up to 30 seconds later.
- Garbled stop names read correctly again: "Mestat. SSina" is now "Messina".
- "Near me" no longer takes a phone's first answer, which could be hours old and kilometres out. It waits a few seconds for a good one, says how close it is, and lists no stops when it only knows roughly where you are.
- "Set my position" on the map: tap where you are and the stops are listed from there, whatever your device thinks.
- Searching by line now also finds the stop where the line ends, and says in the list that it ends there.
- Live position: a button on the map shows you moving, keeps the map on you until you move it, and stops while the page is out of sight. It is off until you switch it on.
- Directions: pick where to go from well-known places, stops or a tap on the map, and see up to three ways there, with the walks, the lines, where to change and live times ([rules](docs/JOURNEY-RULES.md)).
- On 1 January 2027 the weekday buses are no longer listed beside the holiday ones, as ATM's calendar had them, and the page says so.
- The way is drawn on the map: each bus along its own path, walks dashed, with the line number where you board. "Show on the map" picks which of the ways is drawn.

## 0.2.0 (2026-12-28)
- The site is online, on Cloudflare Pages.
- The page footer has a "Report a problem" email link.
- The map library comes from the site itself, no longer from jsDelivr.
- Screen readers find the map as a named region.
- A location that arrives after you have picked a stop no longer brings back the stops near you.
- The app is rebuilt with Vue and lives at `/app/`. It works as before, and old `?stop=` links still open.
- A new look, with a light/dark switch. On a laptop the map sits beside the arrivals, and each stop lists the stops close by.
- New Home, Contact and Privacy pages. Old `/?stop=` links still open the stop.
- Home has a drawing of the Strait that follows as you scroll, with the Duomo, the university, the Madonnina and Torre Faro. It can be paused, stays still if your device asks for less motion, and the page works without it.
- Contact and Privacy have drawings too: letters flying to the Madonna of the Letter, and what leaves your phone or laptop.

## 0.1.2 (2026-12-27)
- From the day after ATM's timetable ends, the page says so, even if a few later dates have been added.
- Changes now go through pull requests with browser tests, and the data sources are checked daily.

## 0.1.1 (2026-12-27)
- The code is under the MIT licence.
- The page footer gives fuller credits, links the source code and says this is not an official ATM app.

## 0.1.0 (2026-12-27)
First version. It runs locally and is not deployed.

- Next buses at any stop, from ATM's timetable, with BusOne's live times where available.
- Search by stop name or number, and "Near me".
- Map with stops from street level; the two sides of a road are listed together.
- Buses on their way to the chosen stop, drawn on the map.
- A daily build that refreshes the timetable, and a switch that turns live data off.
