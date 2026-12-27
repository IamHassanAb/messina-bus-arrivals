// Checks web/src/lib/engine.js on a small made-up timetable.
import assert from 'node:assert/strict';
import { nextDepartures, romeNow, serviceActive, timetableEnd } from '../web/src/lib/engine.js';

const snapshot = {
  routes: { r: ['8', '', '#000', '#fff'], s: ['2', '', '#000', '#fff'] },
  trips: { day: ['r', 'weekdays', 'Port'], twin: ['s', 'weekdays', 'Port'], night: ['r', 'weekdays', 'Depot'] },
  departures: { 1: [[600, 'day', 3], [600, 'twin', 4], [87000, 'night', 9]] }, // 87000 is 00:10 the day after
  calendar: { weekdays: ['1111100', '2026-01-01', '2026-12-31'] },
  calendar_dates: { '2026-12-08': { weekdays: 2 }, '2027-01-02': { weekdays: 1 } },
};

assert.equal(timetableEnd(snapshot), '2026-12-31');
assert.equal(serviceActive(snapshot, 'weekdays', '2026-12-07'), true); // a Monday
assert.equal(serviceActive(snapshot, 'weekdays', '2026-12-06'), false); // a Sunday
assert.equal(serviceActive(snapshot, 'weekdays', '2026-12-08'), false); // removed
assert.equal(serviceActive(snapshot, 'weekdays', '2027-01-02'), true); // added
assert.equal(serviceActive(snapshot, 'unknown', '2026-12-07'), false);

// Tuesday 00:05: Monday's night bus is still to come; equal times are ordered by line.
const found = nextDepartures(snapshot, '1', { date: '2026-12-01', secs: 300 }, { limit: 3 });
assert.deepEqual(found.map((d) => [d.route, d.secs, d.serviceDate]),
  [['2', 600, '2026-12-01'], ['8', 600, '2026-11-30'], ['8', 600, '2026-12-01']]);
assert.deepEqual(nextDepartures(snapshot, 'nowhere', { date: '2026-12-01', secs: 0 }), []);

// Rome is an hour ahead of UTC in winter and two in summer.
assert.deepEqual(romeNow(new Date('2026-12-31T23:30:00Z')), { date: '2027-01-01', secs: 1800 });
assert.deepEqual(romeNow(new Date('2026-07-01T12:00:05Z')), { date: '2026-07-01', secs: 50405 });
