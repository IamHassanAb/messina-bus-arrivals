// Checks web/src/lib/format.js and board.js, the words and lists the page shows.
import assert from 'node:assert/strict';
import { arrivalsAt, warnings } from '../web/src/lib/board.js';
import { clock, isEstimate, lateness, rounded, shortList, towards } from '../web/src/lib/format.js';

assert.deepEqual([clock(0), clock(90061), clock(-60)], ['00:00', '01:01', '23:59']);
assert.deepEqual([0, 180, -120].map((late) => lateness({ expected: 1000 + late, secs: 1000 })),
  ['on time', '3 min late', '2 min early']);
assert.deepEqual([3, 96, 420, 1530].map(rounded), ['about 10 m', 'about 100 m', 'about 400 m', 'about 1.5 km']);
assert.equal(shortList(['1', '2']), '1, 2');
assert.equal(shortList(['1', '2', '3', '4', '5', '6', '7', '8']), '1, 2, 3, 4, 5, 6 +2');
assert.equal(towards([]), 'End of the line');
assert.equal(towards(['Port', 'Station']), 'Towards Port, Station');
assert.equal(towards(['Port', 'Station', 'Depot']), 'Towards Port, Station +1 more');

const snapshot = {
  meta: { valid_to: '2027-01-02', provisional: false },
  routes: { r: ['8', '', '#000', '#fff'] },
  trips: { t: ['r', 'daily', 'Port'] },
  departures: { 1: [[36000, 't', 1]] },
  calendar: { daily: ['1111111', '2026-01-01', '2026-12-31'] },
  calendar_dates: {},
};
assert.deepEqual(warnings(snapshot, '2026-12-31'), []);
assert.deepEqual(warnings(snapshot, '2027-01-01'),
  ["ATM's published timetable ended on 2026-12-31. Only trips added since then are shown."]);
assert.deepEqual(warnings({ ...snapshot, meta: { valid_to: '2027-01-02', provisional: true } }, '2027-01-03'),
  ["ATM's published timetable ended on 2026-12-31.",
    'This timetable is provisional: dates were added by BusOne, not published by ATM.']);

// A holiday the build had to correct says so, on that day only.
const corrected = { ...snapshot, calendar: { daily: ['1111111', '2026-12-28', '2027-12-31'] }, meta: { corrected: ['2027-01-01'] } };
assert.deepEqual(warnings(corrected, '2027-01-01'),
  ["Today is a holiday, but ATM's calendar also lists the weekday buses. They are left out here."]);
assert.deepEqual(warnings(corrected, '2027-01-02'), []);

// A minute after its time, a bus with no live data is gone; tomorrow's run is still within 24 hours.
const now = { date: '2026-12-01', secs: 36060 };
assert.deepEqual(arrivalsAt(snapshot, null, '1', now, 0).map((d) => [d.serviceDate, d.live]), [['2026-12-02', false]]);
assert.deepEqual(arrivalsAt(snapshot, null, '1', { ...now, secs: 35000 }, 0, { hours: 1 }).map((d) => d.secs), [36000]);

// Only a live time with a wide uncertainty is marked as approximate.
assert.equal(isEstimate({ live: true, uncertainty: 600 }), true);
assert.equal(isEstimate({ live: true, uncertainty: 30 }), false);
assert.equal(isEstimate({ live: false, uncertainty: null }), false);
