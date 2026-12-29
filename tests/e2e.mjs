// The built page in a real browser: npm run test:e2e
// Timetable and BusOne are stubbed, so results don't depend on the time of day or on their servers.
// Needs `npm ci`, and Chrome or Edge (or set CHROME_BIN).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { addDays, romeNow } from '../web/src/lib/engine.js';

const SITE = fileURLToPath(new URL('../dist/', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const BROWSERS = [
  process.env.CHROME_BIN,
  '/usr/bin/google-chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf-8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A small timetable and live feed around the present moment. */
function fixtures({ ended = false, pair = false, modelled = false, many = false, terminus = false, journeys = false, choice = false, cancelled } = {}) {
  const epoch = Math.floor(Date.now() / 1000);
  const { date, secs } = romeNow(new Date(epoch * 1000));
  const startDate = date.replaceAll('-', '');
  // Ended: the weekly timetable stopped yesterday, and one later date was added by hand.
  const lastDay = addDays(date, ended ? -1 : 1);
  const data = {
    snapshot: {
      format: 2,
      meta: { built_at: `${date}T00:00:00Z`, valid_from: addDays(date, -1), valid_to: addDays(date, 1), provisional: false },
      stops: { 1: ['Alpha Street', 38.19, 15.55], 2: ['Beta Square', 38.195, 15.554] },
      routes: { r: ['8', '', '#c62828', '#ffffff'] },
      trips: { t1: ['r', 'daily', 'Port'], t2: ['r', 'daily', 'Port'] },
      departures: { 1: [[secs + 300, 't1', 2], [secs + 900, 't2', 2]], 2: [[secs + 420, 't1', 3]] },
      calendar: { daily: ['1111111', addDays(date, -2), lastDay] },
      calendar_dates: ended ? { [addDays(date, 1)]: { daily: 1 } } : {},
    },
    updates: {
      header: { timestamp: epoch },
      entity: [{ id: 'u1', trip_update: {
        trip: { trip_id: 't1', start_date: startDate },
        stop_time_update: [{ stop_sequence: 2, arrival: { time: epoch + 480, uncertainty: modelled ? 600 : 30 } }],
      } }],
    },
    vehicles: {
      header: { timestamp: epoch },
      entity: [{ id: 'bus1', vehicle: {
        trip: { trip_id: 't1' }, current_stop_sequence: 1, current_status: 'IN_TRANSIT_TO', timestamp: epoch - 30,
        position: { latitude: 38.188, longitude: 15.549, bearing: 45 },
      } }],
    },
  };
  // For directions: line 8 ends at Beta Square, too far to walk, and line 42 goes on from there.
  if (journeys) {
    data.snapshot.stops[2] = ['Beta Square', 38.23, 15.58];
    data.snapshot.stops[3] = ['Omega Depot', 38.26, 15.6];
    data.snapshot.routes.q = ['42', '', '#c62828', '#ffffff'];
    data.snapshot.trips = {
      t1: ['r', 'daily', 'Port', '2', secs + 720, 3], t2: ['r', 'daily', 'Port', '2', secs + 1320, 3],
      late: ['q', 'daily', 'Depot', '3', secs + 1500, 2],
    };
    data.snapshot.departures = { 1: data.snapshot.departures[1], 2: [[secs + 900, 'late', 1]] }; // only the first line 8 bus makes it
    data.snapshot.meta.source_sha256 = 'made-up';
    data.paths = {
      format: 1, source_sha256: 'made-up',
      paths: [{ line: [3819000, 1555000, 4000, 3000], seq: [2, 3], at: [0, 1] }, { line: [3823000, 1558000, 3000, 2000], seq: [1, 2], at: [0, 1] }],
      trips: { t1: 0, t2: 0, late: 1 },
    };
  }
  // A second way: line 3 goes there without a change, and arrives later.
  if (choice) {
    data.snapshot.routes.s = ['3', '', '#1d4ed8', '#ffffff'];
    data.snapshot.trips.slow = ['s', 'daily', 'Depot', '3', secs + 2500, 2];
    data.snapshot.departures[1].splice(1, 0, [secs + 600, 'slow', 1]);
  }
  if (cancelled) {
    data.updates.entity = [{ id: 'u1', trip_update: { trip: { trip_id: cancelled, start_date: startDate, schedule_relationship: 'CANCELED' } } }];
  }
  // A stop that nothing leaves from, where line 42 finishes.
  if (terminus) {
    data.snapshot.stops[3] = ['Omega Depot', 38.21, 15.57];
    data.snapshot.routes.q = ['42', '', '#c62828', '#ffffff'];
    data.snapshot.trips.late = ['q', 'daily', 'Depot', '3', secs + 4000, 2];
    data.snapshot.departures[2].push([secs + 3600, 'late', 1]);
  }
  // More stops of one name than the list shows at first.
  if (many) for (let n = 1; n <= 11; n += 1) data.snapshot.stops[100 + n] = [`Gamma Road ${n}`, 38.2 + n / 1000, 15.56];
  // A second stop facing the first one, with more buses than fit at once.
  if (pair) {
    data.snapshot.stops[1001] = ['Alpha Street', 38.1901, 15.55];
    data.snapshot.trips.back = ['r', 'daily', 'Station'];
    data.snapshot.departures[1001] = [600, 1200, 1800, 2400, 3000, 3600].map((after) => [secs + after, 'back', 2]);
  }
  return data;
}

// Runs in the page before its own scripts. Kept self-contained: it is sent as text.
function stubNetwork(data, { busoneDown, liveOff, location, timetableDown, slowMap, slowFeed }) {
  const real = window.fetch;
  window.busoneCalls = [];
  const reply = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
  // The app watches the position: each reading of `location` arrives in turn.
  if (location) {
    navigator.geolocation.watchPosition = (found) => {
      for (const { secondsOld = 0, ...coords } of [location].flat()) {
        setTimeout(() => found({ coords, timestamp: Date.now() - secondsOld * 1000 }), 0);
      }
      return 1;
    };
    navigator.geolocation.clearWatch = () => {};
  }
  // Stands in for BusOne's notices: a test says what arrives, or drops the line.
  window.sockets = [];
  window.sent = [];
  window.WebSocket = class {
    constructor(url) { this.url = url; this.open = true; window.sockets.push(this); }
    send(message) { window.sent.push(message); }
    close() { this.open = false; this.onclose?.(); }
    say(message) { this.onmessage?.({ data: JSON.stringify(message) }); }
  };
  window.fetch = (input, init) => {
    const url = String(input.url ?? input);
    if (url.includes('proxy.busone.app')) {
      window.busoneCalls.push(url);
      window.busoneName = init?.headers?.['X-BusOne-Client'];
      if (busoneDown) return reply({}, 503);
      const answer = () => reply(url.includes('vehicle-positions') ? data.vehicles : data.updates);
      if (!slowFeed || window.feedReleased) return answer();
      // Held back until a test lets the live data arrive.
      return new Promise((resolve) => {
        const waiting = window.releaseFeed;
        window.releaseFeed = () => { window.feedReleased = true; waiting?.(); resolve(answer()); };
      });
    }
    // Down once only, so that "Try again" has something to succeed at.
    if (url.endsWith('data/snapshot.json') && timetableDown && !window.failedOnce) {
      window.failedOnce = true;
      return reply({}, 500);
    }
    if (url.endsWith('data/snapshot.json')) return reply(data.snapshot);
    if (url.endsWith('data/paths.json')) {
      window.pathsAsked = (window.pathsAsked ?? 0) + 1;
      return data.paths ? reply(data.paths) : reply({}, 404);
    }
    if (url.endsWith('data/config.json')) return reply({ live_overlay: !liveOff });
    if (url.startsWith('https://tiles.openfreemap.org/')) {
      const style = () => reply({ version: 8, sources: {}, layers: [] });
      // Held back until a test lets the map load.
      return slowMap ? new Promise((resolve) => { window.releaseMap = () => resolve(style()); }) : style();
    }
    return real(input, init);
  };
}

let server;
let browser;
let profile;
let socket;
let base;
let send;
let errors = [];
let trouble = []; // warnings and failed requests, to explain a timeout
const loading = new Map(); // requests not finished yet

before(async () => {
  server = createServer((request, response) => {
    let { pathname } = new URL(request.url, 'http://x');
    if (pathname.endsWith('/')) pathname += 'index.html';
    const path = normalize(pathname).replace(/^[\\/]+/, '');
    try {
      const body = readFileSync(join(SITE, path));
      response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/`;

  const binary = BROWSERS.find((path) => path && existsSync(path));
  assert.ok(binary, 'No Chrome or Edge found; set CHROME_BIN');
  profile = mkdtempSync(join(tmpdir(), 'e2e-'));
  browser = spawn(binary, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 300 && !target; i += 1) { // a busy CI runner can take a minute
    await sleep(200);
    try {
      const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf-8').split('\n')[0];
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch { /* not up yet */ }
  }
  assert.ok(target, 'The browser did not start');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  let next = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const { method, params } = message;
    if (message.id) waiting.get(message.id)(message);
    else if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
    else if (method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(params.type)) {
      trouble.push(params.args.map((arg) => arg.value ?? arg.description).join(' '));
    } else if (method === 'Network.requestWillBeSent') loading.set(params.requestId, params.request.url);
    else if (method === 'Network.responseReceived' && params.response.status >= 400) {
      trouble.push(`HTTP ${params.response.status}: ${params.response.url}`);
    } else if (method === 'Network.loadingFinished') loading.delete(params.requestId);
    else if (method === 'Network.loadingFailed' && loading.has(params.requestId)) {
      trouble.push(`failed (${params.errorText || params.blockedReason}): ${loading.get(params.requestId)}`);
      loading.delete(params.requestId);
    }
  };
  send = (method, params = {}) => new Promise((resolve, reject) => {
    next += 1;
    waiting.set(next, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    socket.send(JSON.stringify({ id: next, method, params }));
  });
  await send('Page.enable');
  await send('Page.bringToFront');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
});

after(async () => {
  socket?.close();
  browser?.kill();
  server?.close();
  await sleep(500); // the browser lets go of its files
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* left for the system to clean */ }
});

const js = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;

async function until(expression, what, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // A page that moves to another address while being asked cannot answer: ask again.
    const answer = await js(expression).catch((error) => {
      if (/navigated|context/i.test(error.message)) return false;
      throw error;
    });
    if (answer) return;
    await sleep(200);
  }
  const notes = [...errors, ...trouble, ...[...loading.values()].map((url) => `still loading: ${url}`)];
  assert.fail([`timed out waiting for ${what}`, ...notes].join('\n'));
}

let stubId;
async function open(query, options = {}, path = 'app/') {
  errors = [];
  const data = fixtures(options);
  if (stubId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: stubId });
  ({ identifier: stubId } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(${stubNetwork})(${JSON.stringify(data)}, ${JSON.stringify(options)});${options.before ?? ''}`,
  }));
  await send('Network.setBlockedURLs', { urls: options.blocked ?? [] });
  await send('Page.navigate', { url: 'about:blank' });
  trouble = []; // after leaving, so the last page's cancelled requests are not counted
  loading.clear();
  await send('Page.navigate', { url: base + path + query });
  await until(options.ready ?? `Boolean(document.getElementById('app') && !document.getElementById('app').hidden)`, 'the page');
  return data;
}

const rows = () => js(`[...document.querySelectorAll('#stop li')].map((row) => row.innerText.replace(/\\s+/g, ' '))`);
const status = () => js(`document.querySelector('.live-status')?.textContent`);
const statusIs = (text) => until(`document.querySelector('.live-status')?.textContent.startsWith(${JSON.stringify(text)})`, text);

describe('stop page', () => {
  it('still opens from the old address', async () => {
    await open('?stop=1', {}, '');
    assert.equal(await js('location.pathname + location.search'), '/app/?stop=1');
    assert.equal(await js(`document.querySelector('#stop h2').textContent`), 'Alpha Street');
    assert.deepEqual(errors, []);
  });

  it('shows live and scheduled times', async () => {
    await open('?stop=1');
    await statusIs('Live from BusOne');
    const [first, second] = await rows();
    assert.match(first, /^8 Port .*live · 3 min late$/);
    assert.match(second, /^8 Port .*scheduled$/);
    assert.deepEqual(errors, []);
  });

  it('draws the bus on its way', async () => {
    await open('?stop=1');
    await until(`document.querySelector('.bus') !== null`, 'a bus on the map', 40000);
    assert.match(await js(`document.querySelector('.bus').getAttribute('aria-label')`),
      /^Line 8 to Port · 1 stop before this one · seen \d+ s ago$/);
    assert.deepEqual(errors, []);
  });

  const fetched = (feed) => `window.busoneCalls.filter((url) => url.includes('${feed}')).length`;
  const openLines = 'window.sockets.filter((socket) => socket.open).length';
  const watching = async (options = {}) => {
    await open('?stop=1', options);
    await until('window.sockets.length === 1', 'the connection', 40000);
    await until(`${fetched('vehicle-positions')} === 1`, 'the first positions');
  };

  it('fetches bus positions as soon as BusOne says there are new ones', async () => {
    await watching();
    const { timestamp } = await js(`(() => ({ timestamp: Math.floor(Date.now() / 1000) }))()`);
    const say = (type, at) => `window.sockets[0].say({ type: '${type}', timestamp: ${at}, count: 1 })`;
    await sleep(6000); // past the shortest gap between two fetches
    await js(say('trip_updates', timestamp + 60));
    await js(say('vehicle_positions', timestamp - 600)); // nothing newer than what it has
    await sleep(500);
    assert.equal(await js(fetched('vehicle-positions')), 1);
    await js(say('vehicle_positions', timestamp + 60));
    // Well inside the 30 s of the regular check, so only the notice can have done this.
    await until(`${fetched('vehicle-positions')} === 2`, 'new positions', 5000);
    assert.equal(await js(fetched('trip-updates')), 1); // live times keep their own pace
    assert.deepEqual(await js('window.sent'), []);
    assert.deepEqual(errors, []);
  });

  it('fetches what a notice announced once the gap between fetches is over', async () => {
    await watching();
    // At once, so inside the 5 s gap, and said only once.
    await js(`window.sockets[0].say({ type: 'vehicle_positions', timestamp: Math.floor(Date.now() / 1000) + 60, count: 1 })`);
    await sleep(1000);
    assert.equal(await js(fetched('vehicle-positions')), 1);
    await until(`${fetched('vehicle-positions')} === 2`, 'the announced positions', 10000);
    assert.deepEqual(errors, []);
  });

  it('closes the connection while the map or the page is out of sight', async () => {
    await watching();
    await click('#map-toggle');
    await until(`${openLines} === 0`, 'the connection to close');
    await click('#show-map');
    await until(`${openLines} === 1`, 'it to open again');
    const hide = (hidden) => js(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${hidden} }); document.dispatchEvent(new Event('visibilitychange'))`);
    await hide(true);
    assert.equal(await js(openLines), 0);
    await hide(false);
    await until(`${openLines} === 1`, 'it to open again');
    assert.deepEqual(errors, []);
  });

  it('connects again after the line drops', async () => {
    await watching();
    await js(`window.sockets[0].open = false; window.sockets[0].onclose()`);
    await until(`window.sockets.length === 2 && ${openLines} === 1`, 'a new connection', 15000);
    assert.deepEqual(errors, []);
  });

  it('gives up on a line that says nothing, and opens another', async () => {
    // The minute of silence it allows, cut to half a second.
    await watching({ before: `const real = window.setTimeout; window.setTimeout = (run, ms, ...rest) => real(run, ms === 60000 ? 500 : ms, ...rest);` });
    await until(`window.sockets.length === 2`, 'a second connection', 15000);
    assert.equal(await js('window.sockets[0].open'), false);
    assert.deepEqual(errors, []);
  });

  it('keeps the timetable when BusOne is down', async () => {
    await open('?stop=1', { busoneDown: true });
    await statusIs('No live times');
    const shown = await rows();
    assert.equal(shown.length, 2);
    assert.ok(shown.every((row) => row.endsWith('scheduled')));
    assert.deepEqual(errors, []);
  });

  it('sends nothing to BusOne when live data is switched off', async () => {
    await open('?stop=1', { liveOff: true });
    await statusIs('Live times are switched off');
    await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
    await sleep(1000);
    assert.equal(await js('window.busoneCalls.length'), 0);
    assert.equal(await js('window.sockets.length'), 0);
  });

  it('works without the map library', async () => {
    await open('?stop=1', { blocked: ['*/assets/stopMap-*'] });
    await statusIs('Live from BusOne');
    await until(`document.getElementById('map-area').hidden`, 'the map area to go');
    assert.equal((await rows()).length, 2);
    assert.deepEqual(errors, []);
  });

  it('says the timetable ended, even with a later date added', async () => {
    const { snapshot } = await open('?stop=1', { ended: true });
    const yesterday = snapshot.calendar.daily[2]; // from the fixture, so midnight cannot split them
    const [warning, built] = await js(`[document.getElementById('warnings').textContent, document.getElementById('built').textContent]`);
    assert.equal(warning, `ATM's published timetable ended on ${yesterday}. Only trips added since then are shown.`);
    assert.ok(built.endsWith(`timetable valid until ${yesterday}.`), built);
    assert.deepEqual(errors, []);
  });

  it('shows the version from package.json', async () => {
    await open('');
    const footer = await js(`document.querySelector('footer').textContent`);
    assert.ok(footer.includes(`Version ${version}.`), footer);
  });

  for (const scheme of ['light', 'dark']) {
    it(`has no accessibility violations in ${scheme} colours`, async () => {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await open('?stop=1');
      await statusIs('Live from BusOne');
      await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
      await js(AXE);
      const { result } = await send('Runtime.evaluate', {
        expression: `axe.run().then(({ violations }) => violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ') + ' ' + n.any.map((a) => a.message).join(' ')).join(' | ')))`,
        awaitPromise: true,
        returnByValue: true,
      });
      assert.deepEqual(result.value, []);
      await send('Emulation.setEmulatedMedia', { features: [] });
    });
  }

  it('has no accessibility violations on the live feed test page', async () => {
    await open('', { ready: `document.getElementById('result')?.textContent.startsWith('PASS') === true` }, 'live-test.html');
    assert.equal(await js('document.querySelector("h1").textContent'), 'Live feed test');
    await js(AXE);
    const { result } = await send('Runtime.evaluate', {
      expression: `axe.run().then(({ violations }) => violations.map((v) => v.id))`,
      awaitPromise: true,
      returnByValue: true,
    });
    assert.deepEqual(result.value, []);
  });

  it('shows on the location test page what the browser reports, and sends nothing', async () => {
    // Two made-up positions: the first rough, the second a kilometre away and good.
    const stub = `
      const fix = (latitude, accuracy) => ({ coords: { latitude, longitude: 15.55, accuracy }, timestamp: Date.now() });
      navigator.geolocation.getCurrentPosition = (found) => found(fix(38.19, 2000));
      navigator.geolocation.watchPosition = (found) => { setTimeout(() => found(fix(38.199, 15)), 100); return 1; };
      const real = window.setTimeout; window.setTimeout = (run, ms, ...rest) => real(run, ms === 30000 ? 500 : ms, ...rest);`;
    await open('', { ready: `document.querySelector('#start[data-ready]') !== null`, before: stub }, 'location-test.html');
    const result = () => js(`document.getElementById('result').textContent`);
    await js(`document.getElementById('start').click()`);
    await until(`document.getElementById('result').textContent.includes('Done.')`, 'the results');
    assert.match(await result(), /accuracy 2000 m · 0 s old · 0 m from the first/);
    assert.match(await result(), /accuracy 15 m · 0 s old · 100\d m from the first/);
    assert.match(await result(), /Done\. 3 positions, best accuracy 15 m\./);
    assert.doesNotMatch(await result(), /38\.19/); // coordinates only when asked for
    await js(`document.getElementById('coords').click()`);
    assert.match(await result(), /38\.19900, 15\.55000/);
    assert.equal(await js('window.busoneCalls.length'), 0);
    await js(AXE);
    const audit = await send('Runtime.evaluate', {
      expression: `axe.run().then(({ violations }) => violations.map((v) => v.id))`, awaitPromise: true, returnByValue: true,
    });
    assert.deepEqual(audit.result.value, []);
    assert.deepEqual(errors, []);
  });

  it('stops the location test at once when location is refused, and can start again', async () => {
    const stub = `
      window.asked = 0;
      navigator.geolocation.getCurrentPosition = (found, refused) => { window.asked++; refused({ code: 1, PERMISSION_DENIED: 1, message: 'denied' }); };
      navigator.geolocation.watchPosition = () => { window.asked++; return 1; };`;
    await open('', { ready: `document.querySelector('#start[data-ready]') !== null`, before: stub }, 'location-test.html');
    for (const times of [1, 2]) {
      await js(`document.getElementById('start').click()`);
      await until(`document.getElementById('state').textContent === 'Done. No position at all.'`, 'the end', 5000);
      assert.equal(await js('window.asked'), times); // no rough request or watch after a refusal
    }
    assert.deepEqual(errors, []);
  });

  const text = (selector) => js(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim()`);
  const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const type = (value) => js(`(() => {
    const box = document.getElementById('search');
    box.value = ${JSON.stringify(value)};
    box.dispatchEvent(new Event('input'));
  })()`);
  const found = () => js(`[...document.querySelectorAll('#results button span:first-child')].map((name) => name.textContent)`);
  const enter = async () => {
    await js(`document.getElementById('search').focus()`);
    for (const event of [{ type: 'keyDown', text: '\r' }, { type: 'keyUp' }]) {
      await send('Input.dispatchKeyEvent', { ...event, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    }
  };

  // A position that arrives when the test says so.
  const LATE_LOCATION = `navigator.geolocation.watchPosition = (found) => {
    window.arrive = () => found({ coords: { latitude: 38.1901, longitude: 15.55, accuracy: 20 }, timestamp: Date.now() });
    return 1;
  }`;

  it('lists the stops near you', async () => {
    await open('', { location: { latitude: 38.1901, longitude: 15.55, accuracy: 20 } });
    await click('#nearby');
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.equal(await text('#choices h2'), 'Stops near you');
    assert.equal(await text('#choices button'), 'Alpha Street · about 10 m · Towards Port');
    await click('#choices button');
    await until(`location.search === '?stop=1'`, 'the stop to open');
    assert.equal(await text('#choices'), '');
    assert.deepEqual(errors, []);
  });

  // What a real phone did: a position hours old and 2 km wide first, then a fresh, close one.
  it('passes over an old position, and says how sure it is of the next', async () => {
    const stale = { latitude: 38.195, longitude: 15.554, accuracy: 2000, secondsOld: 31006 };
    await open('', { location: [stale, { latitude: 38.1901, longitude: 15.55, accuracy: 20 }] });
    await click('#nearby');
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.match(await text('#choices button'), /^Alpha Street · /); // not Beta Square, where the old one was
    assert.equal(await text('#location-note'), 'Found you, to within about 20 m.');
    assert.deepEqual(errors, []);
  });

  // The position arrives before the map does here, and the map must still show it: a circle 2 km
  // wide leaves the map zoomed too far out for stops.
  it('lists no stops as near you when it only knows roughly where you are', async () => {
    await open('', { location: { latitude: 38.1901, longitude: 15.55, accuracy: 2000 }, slowMap: true });
    await click('#nearby');
    // It waits for something better before settling for this.
    await until(`document.getElementById('location-note').textContent.startsWith('Your device')`, 'the answer', 30000);
    assert.match(await text('#location-note'), /^Your device only knows where you are to within about 2\.0 km, too roughly/);
    assert.equal(await text('#choices'), '');
    await until(`typeof window.releaseMap === 'function'`, 'the map to ask for its style', 40000);
    assert.ok((await text('#location-note')).endsWith('this site, or search for a stop.')); // no map yet
    await js('window.releaseMap()');
    await until(`document.getElementById('zoom-hint')?.hidden === false`, 'the map to show the circle', 40000);
    assert.ok((await text('#location-note')).endsWith('use “Set my position” on the map, or search for a stop.'));
    assert.deepEqual(errors, []);
  });

  it('takes the list away when a second try fails', async () => {
    await open('', { location: { latitude: 38.1901, longitude: 15.55, accuracy: 20 } });
    await click('#nearby');
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    await js(`navigator.geolocation.watchPosition = (found, failed) => {
      setTimeout(() => failed({ code: 1, PERMISSION_DENIED: 1 }), 0);
      return 2;
    }`);
    await click('#nearby');
    await until(`document.getElementById('location-note').textContent.startsWith('Location is not allowed')`, 'the refusal');
    assert.equal(await text('#choices'), '');
    assert.deepEqual(errors, []);
  });

  it('ignores a location that arrives after a stop was picked', async () => {
    await open('');
    await js(LATE_LOCATION);
    await click('#nearby');
    assert.equal(await text('#location-note'), 'Finding your location…');
    await type('alpha');
    await click('#results button');
    await until(`location.search === '?stop=1'`, 'the stop to open');
    await js('window.arrive()');
    await sleep(300);
    assert.equal(await text('#choices'), '');
    assert.equal(await text('#location-note'), '');
    assert.deepEqual(errors, []);
  });

  it('drops a location still on its way once something is typed', async () => {
    await open('');
    await js(LATE_LOCATION);
    await click('#nearby');
    await type('beta');
    await js('window.arrive()');
    await sleep(300);
    assert.equal(await text('#choices'), '');
    assert.equal(await text('#location-note'), '');
    assert.deepEqual(await found(), ['Beta Square']);
  });

  const tapMap = async () => {
    await sleep(1500); // the map has finished moving
    const { x, y } = await js(`(() => {
      const box = document.getElementById('map').getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    })()`);
    for (const event of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type: event, x, y, button: 'left', clickCount: 1 });
    }
  };
  const mapReady = () => until(`document.getElementById('set-position') !== null`, 'the map', 40000);

  // The device says Beta Square; the user, who is looking at Alpha Street, knows better.
  it('lets two taps put right a wrong location', async () => {
    await open('?stop=1', { location: { latitude: 38.195, longitude: 15.554, accuracy: 20 } });
    await mapReady();
    await click('#nearby');
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.match(await text('#choices button'), /^Beta Square · /);
    await click('#close-by button'); // back to a stop, which centres the map on it
    await until(`location.search === '?stop=2'`, 'the other stop');
    await click('#close-by button');
    await until(`location.search === '?stop=1'`, 'the first stop again');
    await click('#set-position');
    assert.equal(await text('#set-position'), 'Cancel');
    assert.equal(await text('#zoom-hint'), 'Tap the map where you are');
    await tapMap();
    await until(`document.querySelector('#choices h2')?.textContent === 'Stops near the spot you picked'`, 'the new list');
    assert.match(await text('#choices button'), /^Alpha Street · /); // nearest now; a bus may move the map a little
    assert.equal(await text('#set-position'), 'Set my position');
    assert.equal(await js(`document.getElementById('zoom-hint').hidden`), true);
    assert.equal(await text('#location-note'), '');
    assert.deepEqual(errors, []);
  });

  // A device that moves when the test says so.
  const MOVING = `window.watching = 0;
    navigator.geolocation.watchPosition = (found, failed) => {
      window.watching += 1;
      window.move = (latitude, longitude, accuracy = 10) => found({ coords: { latitude, longitude, accuracy }, timestamp: Date.now() });
      window.refuse = () => failed({ code: 1, PERMISSION_DENIED: 1 });
      return 1;
    };
    navigator.geolocation.clearWatch = () => { window.watching -= 1; };`;
  const ALPHA = 'window.move(38.19, 15.55)';
  const BETA = 'window.move(38.195, 15.554)';
  const first = () => text('#choices button');
  const label = () => js(`document.getElementById('live').getAttribute('aria-label')`);
  const switchOn = async (query = '', options = {}) => {
    await open(query, options);
    await mapReady();
    await js(MOVING);
    await click('#live');
  };
  /** The stop at the middle of the map, found by setting the position there. */
  const atTheMiddle = async () => {
    await click('#set-position');
    await tapMap();
    await until(`document.querySelector('#choices h2')?.textContent === 'Stops near the spot you picked'`, 'the list');
    return first();
  };

  it('lists the stops near you as you move, until you pick one', async () => {
    await switchOn();
    assert.equal(await text('#live-note'), 'Finding your position…');
    assert.equal(await js('window.watching'), 1);
    await js(ALPHA);
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.match(await first(), /^Alpha Street · about 10 m · /);
    assert.equal(await text('#live-note'), 'Showing your live position.');
    await js('window.move(38.1901, 15.55)'); // 10 m on: too little to list again
    assert.match(await first(), /^Alpha Street · about 10 m · /);
    await js(BETA);
    await until(`document.querySelector('#choices button').textContent.startsWith('Beta')`, 'the new list');
    await click('#choices button');
    await until(`location.search === '?stop=2'`, 'the stop');
    await js(ALPHA);
    await sleep(300);
    assert.equal(await text('#choices'), ''); // the board is not pushed away by a list
    assert.equal(await label(), 'Centre the map on me'); // and the map stays on the stop
    await click('#live');
    assert.equal(await label(), 'Stop following my position');
    await click('#live');
    assert.equal(await label(), 'Follow my position');
    assert.equal(await js('window.watching'), 0);
    assert.equal(await text('#live-note'), '');
    assert.deepEqual(errors, []);
  });

  it('keeps the list out of a search, and brings it back after', async () => {
    await switchOn();
    await type('beta');
    await js(ALPHA);
    await sleep(300);
    assert.equal(await text('#choices'), '');
    assert.deepEqual(await found(), ['Beta Square']);
    await type('');
    await js(ALPHA);
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.deepEqual(errors, []);
  });

  it('does not look switched on where the browser cannot say where it is', async () => {
    await open('', { before: `Object.defineProperty(navigator, 'geolocation', { value: undefined });` });
    await mapReady();
    await click('#live');
    assert.match(await text('#live-note'), /^This browser only shares your location with a secure/);
    assert.equal(await label(), 'Follow my position');
    assert.equal(await js(`document.getElementById('live').className`), '');
    assert.deepEqual(errors, []);
  });

  it('keeps the map on you, and lets go once you move it', async () => {
    await switchOn('?stop=1');
    await js(ALPHA);
    await sleep(800);
    await js(BETA);
    assert.match(await atTheMiddle(), /^Beta Square · /); // the map came along
    assert.equal(await js('window.watching'), 0); // a spot set by hand ends the following

    await switchOn('?stop=1');
    await js(BETA);
    await sleep(1000);
    const box = await js(`document.getElementById('map').getBoundingClientRect().toJSON()`);
    const drag = (type, y) => send('Input.dispatchMouseEvent', { type, x: box.left + box.width / 2, y, button: 'left', buttons: 1, clickCount: 1 });
    await drag('mousePressed', box.top + 80);
    for (const y of [120, 170, 220, 260]) await drag('mouseMoved', box.top + y);
    await drag('mouseReleased', box.top + 260);
    await until(`document.getElementById('live').getAttribute('aria-label') === 'Centre the map on me'`, 'the map to let go');
    await sleep(1000);
    await js('window.move(38.19501, 15.554)'); // a new position leaves the map where it was put
    assert.doesNotMatch(await atTheMiddle(), /^Beta Square · about 10 m · /);
    assert.deepEqual(errors, []);
  });

  it('pauses while the page is out of sight, and ends with a hidden map or a refusal', async () => {
    const hide = (hidden) => js(`Object.defineProperty(document, 'hidden', { value: ${hidden}, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'))`);
    await switchOn();
    await hide(true);
    assert.equal(await js('window.watching'), 0);
    await hide(false);
    assert.equal(await js('window.watching'), 1);
    await click('#map-toggle');
    assert.equal(await js('window.watching'), 0);
    await click('#show-map');
    await until(`document.getElementById('live') !== null`, 'the button again');
    await click('#live');
    await js('window.refuse()');
    await until(`document.getElementById('live-note').textContent.startsWith('Location is not allowed')`, 'the refusal');
    assert.equal(await label(), 'Follow my position');
    assert.equal(await js('window.watching'), 0);
    assert.deepEqual(errors, []);
  });

  it('says when no new position has come', async () => {
    // The half minute of silence is cut short.
    await switchOn('', { before: `const later = window.setTimeout;
      window.setTimeout = (run, ms, ...rest) => later(run, ms > 29000 && ms <= 30000 ? 500 : ms, ...rest);` });
    await until(`document.getElementById('live-note').textContent === 'Still waiting for your position.'`, 'the wait');
    await js(ALPHA);
    await until(`document.getElementById('live-note').textContent === 'No new position for 30 seconds.'`, 'the silence');
    await js(ALPHA);
    assert.equal(await text('#live-note'), 'Showing your live position.');
    assert.deepEqual(errors, []);
  });

  it('keeps the map on the spot picked when the next bus turns up late', async () => {
    await open('?stop=1', { slowFeed: true });
    await mapReady();
    const picked = async () => {
      await click('#set-position');
      await tapMap();
      await until(`document.querySelector('#choices button') !== null`, 'the list');
      return text('#choices button');
    };
    const before = await picked();
    await js('window.releaseFeed()');
    await until(`document.querySelector('.maplibregl-marker.bus') !== null`, 'the bus', 40000);
    assert.equal(await picked(), before); // the same middle of the map, so the map has not moved
    assert.deepEqual(errors, []);
  });

  it('comes closer before taking a spot tapped from far out', async () => {
    await open('?stop=1');
    await mapReady();
    for (let i = 0; i < 3; i += 1) {
      await click('.maplibregl-ctrl-zoom-out');
      await sleep(500);
    }
    await click('#set-position');
    await tapMap();
    await sleep(500);
    assert.equal(await text('#choices'), '');
    assert.equal(await text('#set-position'), 'Cancel');
    await tapMap();
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.deepEqual(errors, []);
  });

  it('gives up setting the position, or takes the middle of the map, from the keyboard', async () => {
    const press = async (key, code, windowsVirtualKeyCode, keyText) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text: keyText });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
    };
    await open('?stop=1');
    await mapReady();
    await click('#set-position');
    await press('Escape', 'Escape', 27);
    await until(`document.getElementById('set-position').textContent === 'Set my position'`, 'Escape to end it');
    await click('#set-position');
    await click('#set-position'); // "Cancel"
    assert.equal(await js(`document.getElementById('zoom-hint').hidden`), true);
    // By keyboard from the button: the map takes the focus, ready for Enter.
    await js(`document.getElementById('set-position').focus()`);
    await press('Enter', 'Enter', 13, '\r');
    await until(`document.activeElement.classList.contains('maplibregl-canvas')`, 'the map to take the focus');
    await sleep(1500);
    await press('Enter', 'Enter', 13, '\r');
    await until(`document.querySelector('#choices button') !== null`, 'the list');
    assert.match(await text('#choices button'), /^Alpha Street · /);
    assert.deepEqual(errors, []);
  });

  it('hides and shows the map, and counts the buses on the way', async () => {
    await open('?stop=1');
    await until(`document.querySelector('.buses') !== null`, 'the bus count', 40000);
    assert.equal(await text('.buses'), '1 bus on the way. Show on map');
    assert.equal(await js(`document.getElementById('map-toggle').closest('#map-area') !== null`), true);
    await click('#map-toggle');
    await until(`getComputedStyle(document.getElementById('map-area')).display === 'none'`, 'the map to hide');
    assert.equal(await text('#show-map'), 'Show map');
    assert.equal(await js('document.activeElement.id'), 'show-map'); // not lost with the button pressed
    assert.equal(await text('.buses'), undefined);
    await click('#show-map');
    await until(`getComputedStyle(document.getElementById('map-area')).display !== 'none'`, 'the map to return');
    assert.deepEqual(errors, []);
  });

  it('lets you try again when the timetable will not load', async () => {
    await open('?stop=1', { timetableDown: true, ready: `document.getElementById('retry') !== null` });
    assert.equal(await text('#status'), 'The timetable could not be loaded (HTTP 500).');
    await click('#retry');
    await until(`document.querySelector('#stop h2') !== null`, 'the stop');
    assert.equal(await text('#stop h2'), 'Alpha Street');
  });

  it('lists both sides of a road, four each until asked for more', async () => {
    await open('?stop=1001', { pair: true });
    await statusIs('Live from BusOne');
    const headings = await js(`[...document.querySelectorAll('#stop h2')].map((h) => h.textContent)`);
    assert.deepEqual(headings, ['Towards Station', 'Towards Port']);
    const count = () => js(`document.querySelectorAll('#stop section:first-of-type li').length`);
    assert.equal(await count(), 4);
    await click('#stop section button');
    await until(`document.querySelectorAll('#stop section:first-of-type li').length === 6`, 'all six');
    assert.equal(await js(`document.querySelectorAll('#stop section:nth-of-type(2) li').length`), 2);
    assert.deepEqual(errors, []);
  });

  it('switches between light and dark, and remembers', async () => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await open('?stop=1');
    const background = () => js('getComputedStyle(document.body).backgroundColor');
    const light = await background();
    await click('#theme-toggle');
    assert.notEqual(await background(), light);
    await until(`!document.getElementById('map-toggle').hidden`, 'the map again', 40000);
    await open('?stop=1');
    assert.equal(await js('document.documentElement.dataset.theme'), 'dark');
    assert.deepEqual(errors, []);
    await js('localStorage.clear()');
    await send('Emulation.setEmulatedMedia', { features: [] });
  });

  it('keeps the same map, and its stops, through a change of theme', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await open('?stop=1', { liveOff: true });
    await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
    await js(`window.firstCanvas = document.querySelector('#map canvas')`);
    await click('#theme-toggle');
    await sleep(1500);
    assert.equal(await js(`document.querySelector('#map canvas') === window.firstCanvas`), true);
    // Beta Square is this far from the chosen stop in the middle of the map, at street zoom.
    const { x, y } = await js(`(() => { const box = document.getElementById('map').getBoundingClientRect();
      return { x: box.x + box.width / 2 + 186, y: box.y + box.height / 2 - 296 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
    await until(`location.search === '?stop=2'`, 'the stop tapped on the map');
    assert.deepEqual(errors, []);
    await js('localStorage.clear()');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  });

  it('keeps a hidden map hidden while searching on a wide screen', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await open('?stop=1');
    await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
    await click('#map-toggle');
    await js(`document.body.classList.add('typing')`);
    assert.equal(await js(`getComputedStyle(document.getElementById('map-area')).display`), 'none');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  });

  it('follows the switch used in another tab', async () => {
    await open('?stop=1');
    for (const theme of ['dark', 'light']) {
      await js(`localStorage.setItem('theme', '${theme}'); dispatchEvent(new StorageEvent('storage', { key: 'theme' }))`);
      await until(`document.documentElement.dataset.theme === '${theme}'`, theme);
    }
    await js('localStorage.clear()');
  });

  it('lists the stops close to the chosen one', async () => {
    await open('?stop=1');
    assert.equal(await text('#close-by h2'), 'Stops close by');
    assert.match(await text('#close-by button'), /^Beta Square · about \d+ m · /);
    await click('#close-by button');
    await until(`location.search === '?stop=2'`, 'that stop to open');
    assert.deepEqual(errors, []);
  });

  for (const [width, height] of [[320, 640], [390, 844], [844, 390], [820, 1180], [1366, 768], [1920, 1080]]) {
    it(`fits a ${width}×${height} screen`, async () => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 900 });
      await open('?stop=1');
      await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
      const layout = await js(`(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const [map, panel] = [box('#map-area'), box('main')];
        return {
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          beside: map.left >= panel.right - 1,
          mapHeight: map.height,
          search: box('#search').width > 100,
          theme: box('#theme-toggle').right <= innerWidth,
        };
      })()`);
      const wide = width > 1000 || (width > 640 && width > height);
      assert.deepEqual({ ...layout, mapHeight: layout.mapHeight > 100 },
        { sideways: 0, beside: wide, mapHeight: true, search: true, theme: true });
      assert.deepEqual(errors, []);
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    });
  }

  const OTHER_PAGES = [['home', ''], ['contact', 'contact/'], ['privacy', 'privacy/']];
  const loaded = `document.querySelector('main h1') !== null`;

  for (const [name, path] of OTHER_PAGES) {
    it(`shows the ${name} page without accessibility violations`, async () => {
      for (const scheme of ['light', 'dark']) {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
        await open('', { ready: loaded }, path);
        await js(AXE);
        const { result } = await send('Runtime.evaluate', {
          expression: `axe.run().then(({ violations }) => violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(', ')))`,
          awaitPromise: true,
          returnByValue: true,
        });
        assert.deepEqual(result.value, [], scheme);
      }
      await send('Emulation.setEmulatedMedia', { features: [] });
      assert.equal(await text('nav a[aria-current="page"]'), name[0].toUpperCase() + name.slice(1));
      assert.deepEqual(errors, []);
    });

    it(`fits the ${name} page on every screen`, async () => {
      for (const [width, height] of [[320, 640], [390, 844], [844, 390], [820, 1180], [1366, 768], [1920, 1080]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 900 });
        await open('', { ready: loaded }, path);
        assert.equal(await js('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, `${width}×${height}`);
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    });
  }

  const PAGES = [...OTHER_PAGES, ['app', 'app/']];
  // The app's page has no heading of its own, so it is waited for by its default sign.
  const openPage = (name, path) => open('', name === 'app' ? {} : { ready: loaded }, path);
  const resize = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 900 });

  it('has the same header on every page: two rows on a phone, one from 600 px', async () => {
    for (const [name, path] of PAGES) {
      for (const [width, height, most] of [[320, 640, 90], [390, 844, 90], [820, 1180, 58], [1366, 768, 58]]) {
        await resize(width, height);
        await openPage(name, path);
        const header = await js(`(() => { const header = document.querySelector('header'); return {
          height: header.offsetHeight,
          home: header.querySelector('.brand a').getAttribute('href'),
          // Only those a user can see: drawn, not invisible, and within the screen.
          links: [...header.querySelectorAll('nav a')].filter((a) => {
            const box = a.getBoundingClientRect();
            return a.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box.width > 0 && box.left >= 0 && box.right <= innerWidth;
          }).map((a) => a.textContent),
          buttons: [...header.querySelectorAll('button')].map((b) => b.id),
          current: header.querySelector('[aria-current="page"]').textContent,
        }; })()`);
        const { height: tall, current, ...same } = header;
        assert.ok(tall <= most, `${name} at ${width}: ${tall} px`);
        assert.deepEqual(same, { home: '/', links: ['Home', 'Live map', 'Contact', 'Privacy'], buttons: ['theme-toggle'] });
        assert.equal(current.toLowerCase(), name === 'app' ? 'live map' : name);
      }
    }
    await resize(390, 844);
  });

  it('lines up the header, the words and the footer', async () => {
    for (const [width, height] of [[390, 844], [1366, 768], [1920, 1080]]) {
      await resize(width, height);
      for (const [name, path] of OTHER_PAGES) {
        await open('', { ready: loaded }, path);
        const [brand, words, footer] = await js(`['header .brand', 'main h1', 'footer p'].map((selector) => Math.round(document.querySelector(selector).getBoundingClientRect().left))`);
        assert.deepEqual([words, footer], [brand, brand], `${name} at ${width}`);
      }
    }
    await resize(390, 844);
  });

  it('keeps the credits on every page, and leaves the map ones to the map', async () => {
    for (const [name, path] of PAGES) {
      await openPage(name, path);
      const footer = await text('footer');
      // The words BusOne asks for.
      assert.ok(footer.includes('BusOne (https://busone.app) e fonte originale, Azienda Trasporti Messina S.p.A.'), footer);
      assert.ok(footer.includes('Not an official ATM app'), footer);
      assert.equal(footer.includes('OpenStreetMap'), name !== 'app', `${name}: ${footer}`);
    }
  });

  it('ships the licences of what it is built from', async () => {
    await open('');
    const link = await js(`[...document.querySelectorAll('footer a')].find((a) => a.textContent === 'Licences').href`);
    const licences = await (await fetch(link)).text();
    // Each in its own section, so that one library's notice cannot stand in for another's.
    const section = (name) => licences.split(/^## /m).find((part) => part.startsWith(name)) ?? '';
    for (const [name, notice] of [
      ['maplibre-gl', /Copyright[\s\S]*Redistributions in binary form/], ['three', /Copyright[\s\S]*Permission is hereby granted/],
      ['@vue/runtime-core', /Copyright[\s\S]*Permission is hereby granted/],
      ['@fontsource/fraunces', /Copyright[\s\S]*SIL OPEN FONT LICENSE/], ['@fontsource/jetbrains-mono', /Copyright[\s\S]*SIL OPEN FONT LICENSE/],
    ]) assert.match(section(name), notice, name);
  });

  it('explains ≈ only where a time has it', async () => {
    await open('?stop=1');
    await statusIs('Live from BusOne');
    assert.equal(await text('#estimates'), undefined);
    await open('?stop=1', { modelled: true });
    await until(`document.getElementById('estimates') !== null`, 'the explanation');
    assert.match((await rows()).join(), /≈/);
  });

  it('keeps the motion button on the screen on Home, above the footer', async () => {
    for (const [width, height] of [[390, 844], [1366, 768]]) {
      await resize(width, height);
      await open('', { ready: loaded }, '');
      await until(`document.getElementById('motion') !== null`, 'the button');
      const place = () => js(`(() => { const b = document.getElementById('motion').getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, right: b.right, footer: document.querySelector('footer').getBoundingClientRect().top }; })()`);
      for (const at of [0, 0.5, 1]) {
        await js(`scrollTo({ top: ${at} * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })`);
        await sleep(200);
        const { top, bottom, right, footer } = await place();
        assert.ok(top > 0 && bottom <= height && right <= width, `${width} at ${at}: ${top}-${bottom}`);
        assert.ok(bottom <= footer + 1, `${width} at ${at}: over the footer`);
      }
    }
    await resize(390, 844);
  });

  it('links Home to the stop by the university', async () => {
    await open('', { ready: loaded }, '');
    await js(`[...document.querySelectorAll('main a')].find((a) => a.textContent === 'Open this stop').click()`);
    await until(`location.pathname === '/app/' && location.search === '?stop=103'`, 'the app');
  });

  // Counts what WebGL is asked to do: draw calls, and whole pictures (each starts with a clear).
  const countDraws = `window.draws = 0; window.pictures = 0; for (const name of ['drawArrays', 'drawElements', 'clear']) {
    const real = WebGL2RenderingContext.prototype[name];
    const count = name === 'clear' ? 'pictures' : 'draws';
    WebGL2RenderingContext.prototype[name] = function (...args) { window[count]++; return real.apply(this, args); };
  }`;
  const screen = async () => (await send('Page.captureScreenshot', { format: 'png' })).data;
  const changesIn = async (ms) => {
    const before = await screen();
    await sleep(ms);
    return (await screen()) !== before;
  };
  const drawsIn = async (ms) => {
    const start = await js('window.draws');
    await sleep(ms);
    return (await js('window.draws')) - start;
  };
  const openHome = (options = {}) => open('', { ready: loaded, ...options }, '');

  it('draws the Strait on Home, and stops when asked or out of sight', async () => {
    await openHome({ before: countDraws });
    await until('window.draws > 0', 'the drawing', 40000);
    assert.equal(await changesIn(1000), true, 'moving');
    assert.equal(await text('#motion'), 'Pause motion');
    await click('#motion');
    await sleep(1500); // the camera settles
    assert.equal(await drawsIn(1000), 0, 'paused');
    assert.equal(await changesIn(1000), false, 'paused, on screen');
    assert.equal(await text('#motion'), 'Play motion');
    await click('#motion');
    assert.equal(await changesIn(1000), true, 'moving again');
    await js(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
    assert.equal(await drawsIn(1000), 0, 'hidden tab');
    assert.deepEqual(errors, []);
  });

  it('starts still when the device asks for less motion', async () => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await openHome({ before: countDraws });
    await until('window.draws > 0', 'the drawing', 40000);
    await sleep(1500);
    assert.equal(await text('#motion'), 'Play motion');
    // Counted from the start: a few pictures while it settles, never a run of them.
    assert.ok(await js('window.pictures') <= 6, `${await js('window.pictures')} pictures`);
    assert.equal(await drawsIn(1000), 0);
    await send('Emulation.setEmulatedMedia', { features: [] });
  });

  it('follows a change of the reduced motion setting', async () => {
    await openHome({ before: countDraws });
    await until('window.draws > 0', 'the drawing', 40000);
    assert.equal(await text('#motion'), 'Pause motion');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await until(`document.getElementById('motion').textContent.trim() === 'Play motion'`, 'motion to stop');
    await sleep(1500);
    assert.equal(await drawsIn(1000), 0);
    await send('Emulation.setEmulatedMedia', { features: [] });
    await until(`document.getElementById('motion').textContent.trim() === 'Pause motion'`, 'motion to return');
  });

  const wholeWithoutDrawing = async (headings) => {
    assert.equal(await js(`document.querySelectorAll('main h2, main dt').length`), headings);
    assert.equal(await js(`document.querySelector('canvas.scene, .art, #motion, .drawn')`), null);
    assert.deepEqual(errors, []);
  };
  // the path, the drawing's file, and how many cards and tiles the page's words have
  const DRAWN = [['', 'homeScene', 6], ['contact/', 'contactScene', 5], ['privacy/', 'privacyScene', 6]];

  for (const [path] of DRAWN.slice(1)) {
    it(`draws on the ${path.slice(0, -1)} page, in a box with a description`, async () => {
      await open('', { ready: loaded, before: countDraws }, path);
      await until('window.draws > 0', 'the drawing', 40000);
      assert.ok(await drawsIn(1000) > 0, 'moving');
      assert.match(await js(`document.querySelector('.art [role="img"]').getAttribute('aria-label')`), /^Drawing: /);
      await until(`document.querySelector('.scene-names span:not([hidden])') !== null`, 'a name on the drawing');
      await click('#motion');
      await sleep(500);
      assert.equal(await drawsIn(1000), 0, 'paused');
      assert.deepEqual(errors, []);
    });
  }

  it('stops drawing once the drawing is scrolled out of sight', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 600, deviceScaleFactor: 1, mobile: true });
    await open('', { ready: loaded, before: countDraws }, 'privacy/');
    await until('window.draws > 0', 'the drawing', 40000);
    await js(`scrollTo({ top: 100000, behavior: 'instant' })`);
    await sleep(500);
    assert.equal(await drawsIn(1000), 0, 'out of sight');
    await js(`scrollTo({ top: 0, behavior: 'instant' })`);
    await until(`document.querySelector('.art').getBoundingClientRect().top < innerHeight`, 'the drawing in sight');
    await sleep(500);
    assert.ok(await drawsIn(1000) > 0, 'back in sight');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  });

  it('goes on without a drawing that never arrives', async () => {
    await send('Fetch.enable', { patterns: [{ urlPattern: '*privacyScene-*' }] }); // held, and never let go
    await open('', { ready: loaded }, 'privacy/');
    await until(`document.querySelector('.art') === null`, 'the box to go', 30000);
    await send('Fetch.disable');
    assert.equal(await js(`document.querySelectorAll('main h2').length`), 6);
    assert.deepEqual(errors, []);
  });

  for (const [path, file, headings] of DRAWN) {
    const name = path.slice(0, -1) || 'home';
    it(`has a complete ${name} page where the browser cannot draw`, async () => {
      await open('', { ready: loaded, before: 'HTMLCanvasElement.prototype.getContext = () => null;' }, path);
      await wholeWithoutDrawing(headings);
    });

    it(`has a complete ${name} page when the drawing will not load`, async () => {
      await open('', { ready: loaded, blocked: [`*/assets/${file}-*`] }, path);
      await until(`document.querySelector('canvas.scene') === null`, 'the drawing to be left out');
      await wholeWithoutDrawing(headings);
    });
  }

  // What the Privacy page says, checked against the built site.
  it('asks nothing of other servers beyond BusOne and the map, and keeps no cookies', async () => {
    const asked = new Set();
    socket.addEventListener('message', ({ data }) => {
      const { method, params } = JSON.parse(data);
      if (method === 'Network.requestWillBeSent' && params.request.url.startsWith('http')) asked.add(new URL(params.request.url).host);
    });
    await open('?stop=1');
    await statusIs('Live from BusOne');
    await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
    assert.deepEqual([...asked], [new URL(base).host]); // BusOne and the map tiles are stubbed below
    // The whole city's two feeds, so no address can carry the stop, and the page is named without it.
    const feeds = ['https://proxy.busone.app/messina/trip-updates.json', 'https://proxy.busone.app/messina/vehicle-positions.json'];
    const called = await js('[...new Set(window.busoneCalls)]');
    assert.ok(called.length && called.every((url) => feeds.includes(url)), called.join(' '));
    assert.equal(await js('window.busoneName'), `messina-bus-arrivals (${base}app/)`);
    // The held connection too: BusOne's address alone, and nothing sent along it.
    await until('window.sockets.length === 1', 'the connection');
    assert.equal(await js('window.sockets[0].url'), 'wss://proxy.busone.app/messina/ws');
    assert.deepEqual(await js('window.sent'), []);
    assert.equal(await js('document.cookie'), '');
    assert.deepEqual(await js('Object.keys(localStorage)'), []);
  });

  it('offers a problem report by email', async () => {
    await open('');
    const link = await js(`[...document.querySelectorAll('footer a')].find((a) => a.textContent === 'Report a problem')?.href`);
    assert.equal(link, 'mailto:hello@hassanab.com?subject=Messina%20bus%20arrivals%3A%20problem');
  });

  it('lists the stops that match, and waits to be told which', async () => {
    await open('');
    assert.equal(await status(), undefined);
    await type('1');
    await sleep(200);
    assert.equal(await js('location.search'), ''); // a number can be typed in full
    assert.deepEqual(await found(), ['Alpha Street']);
    assert.equal(await text('#matches'), '1 stop');
    assert.equal(await text('#results button .details'), 'line 8 · Towards Port · stop 1');
    await type('square');
    assert.deepEqual(await found(), ['Beta Square']);
    await type('nowhere');
    assert.deepEqual(await found(), []);
    assert.match(await text('#matches'), /^No stop matches\./);
    await enter();
    assert.equal(await js('location.search'), '');
    await type('alpha');
    await enter();
    await until(`location.search === '?stop=1'`, 'the first stop found to open');
    assert.equal(await js(`document.querySelector('#stop h2').textContent`), 'Alpha Street');
    assert.deepEqual(await found(), []);
    assert.equal(await js(`document.getElementById('search').value`), '');
    assert.deepEqual(errors, []);
  });

  it('finds the stop where a line only ends, and says so', async () => {
    await open('', { terminus: true });
    await type('42');
    assert.deepEqual(await found(), ['Beta Square', 'Omega Depot']);
    assert.equal(await text('#results li:last-child .details'), 'last stop of line 42 · stop 3');
    assert.deepEqual(errors, []);
  });

  const directions = async (options = {}) => {
    await open('', options);
    await click('#mode-directions');
    await until(`document.getElementById('to-box') !== null`, 'the directions');
  };
  const fill = (box, value) => js(`(() => {
    const input = document.getElementById('${box}-box');
    input.focus();
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input'));
  })()`);
  const offered = () => js(`[...document.querySelectorAll('#suggestions button span:first-child')].map((name) => name.textContent)`);
  const choose = async (box, value, name) => {
    await fill(box, value);
    // Pick by number, so that no text is pasted into the page's code.
    let at = -1;
    for (const end = Date.now() + 20000; at < 0; at = (await offered()).indexOf(name)) {
      assert.ok(Date.now() < end, `${name} was not offered`);
      await sleep(50);
    }
    await js(`document.querySelectorAll('#suggestions button')[${Number(at)}].click()`);
  };
  const cards = () => js(`[...document.querySelectorAll('article.journey')].map((card) => card.innerText.replace(/\\s+/g, ' '))`);
  const note = () => text('#journey-note');
  const card = () => until(`document.querySelector('article.journey') !== null`, 'a journey');
  // At Alpha Street, a public place for a made-up timetable.
  const AT_ALPHA = { latitude: 38.1901, longitude: 15.55, accuracy: 20 };

  it('loads directions only when asked for', async () => {
    await open('');
    const loaded = `performance.getEntriesByType('resource').some((r) => r.name.includes('DirectionsPanel'))`;
    assert.equal(await js(loaded), false);
    await click('#mode-directions');
    await until(`document.getElementById('to-box') !== null`, 'the directions');
    assert.equal(await js(loaded), true);
    assert.equal(await note(), 'Choose where you are going.');
    assert.equal(await js(`document.getElementById('search').offsetParent`), null); // the stop search steps aside
    await click('#mode-departures');
    await until(`document.getElementById('search').offsetParent !== null`, 'the stop search back');
    assert.deepEqual(errors, []);
  });

  it('shows the way from where you are to a stop, with live times', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await choose('to', 'omega', 'Omega Depot');
    await card();
    await until(`document.querySelector('article.journey').textContent.includes('late')`, 'the live times');
    const [first] = await cards();
    assert.match(first, /1 change .*8 towards Port .*Alpha Street live · 3 min late .*Beta Square scheduled.*42 towards Depot .*Beta Square scheduled .*Omega Depot/);
    assert.equal(await js('location.search'), ''); // neither end goes into the address
    assert.equal(await js(`document.getElementById('to-box').value`), 'Omega Depot');
    assert.deepEqual(errors, []);
  });

  it('opens the departures of a stop named in a journey', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await choose('to', 'omega', 'Omega Depot');
    await card();
    await click('article.journey button.to-stop');
    await until(`location.search === '?stop=1'`, 'the stop to open'); // Alpha Street, where the bus is boarded
    assert.equal(await js(`document.getElementById('mode-departures').getAttribute('aria-pressed')`), 'true');
    assert.equal(await text('#stop h2'), 'Alpha Street');
    assert.deepEqual(errors, []);
  });

  const LINE_PIXELS = 700;
  const boards = () => js(`[...document.querySelectorAll('.board')].map((board) => board.textContent).join()`);

  /** How many pixels of the map have the colour the bus lines are drawn in. */
  async function linePixels() {
    const box = JSON.parse(await js(`JSON.stringify(document.querySelector('.maplibregl-canvas').getBoundingClientRect())`));
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 } });
    const { result } = await send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const image = new Image();
        image.src = 'data:image/png;base64,${data}';
        await image.decode();
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
        context.drawImage(image, 0, 0);
        const all = context.getImageData(0, 0, image.width, image.height).data;
        context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--warm-solid');
        context.fillRect(0, 0, 1, 1);
        const wanted = context.getImageData(0, 0, 1, 1).data;
        let count = 0;
        for (let i = 0; i < all.length; i += 4) {
          if ([0, 1, 2].every((c) => Math.abs(all[i + c] - wanted[c]) < 12)) count += 1;
        }
        return count;
      })()`,
    });
    return result.value;
  }

  // The rings at its stops and ends alone give about 440 here, and about 1000 with the line.
  async function lineDrawn() {
    let count = 0;
    for (let tries = 0; tries < 50 && count < LINE_PIXELS; tries += 1) {
      await sleep(200);
      count = await linePixels();
    }
    assert.ok(count >= LINE_PIXELS, `only ${count} pixels of line on the map`);
  }

  it('draws the way on the map, with each line where it is boarded', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await mapReady();
    assert.equal(await js('window.pathsAsked'), undefined); // not before there is a way to draw
    await choose('to', 'omega', 'Omega Depot');
    await until(`document.querySelectorAll('.board').length === 2`, 'the lines on the map');
    assert.equal(await boards(), '8,42');
    await lineDrawn();
    assert.equal(await js('window.pathsAsked'), 1);
    assert.equal(await js(`document.querySelector('.on-card-map')`), null); // one way: nothing to choose
    await click('#mode-departures');
    await until(`document.querySelector('.board') === null`, 'the way gone from the map');
    await click('#mode-directions');
    await until(`document.querySelectorAll('.board').length === 2`, 'the way back');
    assert.deepEqual(errors, []);
  });

  it('draws the way the user picks, showing the map if it was hidden', async () => {
    await directions({ journeys: true, choice: true, location: AT_ALPHA });
    await mapReady();
    await choose('to', 'omega', 'Omega Depot');
    await until(`document.querySelectorAll('.board').length === 2`, 'the soonest way');
    const pressed = () => js(`[...document.querySelectorAll('.on-card-map')].map((button) => button.getAttribute('aria-pressed')).join()`);
    assert.equal(await pressed(), 'true,false');
    await click('#map-toggle');
    await until(`document.getElementById('show-map') !== null`, 'the map to be hidden');
    await js(`const other = document.querySelectorAll('.on-card-map')[1]; other.focus(); other.click()`);
    await until(`document.getElementById('show-map') === null`, 'the map back');
    await until(`document.querySelectorAll('.board').length === 1`, 'the other way');
    assert.equal(await boards(), '3');
    assert.equal(await pressed(), 'false,true');
    await sleep(200);
    assert.equal(await js(`document.activeElement === document.querySelectorAll('.on-card-map')[1]`), true);
    assert.deepEqual(errors, []);
  });

  it('stops following you when a way is to be seen', async () => {
    await directions({ journeys: true, choice: true, location: AT_ALPHA });
    await mapReady();
    const following = () => js(`document.getElementById('live').classList.contains('following')`);
    await click('#live');
    assert.equal(await following(), true);
    await choose('to', 'omega', 'Omega Depot');
    await until(`document.querySelectorAll('.board').length === 2`, 'the soonest way');
    assert.equal(await following(), false);
    await click('#live'); // back to where I am
    assert.equal(await following(), true);
    await js(`document.querySelectorAll('.on-card-map')[1].click()`);
    await until(`document.querySelectorAll('.board').length === 1`, 'the other way');
    assert.equal(await following(), false);
    assert.deepEqual(errors, []);
  });

  it('takes the way off the map when its start is lost out of sight', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await mapReady();
    await choose('to', 'omega', 'Omega Depot');
    await until(`document.querySelectorAll('.board').length === 2`, 'the lines on the map');
    await click('#mode-departures');
    await js(`navigator.geolocation.watchPosition = () => 1`); // no new position arrives
    await click('#nearby');
    await sleep(500);
    await click('#mode-directions');
    await sleep(500);
    assert.equal(await boards(), '');
    // The built page only logs an error thrown while it redraws.
    assert.deepEqual([...errors, ...trouble.filter((line) => line.includes('TypeError'))], []);
  });

  it('keeps the ways when live position stops under them', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await mapReady();
    await click('#live');
    await until(`document.querySelector('.directions [role=status]').textContent === 'Showing your live position.'`, 'the position');
    await choose('to', 'omega', 'Omega Depot');
    await card();
    await click('#map-toggle'); // hiding the map switches live position off
    await until(`document.getElementById('show-map') !== null`, 'the map to be hidden');
    await sleep(200);
    assert.ok((await cards()).length);
    assert.deepEqual(errors, []);
  });

  it('keeps the ways when "Set my position" ends live position, and is then cancelled', async () => {
    await directions({ journeys: true, location: AT_ALPHA });
    await mapReady();
    await click('#live');
    await until(`document.querySelector('.directions [role=status]').textContent === 'Showing your live position.'`, 'the position');
    await choose('to', 'omega', 'Omega Depot');
    await card();
    await click('#set-position');
    await click('#set-position'); // Cancel
    await sleep(200);
    assert.ok((await cards()).length);
    assert.deepEqual(errors, []);
  });

  it('forgets the old position when "Near me" cannot find a new one', async () => {
    await directions({ location: AT_ALPHA });
    await choose('to', 'beta', 'Beta Square');
    await card();
    await js(`navigator.geolocation.watchPosition = (found, refused) => {
      setTimeout(() => refused({ code: 1, PERMISSION_DENIED: 1 }), 0);
      return 1;
    }`);
    await click('#mode-departures');
    await click('#nearby');
    await until(`document.body.textContent.includes('Location is not allowed')`, 'the refusal');
    await click('#mode-directions');
    await until(`document.getElementById('journey-note').textContent.startsWith('Your position is not known')`, 'the note');
    assert.equal((await cards()).length, 0);
    assert.deepEqual(errors, []);
  });

  it('goes on from where "Near me" last found you', async () => {
    await directions({ location: AT_ALPHA });
    await choose('to', 'beta', 'Beta Square');
    await card();
    assert.match(await text('#walk-all'), /about 1[12] min/);
    // Half way to Beta Square by now.
    await js(`navigator.geolocation.watchPosition = (found) => {
      setTimeout(() => found({ coords: { latitude: 38.1925, longitude: 15.552, accuracy: 20 }, timestamp: Date.now() }), 0);
      return 1;
    }`);
    await click('#mode-departures');
    await click('#nearby');
    await until(`document.querySelector('#choices button') !== null`, 'the stops near you');
    await click('#mode-directions');
    await until(`/about [567] min/.test(document.getElementById('walk-all')?.textContent)`, 'the shorter walk');
    assert.deepEqual(errors, []);
  });

  it('asks where you start when it cannot find you, and takes a stop instead', async () => {
    await directions({ journeys: true, before: `navigator.geolocation.watchPosition = (found, refused) => { setTimeout(() => refused({ code: 1, PERMISSION_DENIED: 1 }), 0); return 1; };` });
    await choose('to', 'beta', 'Beta Square');
    await until(`document.getElementById('journey-note').textContent.startsWith('Location is not allowed')`, 'the refusal');
    assert.equal(await note(), 'Location is not allowed. Choose where you start.');
    await choose('from', 'alpha', 'Alpha Street');
    await card();
    assert.match((await cards())[0], /no changes .*8 towards Port .*Alpha Street .*Beta Square/);
    assert.deepEqual(errors, []);
  });

  it('offers the walk too when it is short', async () => {
    await directions();
    await choose('from', 'alpha', 'Alpha Street');
    await choose('to', 'beta', 'Beta Square');
    await card();
    assert.match(await text('#walk-all'), /^Walk all the way: about 1[12] min\.$/);
    assert.deepEqual(errors, []);
  });

  it('offers well-known places, and finds them by other words', async () => {
    await directions();
    await fill('to', '');
    assert.equal((await offered())[0], 'Duomo (cathedral)');
    await fill('to', 'ospedale');
    assert.deepEqual((await offered()).sort(), ['Ospedale Papardo (hospital)', 'Ospedale Piemonte (hospital)', 'Policlinico (university hospital)']);
    await fill('to', 'qqq');
    assert.deepEqual(await offered(), []);
    assert.deepEqual(errors, []);
  });

  it('says there is no timetable rather than that there is no way', async () => {
    // No service on any day: the weekly timetable is over and nothing was added.
    await directions({ journeys: true, before: `const real = window.fetch; window.fetch = async (input, init) => {
      const response = await real(input, init);
      if (!String(input.url ?? input).endsWith('data/snapshot.json')) return response;
      const snapshot = await response.json();
      snapshot.calendar.daily = ['1111111', '2020-01-01', '2020-01-31'];
      return new Response(JSON.stringify(snapshot));
    };` });
    await choose('from', 'alpha', 'Alpha Street');
    await choose('to', 'beta', 'Beta Square');
    await until(`document.getElementById('journey-note').textContent.startsWith('There is no timetable')`, 'the answer');
    assert.equal(await note(), 'There is no timetable for today, so no journey can be worked out.');
    assert.match(await js(`document.querySelector('.directions .warning').textContent`), /timetable ended on 2020-01-31/);
    assert.deepEqual(errors, []);
  });

  it('says a bus is cancelled no longer by not offering it', async () => {
    await directions({ journeys: true, cancelled: 't1' });
    await choose('from', 'alpha', 'Alpha Street');
    await choose('to', 'beta', 'Beta Square');
    // The first bus, five minutes away, is cancelled: the next is the one fifteen minutes away.
    await until(`document.querySelector('article.journey')?.textContent.match(/Leave in 1[345] min/)`, 'the later bus');
    assert.equal((await cards()).length, 1);
    assert.deepEqual(errors, []);
  });

  for (const scheme of ['light', 'dark']) {
    it(`has no accessibility violations in directions, in ${scheme} colours`, async () => {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await directions({ journeys: true, location: AT_ALPHA });
      const audit = async () => {
        await js(AXE);
        const { result } = await send('Runtime.evaluate', {
          expression: `axe.run().then(({ violations }) => violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ') + ' ' + n.any.map((a) => a.message).join(' ')).join(' | ')))`,
          awaitPromise: true,
          returnByValue: true,
        });
        assert.deepEqual(result.value, []);
      };
      await fill('to', '');
      await audit();
      await mapReady();
      await choose('to', 'omega', 'Omega Depot');
      await card();
      await until(`document.querySelector('.board') !== null`, 'the way on the map');
      await audit();
      await send('Emulation.setEmulatedMedia', { features: [] });
    });
  }

  it('takes an end of the journey from a tap on the map, showing the map if it was hidden', async () => {
    await directions({ location: AT_ALPHA });
    await mapReady();
    // Two chosen ends frame the map, so its middle is half way between them.
    await choose('from', 'alpha', 'Alpha Street');
    await choose('to', 'beta', 'Beta Square');
    await card();
    await sleep(1500);
    await click('#map-toggle');
    await until(`document.getElementById('show-map') !== null`, 'the map to be hidden');
    await fill('to', '');
    await until(`document.getElementById('pick-map') !== null`, 'the shortcut');
    await click('#pick-map');
    await until(`document.getElementById('zoom-hint').textContent === 'Tap where you want to go'`, 'the hint');
    // The keyboard's way of tapping: Enter takes the middle of the map. From far out the first
    // Enter only comes closer, as a first tap does; the second takes the point.
    const enter = async () => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    };
    await enter();
    await sleep(1500);
    await enter();
    await until(`document.getElementById('to-box').value === 'Point on the map'`, 'the point');
    // Half way is nearer on foot than by bus, so only the walk is offered.
    await until(`/about [567] min/.test(document.getElementById('walk-all')?.textContent)`, 'the walk to half way');
    assert.deepEqual(errors, []);
  });

  it('shows eight stops at first, and more when asked', async () => {
    await open('', { many: true });
    await type('gamma');
    assert.equal(await text('#matches'), '11 stops');
    assert.equal((await found()).length, 8);
    await click('#more-stops');
    await until(`document.querySelectorAll('#results li').length === 11`, 'all eleven');
    assert.equal(await js(`document.getElementById('more-stops')`), null);
    assert.equal((await found()).at(-1), 'Gamma Road 11');
    await js(AXE);
    const { result } = await send('Runtime.evaluate', {
      expression: `axe.run().then(({ violations }) => violations.map((v) => v.id))`,
      awaitPromise: true,
      returnByValue: true,
    });
    assert.deepEqual(result.value, []);
  });

  // On a phone the map steps aside while typing. It must stay aside until a stop is chosen, or the
  // results move under the finger.
  it('opens the stop tapped on a phone, and brings the map back', async () => {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    try {
      await open('', { many: true, location: { latitude: 38.1901, longitude: 15.55, accuracy: 20 } });
      await until(`!document.getElementById('map-toggle').hidden`, 'the map', 40000);
      const tap = async (selector) => {
        const { x, y } = await js(`(() => {
          const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        })()`);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      await tap('#search');
      await until(`getComputedStyle(document.getElementById('map-area')).display === 'none'`, 'the map to step aside');
      await send('Input.insertText', { text: 'gamma' });
      await until(`document.querySelectorAll('#results li').length === 8`, 'the results');
      await tap('#more-stops');
      await until(`document.querySelectorAll('#results li').length === 11`, 'all eleven');
      assert.equal(await js('document.activeElement.id'), 'search'); // the keyboard stays
      assert.equal(await js(`getComputedStyle(document.getElementById('map-area')).display`), 'none');
      await tap('#results li:nth-child(2) button');
      await until(`location.search === '?stop=102'`, 'the tapped stop to open');
      await until(`getComputedStyle(document.getElementById('map-area')).display !== 'none'`, 'the map to return');
      // "Near me" from the box: the keyboard goes and the map comes back with the answer.
      await tap('#search');
      await until(`getComputedStyle(document.getElementById('map-area')).display === 'none'`, 'the map to step aside again');
      await tap('#nearby');
      await until(`document.querySelector('#choices button') !== null`, 'the stops near you');
      await until(`getComputedStyle(document.getElementById('map-area')).display !== 'none'`, 'the map to return again');
      // Going to the box ends the choosing of a position, whose Cancel button goes with the map.
      await tap('#set-position');
      await until(`document.getElementById('set-position').textContent === 'Cancel'`, 'choosing to start');
      await tap('#search');
      await until(`getComputedStyle(document.getElementById('map-area')).display === 'none'`, 'the map to step aside once more');
      assert.equal(await js(`document.getElementById('set-position').textContent`), 'Set my position');
      assert.deepEqual(errors, []);
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });
});
