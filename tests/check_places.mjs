// Checks web/src/lib/places.js on a few made-up stops.
import assert from 'node:assert/strict';
import { describeStops, groupStops, nearestPlaces } from '../web/src/lib/places.js';

const stops = {
  1: ['A north side', 38.19000, 15.55000],
  1001: ['A south side', 38.19010, 15.55000], // 11 m from 1
  2: ['B', 38.19030, 15.55000], // 22 m from 1001, whose nearest is 1
  3: ['C', 38.20000, 15.55000],
  1003: ['C far side', 38.20100, 15.55000], // 111 m away: not a pair
};
const { places, placeOf } = groupStops(stops);
assert.deepEqual(places.map((place) => place.ids.join('+')).sort(), ['1+1001', '1003', '2', '3']);
assert.equal(placeOf.get('1'), placeOf.get('1001'));
assert.deepEqual(nearestPlaces(places, 38.2, 15.55, 2).map((entry) => entry.place.ids), [['3'], ['1003']]);

const describe = describeStops({
  routes: { r: ['8', '', '#000', '#fff'], q: ['2', '', '#000', '#fff'] },
  trips: {
    t: ['r', 's', 'Port', '1003', 300, 5], u: ['q', 's', 'Depot', '3', 400, 2], v: ['r', 's', 'Port', '1003', 500, 5],
    w: ['q', 's', 'Nowhere', '2', 600, 1], // no departure of its own: a trip of one stop
    bare: ['r', 's', 'Port'],
  },
  departures: { 1: [[100, 't', 1]], 3: [[200, 't', 4]], 1001: [[300, 'u', 1]] },
});
assert.deepEqual(describe('1'), { towards: ['Port'], lines: ['8'], ending: [], next: '3' });
// Where the line goes on to finish is a next stop, and is known to be called at.
assert.equal(describe('3').next, '1003');
assert.deepEqual(describe('3'), { towards: ['Port'], lines: ['8'], ending: ['2'], next: '1003' });
assert.deepEqual(describe('1003'), { towards: [], lines: [], ending: ['8'], next: null });
assert.deepEqual(describe('2'), { towards: [], lines: [], ending: ['2'], next: null });
assert.deepEqual(describe('1000'), { towards: [], lines: [], ending: [], next: null });
