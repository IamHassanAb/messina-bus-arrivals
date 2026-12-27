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
  routes: { r: ['8', '', '#000', '#fff'] },
  trips: { t: ['r', 's', 'Port'] },
  departures: { 1: [[100, 't', 1]], 3: [[200, 't', 4]] },
});
assert.deepEqual(describe('1'), { towards: ['Port'], lines: ['8'], next: '3' });
assert.deepEqual(describe('2'), { towards: [], lines: [], next: null });
