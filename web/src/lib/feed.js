// Keeps recent copies of BusOne's live feeds. One request at a time per feed.
import { FEED_URL, indexFeed, isFresh } from './live.js';
import { VEHICLES_URL } from './vehicles.js';

export const POLL_SECONDS = 30;
export const NOTICES_URL = 'wss://proxy.busone.app/messina/ws';
const NOTICE_GAP = 5; // seconds; notices do not bring fetches any closer together than this
const RECONNECT_SECONDS = 5; // doubles after each failed connection, up to a minute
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

  /** Fetches unless the last request is within `gap` seconds. Resolves to true if anything was requested. */
  feed.refresh = (gap = POLL_SECONDS - 2) => {
    if (pending) return pending;
    if (Date.now() < waitUntil || Date.now() - requestedAt < gap * 1000) return Promise.resolve(false);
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
  let timer;
  let wait = RECONNECT_SECONDS;
  let stopped = false;

  async function connect() {
    enabled ??= liveEnabled();
    if (!await enabled || stopped) return;
    socket = new WebSocket(NOTICES_URL);
    socket.onmessage = async ({ data }) => {
      wait = RECONNECT_SECONDS;
      let notice;
      try { notice = JSON.parse(data); } catch { return; }
      // BusOne repeats itself, and speaks of the other feeds too.
      if (notice?.type !== 'vehicle_positions' || !(notice.timestamp > (positions.data?.header.timestamp ?? 0))) return;
      if (await positions.refresh(NOTICE_GAP) && !stopped) onNew();
    };
    socket.onclose = () => {
      if (stopped) return;
      timer = setTimeout(connect, wait * 1000);
      wait = Math.min(wait * 2, 60);
    };
  }

  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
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
