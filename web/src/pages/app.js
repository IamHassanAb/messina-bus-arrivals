import { nextDepartures, romeNow, timetableEnd } from '../lib/engine.js';
import * as feed from '../lib/feed.js';
import { LOOK_BACK, overlay } from '../lib/live.js';
import { approaching, nextBus } from '../lib/vehicles.js';
import { describeStops, groupStops, nearestPlaces } from '../lib/places.js';

const byId = (id) => document.getElementById(id);
const SHOWN_PER_SIDE = 4; // when both sides of a road are listed
const SHOWN_ALONE = 8;

let snapshot;
let describe;
let places;
let placeOf;
let stopMap;
let stopId; // the stop asked for; its partner is shown with it
const expanded = new Set();
let framed = null; // stop whose next bus has been brought into view

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text; // data is always shown as text, never as HTML
  if (className) node.className = className;
  return node;
}

function button(text, onClick) {
  const node = element('button', text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

const nameOf = (id) => snapshot.stops[id][0];
const shortList = (items) => items.slice(0, 6).join(', ') + (items.length > 6 ? ` +${items.length - 6}` : '');
const label = (id) => `${nameOf(id)} (${id})`;

function towards(id) {
  const all = describe(id).towards;
  if (!all.length) return 'End of the line';
  const more = all.length > 2 ? ` +${all.length - 2} more` : '';
  return `Towards ${all.slice(0, 2).join(', ')}${more}`;
}

const clock = (secs) => {
  const inDay = ((secs % 86400) + 86400) % 86400;
  return [Math.floor(inDay / 3600), Math.floor(inDay / 60) % 60]
    .map((n) => String(n).padStart(2, '0')).join(':');
};

function departureRow(departure) {
  const row = document.createElement('li');
  const [, , background, colour] = snapshot.routes[departure.routeId];
  const badge = element('span', departure.route, 'route');
  badge.style.background = background;
  badge.style.color = colour;
  const day = departure.expected >= 86400 ? ' tomorrow' : '';
  // A wide uncertainty means a modelled time, so it is marked as approximate.
  const about = departure.live && departure.uncertainty > 60 ? '≈ ' : '';
  const time = element('span', `${about}${clock(departure.expected)}${day}`, 'time');
  time.append(element('small', departure.live ? `live · ${lateness(departure)}` : 'scheduled',
    departure.live ? 'live' : 'timetabled'));
  row.append(badge, element('span', departure.headsign, 'headsign'), time);
  return row;
}

function lateness({ expected, secs }) {
  const minutes = Math.round((expected - secs) / 60);
  if (!minutes) return 'on time';
  return `${Math.abs(minutes)} min ${minutes > 0 ? 'late' : 'early'}`;
}

/** Departures still to come, with live times when there are any. */
function arrivalsAt(id, now, epoch, { hours = 24, limit = SHOWN_ALONE } = {}) {
  // Start earlier than now so a bus running late is still found.
  const scheduled = nextDepartures(snapshot, id, { date: now.date, secs: now.secs - LOOK_BACK },
    { limit: Infinity, horizonHours: hours + LOOK_BACK / 3600 });
  return overlay(scheduled, feed.current(epoch).index, now, epoch, { limit });
}

function side(id, now, epoch, paired) {
  const section = document.createElement('section');
  const { lines, next } = describe(id);
  // The two sides of a pair are told apart by where they go; a single stop by its name.
  section.append(element('h2', paired ? towards(id) : nameOf(id)));
  const details = paired ? [nameOf(id), `stop ${id}`, `lines ${shortList(lines) || 'none'}`] : [`stop ${id}`];
  if (next) details.push(`next stop: ${nameOf(next)}`);
  section.append(element('p', details.join(' · '), 'details'));

  const all = arrivalsAt(id, now, epoch);
  const shown = paired && !expanded.has(id) ? all.slice(0, SHOWN_PER_SIDE) : all;
  const list = document.createElement('ol');
  list.append(...(shown.length ? shown.map(departureRow) : [element('li', 'No departures in the next 24 hours.')]));
  section.append(list);
  if (shown.length < all.length) {
    section.append(button('Show more', () => { expanded.add(id); render(); }));
  }
  return section;
}

function render() {
  if (!stopId) return;
  const instant = new Date();
  const now = romeNow(instant);
  const epoch = instant.getTime() / 1000;
  const { meta } = snapshot;

  const warnings = [];
  const ended = timetableEnd(snapshot);
  if (now.date > ended) {
    const added = now.date <= meta.valid_to ? ' Only trips added since then are shown.' : '';
    warnings.push(`ATM's published timetable ended on ${ended}.${added}`);
  }
  if (meta.provisional) warnings.push('This timetable is provisional: dates were added by BusOne, not published by ATM.');
  byId('warnings').replaceChildren(...warnings.map((text) => element('p', text, 'warning')));

  const { ids } = placeOf.get(stopId);
  const ordered = [stopId, ...ids.filter((id) => id !== stopId)];
  byId('stop').replaceChildren(liveStatus(epoch), ...busesLine(ids, now, epoch),
    ...ordered.map((id) => side(id, now, epoch, ids.length > 1)));
}

const mapVisible = () => Boolean(stopMap) && !document.body.classList.contains('map-collapsed');

/** Puts the buses heading here on the map and says how many there are. */
function busesLine(ids, now, epoch) {
  if (!stopMap) return [];
  const positions = feed.current(epoch).status === 'off' ? null : feed.vehicles();
  const buses = positions ? approaching(positions, snapshot, ids, epoch) : [];
  stopMap.showBuses(buses);
  if (!positions || !mapVisible()) return [];
  if (!buses.length) return [element('p', 'No bus positions for this stop right now.', 'buses')];
  // Buses are usually off the screen at street zoom, so show the next one, once per choice.
  // Wait for the predictions, or the bus picked might not be the first one due.
  if (framed !== stopId && feed.current(epoch).status !== 'loading') {
    framed = stopId;
    // A few hours only, so tomorrow's run of the same trip is not taken for this one.
    const soon = arrivalsAt(stopId, now, epoch, { hours: 3, limit: Infinity });
    stopMap.fit(placeOf.get(stopId), [nextBus(buses, stopId, soon)]);
  }
  const line = element('p', `${buses.length} ${buses.length > 1 ? 'buses' : 'bus'} on the way. `, 'buses');
  line.append(button('Show on map', () => stopMap.fit(placeOf.get(stopId), buses)));
  return [line];
}

function liveStatus(epoch) {
  const { index, status } = feed.current(epoch);
  const text = {
    loading: 'Checking for live times…',
    live: `Live from BusOne ${Math.max(0, Math.round(epoch - index?.timestamp))} s ago · not every bus`,
    unavailable: 'No live times. Timetable only.',
    off: 'Live times are switched off. Timetable only.',
  }[status];
  return element('p', text, 'live-status');
}

/** Fetches the feed while a stop is on screen. */
async function update() {
  if (document.hidden || !stopId) return;
  const requests = [feed.refresh()];
  if (mapVisible()) requests.push(feed.refreshVehicles());
  if ((await Promise.all(requests)).some(Boolean)) render();
}

function choose(id) {
  stopId = id;
  expanded.clear();
  byId('choices').replaceChildren();
  history.replaceState(null, '', `?stop=${id}`);
  stopMap?.select(placeOf.get(id)); // first, so that showing the next bus wins
  framed = null;
  render();
  update();
  document.querySelector('main').scrollTop = 0; // arrivals sit just under the search row
}

/** A list of places to pick from, with their distance if known. */
function offer(title, entries) {
  const list = document.createElement('ul');
  list.append(...entries.map(({ place, distance }) => {
    const [first] = place.ids;
    const text = [nameOf(first), ...place.ids.map(towards)];
    if (distance !== undefined) text.splice(1, 0, rounded(distance));
    const item = document.createElement('li');
    item.append(button(text.join(' · '), () => choose(first)));
    return item;
  }));
  byId('choices').replaceChildren(element('h2', title), list);
  byId('choices').scrollIntoView({ block: 'nearest' });
}

// Straight-line distances, rounded so they don't look more exact than they are.
function rounded(distance) {
  if (distance >= 1000) return `about ${(distance / 1000).toFixed(1)} km`;
  const step = distance < 100 ? 10 : 50;
  return `about ${Math.max(step, Math.round(distance / step) * step)} m`;
}

function locate() {
  const note = byId('location-note');
  if (!window.isSecureContext || !navigator.geolocation) {
    note.textContent = 'This browser only shares your location with a secure (https) page.';
    return;
  }
  note.textContent = 'Finding your location…';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    note.textContent = coords.accuracy > 100 ? 'Your location is only approximate.' : '';
    stopMap?.showUser(coords.latitude, coords.longitude);
    offer('Stops near you', nearestPlaces(places, coords.latitude, coords.longitude));
  }, (error) => {
    note.textContent = error.code === error.PERMISSION_DENIED
      ? 'Location is not allowed. Search for a stop instead.'
      : 'Your location could not be found. Search for a stop instead.';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}

async function showMap() {
  byId('map-area').hidden = false; // the map needs a size before it is created
  try {
    const { createStopMap } = await import('../map/stopMap.js');
    stopMap = await createStopMap(byId('map'), places, {
      start: stopId ? placeOf.get(stopId) : null,
      onTap(hits) {
        if (hits.length === 1) choose(hits[0].ids[0]);
        else offer('Which stop?', hits.map((place) => ({ place })));
      },
      onZoom(hidden) { byId('zoom-hint').hidden = !hidden; },
    });
    byId('map-toggle').hidden = false;
    if (stopId) {
      stopMap.select(placeOf.get(stopId)); // chosen while the map was loading
      render();
      update();
    }
  } catch (error) {
    console.warn('Map unavailable:', error);
    byId('map-area').hidden = true;
  }
}

function toggleMap() {
  const hidden = document.body.classList.toggle('map-collapsed');
  byId('map-toggle').textContent = hidden ? 'Show map' : 'Hide map';
  if (!hidden) stopMap?.resize();
  render();
  update();
}

function onSearch(event) {
  const value = event.target.value.trim();
  const id = Object.hasOwn(snapshot.stops, value) ? value : value.match(/\((\d+)\)$/)?.[1];
  if (id && Object.hasOwn(snapshot.stops, id)) {
    event.target.blur(); // closes the keyboard and brings the map back
    choose(id);
  }
}

async function load() {
  byId('retry').hidden = true;
  byId('status').textContent = 'Loading the timetable…';
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/snapshot.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    snapshot = await response.json();
    if (snapshot.format !== 1) throw new Error('unknown data format');
  } catch (error) {
    byId('status').textContent = `The timetable could not be loaded (${error.message}).`;
    byId('retry').hidden = false;
    return;
  }
  describe = describeStops(snapshot);
  ({ places, placeOf } = groupStops(snapshot.stops));

  byId('stops').replaceChildren(...Object.keys(snapshot.stops).map((id) => {
    const option = document.createElement('option');
    option.value = label(id);
    return option;
  }));
  byId('built').textContent = `Data built ${snapshot.meta.built_at.slice(0, 10)}, `
    + `timetable valid until ${timetableEnd(snapshot)}.`;
  byId('status').textContent = '';
  byId('app').hidden = false;

  const wanted = new URLSearchParams(location.search).get('stop');
  if (wanted && Object.hasOwn(snapshot.stops, wanted)) choose(wanted);
  showMap(); // after the arrivals, so a slow or broken map never delays them
}

const touch = matchMedia('(pointer: coarse)');
byId('search').addEventListener('input', onSearch);
byId('search').addEventListener('focus', () => { if (touch.matches) document.body.classList.add('typing'); });
byId('search').addEventListener('blur', () => {
  document.body.classList.remove('typing');
  stopMap?.resize();
});
byId('nearby').addEventListener('click', locate);
byId('map-toggle').addEventListener('click', toggleMap);
byId('retry').addEventListener('click', load);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !snapshot) return;
  render();
  update();
});
// Every 10 s: ages the live data and fetches a new copy when one is due.
setInterval(() => {
  if (document.hidden || !snapshot) return;
  render();
  update();
}, 10_000);
load();
