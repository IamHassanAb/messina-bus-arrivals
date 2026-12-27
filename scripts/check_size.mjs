// Is the built site still small? Compressed sizes of dist/, checked after `npm run build`.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const gzipped = (path) => gzipSync(readFileSync(new URL(path, dist))).length;

// In KiB. Set a little above what the first build measured; raise one only with a reason.
const LIMITS = {
  'the home page': 40,
  'the drawing on Home, loaded afterwards': 180, // of which three.js is most
  'the arrivals page, before the map': 40, // of which Vue is about 25
  'the map, loaded afterwards': 310,
};

/** The files an HTML page asks for straight away, the page itself included. */
function firstLoad(page) {
  const html = readFileSync(new URL(page, dist), 'utf-8');
  return [page, ...[...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((match) => match[1])];
}

const total = (files) => files.reduce((sum, file) => sum + gzipped(file), 0) / 1024;
const sizes = {
  'the home page': total(firstLoad('index.html')),
  'the drawing on Home, loaded afterwards': total(readdirSync(new URL('assets/', dist))
    .filter((name) => /^homeScene-.*[.]js$/.test(name)).map((name) => `assets/${name}`)),
  'the arrivals page, before the map': total(firstLoad('app/index.html')),
  'the map, loaded afterwards': total(readdirSync(new URL('assets/', dist))
    .filter((name) => name.startsWith('stopMap-')).map((name) => `assets/${name}`)),
};

let over = false;
for (const [what, size] of Object.entries(sizes)) {
  const limit = LIMITS[what];
  // Nothing found means the check looks in the wrong place, which must not pass.
  const bad = !size || size > limit;
  over ||= bad;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${what}: ${size.toFixed(1)} KiB (limit ${limit})`);
}
process.exit(over ? 1 : 0);
