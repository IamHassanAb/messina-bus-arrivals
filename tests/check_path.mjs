// Where a journey runs on the map (docs/JOURNEY-RULES.md).
import assert from 'node:assert/strict';
import { drawnWay, journeyKey, journeyPath, pathsFor, wayKey } from '../web/src/lib/path.js';

const snapshot = {
  meta: { source_sha256: 'abc' },
  stops: { 1: ['A', 38.1, 15.5], 2: ['B', 38.2, 15.6], 3: ['C', 38.3, 15.7] },
  routes: { r: ['8', '', '#c62828', '#ffffff'] },
};
// One line past three stops, with a bend between the first two.
const paths = {
  source_sha256: 'abc',
  paths: [{ line: [3810000, 1550000, 5000, 9000, 5000, 1000, 10000, 10000], seq: [1, 4, 5], at: [0, 2, 3] }],
  trips: { t: 0 },
};
const bus = { type: 'bus', tripId: 't', route: '8', routeId: 'r', from: '1', to: '2', fromSequence: 1, toSequence: 4 };
const journey = { legs: [{ type: 'walk', from: null, to: '1' }, bus, { type: 'walk', from: '2', to: null }] };
const from = { lat: 38.0, lon: 15.4 };
const to = { lat: 38.4, lon: 15.8 };
const draw = (legs, file = paths) => journeyPath({ legs }, from, to, snapshot, file);

// The bus follows its path between its two stops; the walks run straight from and to the ends.
const drawn = draw(journey.legs);
assert.deepEqual(drawn.lines.map((line) => [line.walk, line.rough]), [[true, false], [false, false], [true, false]]);
assert.deepEqual(drawn.lines[0].points, [[15.4, 38.0], [15.5, 38.1]]);
// The path, joined to both its stops.
assert.deepEqual(drawn.lines[1].points, [[15.5, 38.1], [15.5, 38.1], [15.59, 38.15], [15.6, 38.2], [15.6, 38.2]]);
assert.deepEqual(drawn.lines[2].points, [[15.6, 38.2], [15.8, 38.4]]);
assert.deepEqual(drawn.calls, [[15.5, 38.1], [15.6, 38.2]]);
assert.deepEqual(drawn.boards, [{ point: [15.5, 38.1], route: '8', colour: '#c62828', textColour: '#ffffff' }]);

// Boarded partway along, only the piece from that stop on is drawn.
const onward = { ...bus, from: '2', to: '3', fromSequence: 4, toSequence: 5 };
assert.deepEqual(draw([onward]).lines[0].points, [[15.6, 38.2], [15.6, 38.2], [15.7, 38.3], [15.7, 38.3]]);
// A stop off its line is still reached.
const aside = { ...snapshot, stops: { ...snapshot.stops, 2: ['B', 38.202, 15.603] } };
assert.deepEqual(journeyPath({ legs: [bus] }, from, to, aside, paths).lines[0].points.slice(-2), [[15.6, 38.2], [15.603, 38.202]]);

// Without the file, the trip or the stop's place in it, the two stops are joined and marked so.
for (const [leg, file] of [[bus, null], [{ ...bus, tripId: 'other' }, paths], [{ ...bus, fromSequence: 2 }, paths], [{ ...bus, toSequence: 9 }, paths]]) {
  assert.deepEqual(draw([leg], file).lines, [{ walk: false, rough: true, points: [[15.5, 38.1], [15.6, 38.2]] }]);
}

assert.equal(pathsFor(paths, snapshot), paths);
assert.equal(pathsFor({ ...paths, source_sha256: 'old' }, snapshot), null);

// A journey is the same one while it takes the same buses between the same stops.
assert.equal(journeyKey(journey), 't:1:2');
assert.equal(journeyKey({ legs: [bus, { type: 'walk' }, { ...bus, tripId: 'u', from: '2', to: '3' }] }), 't:1:2 u:2:3');

// A picked way stays picked when a later bus runs it; once it is not offered, the first is drawn.
const first = { legs: [{ ...bus, routeId: 's', to: '3' }] };
const later = { legs: [{ ...bus, tripId: 'u' }] };
assert.equal(wayKey(later), wayKey(journey));
assert.equal(drawnWay([first, later], wayKey(journey)), later);
assert.equal(drawnWay([first], wayKey(journey)), first);
assert.equal(drawnWay([], ''), undefined);
