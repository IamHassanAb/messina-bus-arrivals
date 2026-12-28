# Journey rules

How the route finder (`web/src/lib/router.js`) gets from one point to another. No screen uses it yet. It follows the timetable as [ARRIVAL-RULES](ARRIVAL-RULES.md) reads it: the same calendar, and times past midnight.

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
- Times are scheduled ones. Live delays are not applied yet.
- The answer says how much timetable there is for the date: `full`, `partial` (past the weekly timetable, with trips added one by one) or `none`. With `none`, say there is no timetable, never that there is no route.

## Taken for granted
The data file keeps one time for each stop, and the finder lets a passenger off anywhere. That matches the timetable as long as:

- buses leave a stop at the time they reach it;
- boarding is forbidden only at a trip's last stop;
- alighting is forbidden only at its first.

The daily source check (`scripts/check_sources.py`) reports a timetable that breaks one of these.

## Not covered
- Addresses: a start or end is a point, such as a stop or a place tapped on the map.
- Trains, the tram, coaches and ferries.
