// Checks web/src/lib/live.js against docs/ARRIVAL-RULES.md with a made-up feed.
import assert from 'node:assert/strict';
import { indexFeed, overlay } from '../web/src/lib/live.js';
import { approaching, nextBus } from '../web/src/lib/vehicles.js';

const now = { date: '2026-12-27', secs: 36000 }; // 10:00
const epoch = 1_000_000;
const at = (secs) => epoch + (secs - now.secs); // Unix time of a time today

const departure = (tripId, secs, stopSequence = 5, serviceDate = now.date) =>
  ({ tripId, secs, stopSequence, serviceDate, route: tripId });
const stop = (stop_sequence, extra) => ({ stop_sequence, schedule_relationship: 'SCHEDULED', ...extra });
const trip = (trip_id, stops, extra = {}) =>
  ({ trip_update: { trip: { trip_id, start_date: '20261227', ...extra }, stop_time_update: stops } });
const arriving = (secs, uncertainty = 30) => ({ arrival: { time: at(secs), delay: 0, uncertainty } });

const feed = indexFeed({
  header: { timestamp: epoch - 10 },
  entity: [
    trip('late', [stop(5, arriving(36300, 600))]), // scheduled 09:50, coming 10:05
    trip('gone', [stop(5, arriving(35800))]), // predicted over 60 s ago: ignored
    trip('cancelled', [], { schedule_relationship: 'CANCELED' }),
    trip('nodata', [stop(5, { schedule_relationship: 'NO_DATA' })]),
    trip('carried', [stop(3, { departure: { delay: 120 } })]),
    trip('unknown', [stop(3, { departure: { delay: 120 } }), stop(4, { schedule_relationship: 'NO_DATA' })]),
    trip('skipped', [stop(5, { schedule_relationship: 'SKIPPED' })]),
    trip('tomorrow', [stop(5, arriving(36060))]),
  ],
});

const departures = [
  departure('late', 35400), departure('gone', 36600), departure('cancelled', 36100),
  departure('nodata', 36200), departure('carried', 36240), departure('unknown', 36400),
  departure('skipped', 36500), departure('tomorrow', 36700, 5, '2026-12-28'),
  departure('left', 35900), // no live data and already past
];

const rows = overlay(departures, feed, now, epoch);
assert.deepEqual(rows.map((r) => [r.tripId, r.expected, r.live]), [
  ['nodata', 36200, false],
  ['late', 36300, true],
  ['carried', 36360, true],
  ['unknown', 36400, false],
  ['gone', 36600, false],
  ['tomorrow', 36700, false], // another service date: today's prediction does not apply
]);
assert.equal(rows[1].uncertainty, 600);

// A feed older than 60 s is not used at all.
const stale = overlay(departures, feed, now, epoch + 60);
assert.ok(stale.every((r) => !r.live));
assert.ok(stale.some((r) => r.tripId === 'cancelled'));
assert.deepEqual(overlay(departures, null, now, epoch), stale);

// Buses on the way: not yet past the stop, and seen recently.
const network = {
  routes: { r: ['8', '', '#ff0000', '#ffffff'] },
  trips: { a: ['r', 's', 'Port'], b: ['r', 's', 'Port'], c: ['r', 's', 'Port'] },
  departures: { 9: [[1, 'a', 6], [2, 'b', 6], [3, 'c', 6]] },
};
const vehicle = (trip_id, current_stop_sequence, timestamp = epoch - 70) => ({
  id: trip_id,
  vehicle: { trip: { trip_id }, current_stop_sequence, timestamp, position: { latitude: 38, longitude: 15, bearing: 90 } },
});
const buses = approaching({ entity: [vehicle('a', 4), vehicle('b', 7), vehicle('c', 2, epoch - 400), vehicle('x', 1), vehicle('a', undefined)] }, network, ['9'], epoch);
assert.deepEqual(buses.map((b) => [b.id, b.line, b.stopsBefore, b.age]), [['a', '8', 2, 70]]);

// The bus brought into view: first due on the chosen side, not simply the nearest in stops.
const bus = (tripId, stop, stopsBefore) => ({ tripId, stop, stopsBefore });
const pairBuses = [bus('near', '9', 1), bus('due', '9', 4), bus('across', '10', 0)];
const pick = (stop, ...trips) => nextBus(pairBuses, stop, trips.map((tripId) => ({ tripId }))).tripId;
assert.equal(pick('9', 'gone', 'due', 'near'), 'due');
assert.equal(pick('9'), 'near'); // no times: fewest stops, same side
assert.equal(pick('11'), 'across'); // nothing on that side: any bus
