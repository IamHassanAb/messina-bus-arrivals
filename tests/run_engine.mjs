// Runs the JavaScript engine for the queries the parity check asks for.
// usage: node run_engine.mjs snapshot.json queries.json
import { readFileSync } from 'node:fs';
import { nextDepartures } from '../web/src/lib/engine.js';

const [snapshotPath, queriesPath] = process.argv.slice(2);
const read = (path) => JSON.parse(readFileSync(path, 'utf-8'));
const snapshot = read(snapshotPath);

const results = read(queriesPath).map(({ stop, date, secs }) =>
  nextDepartures(snapshot, stop, { date, secs })
    .map((d) => [d.tripId, d.route, d.headsign, d.serviceDate, d.stopSequence, d.secs]));

process.stdout.write(JSON.stringify(results));
