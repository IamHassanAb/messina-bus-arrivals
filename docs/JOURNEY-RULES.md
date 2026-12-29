# Journey rules

How the route finder (`web/src/lib/router.js`) gets from one point to another, and what the Directions view shows of it. It follows the timetable as [ARRIVAL-RULES](ARRIVAL-RULES.md) reads it: the same calendar, and times past midnight.

## Search
1. The question is a start, an end, and a date and time in Rome. The answer leaves at or after that time.
2. RAPTOR, in rounds: the earliest arrival with one bus, then two, then three. There are at most two changes.
3. Yesterday's, today's and tomorrow's trips are searched, so a late question can be answered by tomorrow's first bus.
4. An earlier bus in a journey is the latest one that still makes the next.

## Walking
- Distances are straight lines, made 1.3 times longer for the streets, walked at 1.2 m/s. Hills, stairs and barriers are not known.
- To the first stop and from the last: up to 500 m. Up to 1 km when that arrives at least 10 minutes sooner. With no stop that close, the three nearest within 1.5 km.
- Between two buses: a walk of up to 300 m, one at each change, with at least 60 seconds to spare.
- Walking all the way is offered when it takes 30 minutes or less. No journey that arrives later than walking is offered.

## Answer
- At most one journey for each number of buses, soonest arrival first. More changes are offered only when they arrive sooner.
- A journey arriving more than an hour after the soonest is left out.
- The finder chooses by the timetable. A bus the live feed reports as cancelled is not taken.
- The answer says how much timetable there is for the date: `full`, `partial` (past the weekly timetable, with trips added one by one) or `none`. With `none`, say there is no timetable, never that there is no route.

## On screen
- The start is the user's position unless another is chosen. A position rougher than 250 m is not used; the page asks where they start.
- The destination is one of the places in `web/src/data/landmarks.json`, a stop, or a point tapped on the map. Neither end goes into the address or leaves the browser.
- Live times are shown where BusOne has them, and every other time is marked scheduled.
- The time to leave is never later than the timetable's, as a late bus may make up time. It is earlier if the bus is early.
- When live times leave under 60 seconds for a change, the page says it may be missed.
- When the first bus is predicted early, too soon to walk to, the page says it may be gone, and goes on saying so after the predicted time has passed.
- Boarding and arrival are each labelled live or scheduled.
- When live position moves the start or end by about 100 m, the ways are worked out again.
- With no timetable for the date, the page says so, never that there is no route.
- A bus that left its stop before the question is not offered, even if it is running late.
- One way is drawn on the map: the first, or the one picked with "Show on the map", which stays picked when a later bus of the same lines takes over. Each bus follows its line's own path, joined to the stops where it is boarded and left; walks are dashed straight lines, not streets to follow. A bus whose path is not known is a faint straight line.

## Taken for granted
The data file keeps one time for each stop, and the finder lets a passenger off anywhere. That matches the timetable as long as:

- buses leave a stop at the time they reach it;
- boarding is forbidden only at a trip's last stop;
- alighting is forbidden only at its first.

The daily source check (`scripts/check_sources.py`) reports a timetable that breaks one of these.

## Not covered
- Addresses: typed text is matched against stops and the listed places only, so nothing is sent to an address search.
- Trains, the tram, coaches and ferries.
