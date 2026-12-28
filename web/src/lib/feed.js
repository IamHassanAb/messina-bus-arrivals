// Keeps recent copies of BusOne's live feeds. One request at a time per feed.
import { FEED_URL, indexFeed, isFresh } from './live.js';
import { VEHICLES_URL } from './vehicles.js';

export const POLL_SECONDS = 30;
export const NOTICES_URL = 'wss://proxy.busone.app/messina/ws';
const NOTICE_GAP = 5; // seconds; notices do not bring fetches any closer together than this
const RECONNECT_SECONDS = 5; // doubles after each failed connection, up to a minute
const QUIET_SECONDS = 60; // notices come every few seconds, so silence this long means a dead line
const TIMEOUT_MS = 10000;

let waitUntil = 0; // set when BusOne asks us to slow down
let enabled = null;

/** `config.json` is the kill switch: {"live_overlay": false} stops all BusOne requests. */
async function liveEnabled() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/config.json`, { cache: 'no-store' });
    return response.ok ? (await response.json()).live_overlay !== false : true;
  } catch {
    return true;
  }
}

function poller(url, parse) {
  const feed = { data: null, state: 'loading' }; // loading | ok | failed | off
  let requestedAt = 0;
  let pending = null;

  async function request() {
    enabled ??= liveEnabled(); // shared by both feeds
    if (!await enabled) { feed.state = 'off'; return; }
    try {
      const response = await fetch(url, {
        // The project and the address this copy is served from, never a person.
        headers: { 'X-BusOne-Client': `messina-bus-arrivals (${new URL('.', location.href).href})`, 'X-BusOne-Use': 'personal' },
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 429) waitUntil = Date.now() + 1000 * (Number(response.headers.get('Retry-After')) || 60);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      feed.data = parse(await response.json());
      feed.state = 'ok';
    } catch (error) {
      console.warn('Live feed unavailable:', error);
      feed.state = 'failed';
    }
  }

  /** Milliseconds until a request at least `gap` seconds after the last one may be made. */
  feed.readyIn = (gap) => Math.max(0, requestedAt + gap * 1000 - Date.now(), waitUntil - Date.now());
  feed.busy = () => pending !== null;

  /** Fetches unless the last request is within `gap` seconds. Resolves to true if anything was requested. */
  feed.refresh = (gap = POLL_SECONDS - 2) => {
    if (pending) return pending;
    if (feed.readyIn(gap) > 0) return Promise.resolve(false);
    requestedAt = Date.now();
    pending = request().then(() => { pending = null; return true; });
    return pending;
  };
  return feed;
}

const updates = poller(FEED_URL, indexFeed);
const positions = poller(VEHICLES_URL, (feed) => feed);

export const refresh = () => updates.refresh();
export const refreshVehicles = () => positions.refresh();

/**
 * Stays connected to BusOne, which says when it has new bus positions, and fetches them then.
 * `onNew` runs after each such fetch. The regular checks go on, so nothing is lost without this.
 * Nothing is sent over the connection. Returns a function that closes it.
 */
export function watchVehicles(onNew) {
  let socket;
  let reconnect;
  let quiet; // runs out if the line says nothing
  let due = null; // a fetch that a notice has asked for
  let announced = 0; // the newest positions BusOne has spoken of
  let wait = RECONNECT_SECONDS;
  let stopped = false;

  const behind = () => announced > (positions.data?.header.timestamp ?? 0);

  /** Fetches what was announced, as soon as the gap between fetches allows. */
  function catchUp() {
    due ??= setTimeout(async () => {
      due = null;
      if (!behind()) return; // the regular check has brought it
      const underWay = positions.busy();
      if (await positions.refresh(NOTICE_GAP) && !stopped) onNew();
      if (underWay && !stopped && behind()) catchUp(); // that reply was asked for before the notice
    }, positions.readyIn(NOTICE_GAP) + 50); // a little over, as timers can be early
  }

  function hangUp() {
    clearTimeout(quiet);
    if (!socket) return;
    socket.onmessage = null;
    socket.onclose = null;
    socket.close();
  }

  /** The line closed or went silent: let go of it, and try again after a while. */
  function lost() {
    hangUp();
    reconnect = setTimeout(connect, wait * 1000);
    wait = Math.min(wait * 2, 60);
  }

  const expectWord = () => {
    clearTimeout(quiet);
    quiet = setTimeout(lost, QUIET_SECONDS * 1000);
  };

  async function connect() {
    enabled ??= liveEnabled();
    if (!await enabled || stopped) return;
    socket = new WebSocket(NOTICES_URL);
    socket.onmessage = ({ data }) => {
      wait = RECONNECT_SECONDS;
      expectWord();
      let notice;
      try { notice = JSON.parse(data); } catch { return; }
      // BusOne repeats itself, and speaks of the other feeds too.
      if (notice?.type !== 'vehicle_positions' || !(notice.timestamp > announced)) return;
      announced = notice.timestamp;
      if (behind()) catchUp();
    };
    socket.onclose = lost;
    expectWord(); // also gives up on a connection that never opens
  }

  connect();
  return () => {
    stopped = true;
    clearTimeout(reconnect);
    clearTimeout(due);
    hangUp();
  };
}

/** The predictions to show, and why there are none if there aren't. */
export function current(epoch) {
  if (updates.state === 'off') return { index: null, status: 'off' };
  if (isFresh(updates.data, epoch)) return { index: updates.data, status: 'live' };
  return { index: null, status: updates.state === 'loading' ? 'loading' : 'unavailable' };
}

/** The last vehicle positions, or null if the latest request did not work. */
export const vehicles = () => (positions.state === 'ok' ? positions.data : null);
