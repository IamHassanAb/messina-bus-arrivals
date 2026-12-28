// Live times over a journey, and what is said when there is none (docs/JOURNEY-RULES.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { duration, stopDetails } from '../web/src/lib/format.js';
import { noJourney, withLive } from '../web/src/lib/journey.js';
import { cancelledTrips, indexFeed } from '../web/src/lib/live.js';

const now = { date: '2026-12-27', secs: 36000 }; // 10:00
const epoch = 1_000_000;
const at = (secs) => epoch + (secs - now.secs);

const bus = (tripId, route, depart, arrive) =>
  ({ type: 'bus', tripId, route, serviceDate: now.date, fromSequence: 2, toSequence: 5, depart, arrive });
// Walk 2 minutes, line 1 10:10-10:20, walk 1 minute, line 2 10:25-10:40, walk 3 minutes.
const journey = {
  leave: 36480, arrive: 38580, changes: 1,
  legs: [
    { type: 'walk', secs: 120 }, bus('a', '1', 36600, 37200),
    { type: 'walk', secs: 60 }, bus('b', '2', 37500, 38400), { type: 'walk', secs: 180 },
  ],
};
const stop = (stop_sequence, secs, uncertainty = 30) => ({ stop_sequence, arrival: { time: at(secs), uncertainty } });
const feed = (...trips) => indexFeed({
  header: { timestamp: epoch },
  entity: trips.map(([tripId, stops, extra]) => ({ trip_update: { trip: { trip_id: tripId, start_date: '20261227', ...extra }, stop_time_update: stops } })),
});
const read = (index) => withLive(journey, index, now, epoch);

// Without live data the timetable stands.
let shown = read(null);
assert.deepEqual([shown.leave, shown.arrive, shown.trouble], [36480, 38580, []]);
assert.deepEqual(shown.legs[1].on, { secs: 36600, scheduled: 36600, live: false });

// A late first bus: the time to leave stays, and the change is in doubt.
shown = read(feed(['a', [stop(2, 36900), stop(5, 37460)]]));
assert.equal(shown.leave, 36480);
assert.deepEqual(shown.legs[1].on, { secs: 36900, scheduled: 36600, live: true, uncertainty: 30 });
assert.equal(shown.legs[1].off.secs, 37460);
assert.deepEqual(shown.trouble, ['You may miss the change to line 2.']);
// A second bus that is late too gives the time back, and arrives later.
shown = read(feed(['a', [stop(5, 37460)]], ['b', [stop(2, 37700), stop(5, 38700)]]));
assert.deepEqual([shown.trouble, shown.arrive], [[], 38880]);

// An early first bus means leaving sooner.
shown = read(feed(['a', [stop(2, 36420)]]));
assert.deepEqual([shown.leave, shown.trouble], [36300, []]); // early, with time to walk there

// A cancelled bus, and one that will not call.
const off = feed(['b', [], { schedule_relationship: 'CANCELED' }]);
assert.deepEqual(read(off).trouble, ['Line 2 is cancelled.']);
assert.deepEqual(cancelledTrips(off), ['b|2026-12-27']);
assert.deepEqual(cancelledTrips(null), []);
assert.deepEqual(read(feed(['a', [{ stop_sequence: 5, schedule_relationship: 'SKIPPED' }]])).trouble,
  ['Line 1 will miss out one of these stops.']);

// An early bus that cannot be walked to any more.
assert.deepEqual(read(feed(['a', [stop(2, 36060)]])).trouble, ['Line 1 is running early and may be gone before you get there.']);

// A predicted time well past gives no time to show, but the warning stays.
shown = read(feed(['a', [stop(2, 35800)]]));
assert.equal(shown.legs[1].on.live, false);
assert.deepEqual(shown.trouble, ['Line 1 is running early and may be gone before you get there.']);
assert.equal(shown.leave, 35680); // not put back to the timetable's time

// From a stop to a stop: no walks to count.
const bare = { legs: [bus('a', '1', 36600, 37200), bus('b', '2', 37500, 38400)] };
shown = withLive(bare, feed(['a', [stop(5, 37480)]]), now, epoch);
assert.deepEqual([shown.leave, shown.arrive], [36600, 38400]);
assert.deepEqual(shown.trouble, ['You may miss the change to line 2.']);

const none = { journeys: [], walk: null, timetable: 'full', stopsNear: true };
assert.equal(noJourney({ ...none, journeys: [journey] }), '');
assert.match(noJourney({ ...none, timetable: 'none' }), /^There is no timetable for today/);
assert.match(noJourney({ ...none, walk: { secs: 60 } }), /sooner than walking/);
assert.match(noJourney({ ...none, stopsNear: false }), /no bus stop within 1.5 km/);
assert.match(noJourney(none), /between now and tomorrow night/);

assert.deepEqual([duration(10), duration(1980), duration(3900), duration(7200)], ['1 min', '33 min', '1 h 5 min', '2 h']);
assert.equal(stopDetails({ id: '7', lines: ['8'], ending: ['42'], towards: ['Port'] }), 'line 8 · last stop of line 42 · Towards Port · stop 7');
assert.equal(stopDetails({ id: '7', lines: [], ending: ['8', '42'], towards: [] }), 'last stop of lines 8, 42 · stop 7');
assert.equal(stopDetails({ id: '7', lines: [], ending: [], towards: [] }), 'End of the line · stop 7');

// The places offered as destinations are each named once and lie in Messina.
const places = JSON.parse(readFileSync(new URL('../web/src/data/landmarks.json', import.meta.url), 'utf-8'));
assert.equal(new Set(places.map((place) => place.id)).size, places.length);
for (const { name, lat, lon } of places) {
  assert.ok(name && lat > 38.05 && lat < 38.32 && lon > 15.45 && lon < 15.7, name);
}
