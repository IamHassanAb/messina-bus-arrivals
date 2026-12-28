// The route finder, on made-up timetables small enough to work out by hand.
import assert from 'node:assert/strict';
import { buildNetwork, planJourneys } from '../web/src/lib/router.js';

const secs = (clock) => {
  const [hours, minutes, seconds = 0] = clock.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
};

// Stops about 2 km apart, northwards, so that nobody walks between them. B2 is 167 m from B, and
// A0 222 m from A.
const STOPS = {
  A0: ['Before Alpha', 38.098, 15.5],
  A: ['Alpha', 38.1, 15.5],
  B: ['Beta', 38.12, 15.5],
  B2: ['Beta, round the corner', 38.1215, 15.5],
  C: ['Gamma', 38.14, 15.5],
  D: ['Delta', 38.16, 15.5],
  E: ['Epsilon', 38.18, 15.5],
  F: ['Phi', 38.1063, 15.5], // 700 m north of A: further than one would usually walk
};
const at = (stop) => STOPS[stop].slice(1);
const MONDAY = '2026-12-28';
const CHRISTMAS = '2026-12-25'; // a Friday, run as a Sunday

/** A snapshot of the given trips: [id, line, service, [stop, clock], [stop, clock], ...]. */
function snapshot(...timetable) {
  const data = {
    stops: STOPS,
    routes: {},
    trips: {},
    departures: {},
    calendar: { weekdays: ['1111100', '2026-12-01', '2026-12-31'], sundays: ['0000001', '2026-12-01', '2026-12-31'] },
    calendar_dates: { [CHRISTMAS]: { weekdays: 2, sundays: 1 }, '2027-01-02': { added: 1 } },
  };
  for (const [id, line, service, ...calls] of timetable) {
    data.routes[line] = [line, '', '#000000', '#ffffff'];
    calls.slice(0, -1).forEach(([stop, time], i) => {
      (data.departures[stop] ??= []).push([secs(time), id, i + 1]);
    });
    const [last, time] = calls.at(-1);
    data.trips[id] = [line, service, `To ${STOPS[last][0]}`, last, secs(time), calls.length];
  }
  return data;
}

const plan = (timetable, from, to, clock, date = MONDAY) =>
  planJourneys(buildNetwork(snapshot(...timetable)), from, to, { date, secs: secs(clock) });
/** "1 A>B 08:00-08:10" for a bus, "walk B>B2" for a walk. */
const told = (journey) => journey.legs.map((leg) => {
  const clock = (time) => new Date(time * 1000).toISOString().slice(11, 16);
  return leg.type === 'walk'
    ? `walk ${leg.from ?? 'start'}>${leg.to ?? 'end'}`
    : `${leg.route} ${leg.from}>${leg.to} ${clock(leg.depart)}-${clock(leg.arrive)}`;
});

// Direct.
const direct = [
  ['t1', '1', 'weekdays', ['A', '08:00'], ['B', '08:10'], ['C', '08:20']],
  ['t2', '1', 'weekdays', ['A', '09:00'], ['B', '09:10'], ['C', '09:20']],
];
let answer = plan(direct, at('A'), at('C'), '07:50');
assert.equal(answer.timetable, 'full');
assert.equal(answer.stopsNear, true);
assert.equal(answer.walk, null); // 4.4 km is too far to offer on foot
assert.equal(answer.journeys.length, 1);
assert.deepEqual(told(answer.journeys[0]), ['1 A>C 08:00-08:20']);
assert.deepEqual(answer.journeys[0].legs[0], {
  type: 'bus', routeId: '1', route: '1', tripId: 't1', headsign: 'To Gamma', serviceDate: MONDAY,
  from: 'A', to: 'C', fromSequence: 1, toSequence: 3, depart: secs('08:00'), arrive: secs('08:20'),
});
assert.deepEqual([answer.journeys[0].leave, answer.journeys[0].arrive, answer.journeys[0].changes], [secs('08:00'), secs('08:20'), 0]);
assert.deepEqual(told(plan(direct, at('A'), at('C'), '08:00:01').journeys[0]), ['1 A>C 09:00-09:20']);
// Nothing goes the other way.
assert.deepEqual(plan(direct, at('C'), at('A'), '07:50').journeys, []);

// A later bus that overtakes on the way is the one to take.
const overtaking = [
  ['stopping', '1', 'weekdays', ['A', '08:00'], ['B', '08:20'], ['C', '08:40']],
  ['express', '1', 'weekdays', ['A', '08:05'], ['B', '08:10'], ['C', '08:20']],
];
assert.deepEqual(told(plan(overtaking, at('A'), at('C'), '07:50').journeys[0]), ['1 A>C 08:05-08:20']);
assert.deepEqual(told(plan(overtaking, at('A'), at('C'), '08:00').journeys[0]), ['1 A>C 08:05-08:20']);

// A cancelled bus is not taken, on that date only.
const network = buildNetwork(snapshot(...direct));
const asked = { date: MONDAY, secs: secs('07:50') };
const off = { cancelled: new Set([`t1|${MONDAY}`]) };
assert.deepEqual(told(planJourneys(network, at('A'), at('C'), asked, off).journeys[0]), ['1 A>C 09:00-09:20']);
assert.deepEqual(told(planJourneys(network, at('A'), at('C'), { ...asked, date: '2026-12-29' }, off).journeys[0]), ['1 A>C 08:00-08:20']);

// One change, at the same stop. The first bus taken is the latest that still makes it.
const change = [
  ['a', '1', 'weekdays', ['A', '08:00'], ['B', '08:10']],
  ['b', '1', 'weekdays', ['A', '08:15'], ['B', '08:25']],
  ['c', '1', 'weekdays', ['A', '08:30'], ['B', '08:40']],
  ['d', '2', 'weekdays', ['B', '08:35'], ['D', '08:55']],
];
answer = plan(change, at('A'), at('D'), '07:50');
assert.deepEqual(told(answer.journeys[0]), ['1 A>B 08:15-08:25', '2 B>D 08:35-08:55']);
assert.equal(answer.journeys[0].changes, 1);
assert.equal(answer.journeys[0].leave, secs('08:15'));

// Half a minute is not enough to change.
const tight = [
  ['a', '1', 'weekdays', ['A', '08:00'], ['B', '08:30']],
  ['d', '2', 'weekdays', ['B', '08:30:30'], ['D', '08:50']],
  ['e', '2', 'weekdays', ['B', '08:45'], ['D', '09:05']],
];
assert.deepEqual(told(plan(tight, at('A'), at('D'), '07:50').journeys[0]), ['1 A>B 08:00-08:30', '2 B>D 08:45-09:05']);

// A change on foot, to a stop round the corner: 167 m takes about three minutes.
const onFoot = [
  ['a', '1', 'weekdays', ['A', '08:00'], ['B', '08:10']],
  ['f', '3', 'weekdays', ['B2', '08:13'], ['D', '08:30']],
  ['g', '3', 'weekdays', ['B2', '08:20'], ['D', '08:40']],
];
answer = plan(onFoot, at('A'), at('D'), '07:50');
assert.deepEqual(told(answer.journeys[0]), ['1 A>B 08:00-08:10', 'walk B>B2', '3 B2>D 08:20-08:40']);
assert.equal(answer.journeys[0].legs[1].secs, 181);

// A change is offered only when it arrives sooner, and the direct bus stays beside it.
const choice = [
  ['slow', '9', 'weekdays', ['A', '08:05'], ['D', '09:30']],
  ['a', '1', 'weekdays', ['A', '08:00'], ['B', '08:10']],
  ['d', '2', 'weekdays', ['B', '08:35'], ['D', '08:55']],
];
answer = plan(choice, at('A'), at('D'), '07:50');
assert.deepEqual(answer.journeys.map((j) => [j.changes, j.arrive]), [[1, secs('08:55')], [0, secs('09:30')]]);
const faster = [['quick', '9', 'weekdays', ['A', '08:05'], ['D', '08:30']], choice[1], choice[2]];
assert.deepEqual(plan(faster, at('A'), at('D'), '07:50').journeys.map((j) => j.changes), [0]);

// Nothing arriving hours after the soonest is listed, even with fewer changes.
const lateEvening = [
  ['a', '1', 'weekdays', ['A', '23:10'], ['B', '23:20']],
  ['d', '2', 'weekdays', ['B', '23:30'], ['D', '23:50']],
  ['slow', '9', 'weekdays', ['A', '08:05'], ['D', '09:30']],
];
assert.deepEqual(plan(lateEvening, at('A'), at('D'), '23:00').journeys.map((j) => j.changes), [1]);

// Two changes are the most: a journey of four buses is not found.
const chain = [
  ['a', '1', 'weekdays', ['A', '08:00'], ['B', '08:10']],
  ['b', '2', 'weekdays', ['B', '08:20'], ['C', '08:30']],
  ['c', '3', 'weekdays', ['C', '08:40'], ['D', '08:50']],
];
assert.equal(plan(chain, at('A'), at('D'), '07:50').journeys[0].changes, 2);
const longer = [...chain, ['d', '4', 'weekdays', ['D', '09:00'], ['E', '09:10']]];
assert.deepEqual(plan(longer, at('A'), at('E'), '07:50').journeys, []);

// After midnight: Monday's late bus is still running early on Tuesday.
const night = [
  ['late', 'N', 'weekdays', ['A', '24:30'], ['C', '24:50']],
  ['early', '1', 'weekdays', ['A', '08:00'], ['C', '08:20']],
];
answer = plan(night, at('A'), at('C'), '00:10', '2026-12-29');
assert.deepEqual([answer.journeys[0].leave, answer.journeys[0].legs[0].serviceDate], [secs('00:30'), MONDAY]);
// Late in the evening, the next bus is tomorrow morning's.
answer = plan([night[1]], at('A'), at('C'), '23:00');
assert.deepEqual([answer.journeys[0].leave, answer.journeys[0].legs[0].serviceDate], [secs('32:00'), '2026-12-29']);

// A holiday runs the Sunday buses.
const holiday = [
  ['w', '1', 'weekdays', ['A', '08:00'], ['C', '08:20']],
  ['s', '1F', 'sundays', ['A', '10:00'], ['C', '10:20']],
];
assert.deepEqual(told(plan(holiday, at('A'), at('C'), '07:00', CHRISTMAS).journeys[0]), ['1F A>C 10:00-10:20']);

// A date with no timetable says so; one with trips added by hand says it is partial.
const added = [['w', '1', 'weekdays', ['A', '08:00'], ['C', '08:20']], ['x', '1', 'added', ['A', '09:00'], ['C', '09:20']]];
answer = plan(added, at('A'), at('C'), '07:00', '2027-01-10');
assert.deepEqual([answer.journeys, answer.timetable], [[], 'none']);
answer = plan(added, at('A'), at('C'), '07:00', '2027-01-02');
assert.deepEqual([told(answer.journeys[0]), answer.timetable], [['1 A>C 09:00-09:20'], 'partial']);

// Walking to the first stop and from the last counts.
const south = [38.0965, 15.5]; // 167 m before A0, 389 m before A
const line = [
  ['t', '1', 'weekdays', ['A0', '08:00'], ['A', '08:02'], ['C', '08:20']],
  ['u', '1', 'weekdays', ['A0', '09:00'], ['A', '09:02'], ['C', '09:20']],
];
answer = plan(line, south, [38.141, 15.5], '07:00');
assert.deepEqual(told(answer.journeys[0]), ['walk start>A0', '1 A0>C 08:00-08:20', 'walk C>end']);
assert.equal(answer.journeys[0].leave, secs('08:00') - 181);
assert.equal(answer.journeys[0].arrive, secs('08:20') + 121);
// Too late to walk to the first stop.
assert.equal(plan(line, south, at('C'), '07:58').journeys[0].legs[1].depart, secs('09:00'));
// Of two stops the bus passes, board at the one with less walking.
assert.deepEqual(told(plan(line, [38.0995, 15.5], at('C'), '07:00').journeys[0]), ['walk start>A', '1 A>C 08:02-08:20']);

// A stop 700 m off is walked to only when that arrives much sooner.
const further = ['far', '7', 'weekdays', ['F', '08:00'], ['C', '08:20']];
const soon = ['near', '1', 'weekdays', ['A', '08:05'], ['C', '08:25']];
const late = ['near', '1', 'weekdays', ['A', '08:30'], ['C', '08:50']];
assert.deepEqual(told(plan([further, soon], at('A'), at('C'), '07:00').journeys[0]), ['1 A>C 08:05-08:25']);
assert.deepEqual(told(plan([further, late], at('A'), at('C'), '07:00').journeys[0]), ['walk start>F', '7 F>C 08:00-08:20']);
assert.equal(plan([further, late], at('A'), at('C'), '07:00').journeys.length, 1);
// And when there is no nearer way at all.
assert.deepEqual(told(plan([further], at('A'), at('C'), '07:00').journeys[0]), ['walk start>F', '7 F>C 08:00-08:20']);

// Close by: walking is offered, and no bus that arrives later than walking would.
answer = plan(line, at('A0'), at('A'), '07:00');
assert.deepEqual(answer.walk, { secs: 241 });
assert.deepEqual(answer.journeys, []);

// With no stop close, the nearest within 1.5 km will do; further than that there is none.
answer = plan(direct, [38.091, 15.5], at('C'), '07:00');
assert.deepEqual(told(answer.journeys[0]), ['walk start>A', '1 A>C 08:00-08:20']);
answer = plan(direct, [38.0, 15.5], at('C'), '07:00');
assert.deepEqual([answer.journeys, answer.stopsNear], [[], false]);
