// Checks web/src/lib/search.js on a few made-up stops.
import assert from 'node:assert/strict';
import { findStops, indexStops } from '../web/src/lib/search.js';

const stops = {
  1: ['Deposito ATM', 38.19, 15.55],
  10: ['Via Libertà 2', 38.19, 15.55],
  103: ['Viale della Libertà', 38.19, 15.55],
  1030: ["Viale Stagno D'Alcontres", 38.19, 15.55],
  27: ['Massa Sant. Lucia', 38.19, 15.55],
  5: ['Piazza Cairoli', 38.19, 15.55],
  6: ['Via Libertà 10', 38.19, 15.55],
  7: ['Largo Piazza', 38.19, 15.55],
};
const lines = { 5: ['27', '8'], 6: ['27-35'], 103: ['1 BIS'] };
const ending = { 7: ['42'] }; // a line that only finishes there is still found by
const index = indexStops(stops, (id) => ({ lines: lines[id] ?? [], towards: [], ending: ending[id] }));
const found = (query) => findStops(index, query).map((stop) => stop.id);

// A number: that stop first, then stops whose number starts with it.
assert.deepEqual(found('103'), ['103', '1030']);
// A number in a name counts too, after those.
assert.deepEqual(found('1'), ['1', '10', '103', '1030', '6']);
// A line comes before the stops whose number merely starts the same way.
assert.deepEqual(found('27'), ['27', '5', '6']);
assert.deepEqual(found('8'), ['5']);
assert.deepEqual(found('42'), ['7']);
assert.deepEqual(found('1bis'), ['103']);
// Line names as they are written, with a space or a dash.
for (const line of ['1 bis', '1 BIS viale']) assert.deepEqual(found(line), ['103'], line);
for (const line of ['27-35', '27 35', '35']) assert.deepEqual(found(line), ['6'], line);
assert.deepEqual(found('2735'), []);
// Names: accents, capitals and word order don't matter; numbers in names sort as numbers.
assert.deepEqual(found('liberta'), ['10', '6', '103']); // "… 2", then "… 10"
assert.deepEqual(found('LIBERTÀ viale'), ['103']);
// A first word that fits counts for more than a later one.
assert.deepEqual(found('p'), ['5', '7']); // "Piazza …" before "Largo Piazza", against name order
assert.deepEqual(found('alcontres'), ['1030']);
assert.deepEqual(found('dalcontres'), ['1030']);
assert.deepEqual(found("d'alc"), ['1030']);
for (const saint of ['santa lucia', 'san lucia', 'santo lucia', 's. lucia']) assert.deepEqual(found(saint), ['27'], saint);
// Every word has to fit.
assert.deepEqual(found('liberta cairoli'), []);
assert.deepEqual(found('  '), []);
assert.deepEqual(found('…'), []);
