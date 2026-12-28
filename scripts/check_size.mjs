// Is the built site still small? Compressed sizes of dist/, checked after `npm run build`.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const gzipped = (path) => gzipSync(readFileSync(new URL(path, dist))).length;

// In KiB. Set a little above what the first build measured; raise one only with a reason.
const LIMITS = {
  'the home page': 40,
  'the drawing on Home, loaded afterwards': 180, // of which three.js is most
  'the drawing on Contact, loaded afterwards': 180,
  'the drawing on Privacy, loaded afterwards': 180,
  // Of which Vue is about 25. Raised from 40 for the stop list, "Near me" and live position (decision 040).
  'the arrivals page, before the map': 45,
  'the map, loaded afterwards': 310,
  'the directions, loaded when first opened': 12, // the route finder and its screen
};

/** The files an HTML page asks for straight away, the page itself included. */
function firstLoad(page) {
  const html = readFileSync(new URL(page, dist), 'utf-8');
  return [page, ...[...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((match) => match[1])];
}

const total = (files) => files.reduce((sum, file) => sum + gzipped(file), 0) / 1024;

/** A drawing's file and everything it brings with it that the page has not loaded already. */
function drawing(page, name) {
  const already = new Set(firstLoad(page));
  const entry = readdirSync(new URL('assets/', dist)).find((file) => file.startsWith(`${name}-`) && file.endsWith('.js'));
  const files = new Set(entry ? [`assets/${entry}`] : []);
  for (const file of files) { // the set grows while it is walked
    for (const [, needed] of readFileSync(new URL(file, dist), 'utf-8').matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) {
      if (!already.has(`assets/${needed}`)) files.add(`assets/${needed}`);
    }
  }
  return [...files];
}

/** The same, with its styles: the drawings have none. */
function screen(page, name) {
  const styles = readdirSync(new URL('assets/', dist)).filter((file) => file.startsWith(`${name}-`) && file.endsWith('.css'));
  return [...drawing(page, name), ...styles.map((file) => `assets/${file}`)];
}

const sizes = {
  'the home page': total(firstLoad('index.html')),
  'the drawing on Home, loaded afterwards': total(drawing('index.html', 'homeScene')),
  'the drawing on Contact, loaded afterwards': total(drawing('contact/index.html', 'contactScene')),
  'the drawing on Privacy, loaded afterwards': total(drawing('privacy/index.html', 'privacyScene')),
  'the arrivals page, before the map': total(firstLoad('app/index.html')),
  'the map, loaded afterwards': total(readdirSync(new URL('assets/', dist))
    .filter((name) => name.startsWith('stopMap-')).map((name) => `assets/${name}`)),
  'the directions, loaded when first opened': total(screen('app/index.html', 'DirectionsPanel')),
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
