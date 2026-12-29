<script setup>
// The bus app: connects the timetable, the live feed, the map and the parts of the page.
import { computed, defineAsyncComponent, h, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import DepartureList from '../components/DepartureList.vue';
import LiveStatus from '../components/LiveStatus.vue';
import NearbyStops from '../components/NearbyStops.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteHeader from '../components/SiteHeader.vue';
import StopMap from '../components/StopMap.vue';
import StopSearch from '../components/StopSearch.vue';
import { useClock } from '../composables/useClock.js';
import { useLivePosition } from '../composables/useLivePosition.js';
import { useTheme } from '../composables/useTheme.js';
import { useTimetable } from '../composables/useTimetable.js';
import { arrivalsAt, warnings } from '../lib/board.js';
import { romeNow, timetableEnd } from '../lib/engine.js';
import * as feed from '../lib/feed.js';
import { isEstimate, rounded, shortList, towards } from '../lib/format.js';
import { metres, nearestPlaces } from '../lib/places.js';
import { approaching, nextBus } from '../lib/vehicles.js';

const SHOWN_PER_SIDE = 4; // when both sides of a road are listed
const SHOWN_ALONE = 8;
const CLOSE_BY = 3;
const RELIST_METRES = 50; // how far the user moves before the stops near them are listed again

// The route finder and its screen load only when directions are first opened.
const DirectionsPanel = defineAsyncComponent({
  loader: () => import('../components/DirectionsPanel.vue'),
  errorComponent: () => h('p', { class: 'warning' }, 'Directions could not be loaded. Reload the page to try again.'),
});

const { timetable, problem, load } = useTimetable();
const { dark } = useTheme();
const { now, tick } = useClock(() => update());
const stopId = ref(null); // the stop asked for; its partner is shown with it
const expanded = reactive(new Set());
const choices = shallowRef(null);
const map = ref(null);
const search = ref(null);
const mapReady = ref(false);
const mapHidden = ref(false);
const typing = ref(false);
const placing = ref(false); // the next tap on the map says where the user is
const mode = ref('departures'); // or 'directions'
const opened = ref(false); // directions, at least once: kept after that
const directions = ref(null);
const picking = ref(null); // the end of a journey the next tap on the map gives: 'from' or 'to'
const known = shallowRef(null); // the user's own position, as followed or picked: {lat, lon}
let journeyAsked = false; // both ends are chosen, so live times are wanted
let journeyEnds = []; // kept for a map that loads later, or a return to directions
let journeyDrawn = null; // the same, for the way between them
let framed = null; // stop whose next bus has been brought into view
let position = null; // the last answer to "Near me", for a map that loads after it
const following = ref(false); // the map stays on the live position
const liveNote = ref('');
let fix = null; // the last live position
let listWanted = false; // until the user picks something else
let listedAt = null;

const mapVisible = () => mapReady.value && !mapHidden.value;
const built = computed(() => timetable.value && `Data built ${timetable.value.snapshot.meta.built_at.slice(0, 10)}, `
  + `timetable valid until ${timetableEnd(timetable.value.snapshot)}.`);
const placeOf = (id) => timetable.value.placeOf.get(id);

/** Everything on the chosen stop's board at this moment. */
const board = computed(() => {
  if (mode.value !== 'departures' || !timetable.value || !stopId.value) return null;
  const { snapshot, describe } = timetable.value;
  const time = romeNow(now.value);
  const epoch = now.value.getTime() / 1000;
  const { index, status } = feed.current(epoch);
  const { ids } = placeOf(stopId.value);
  const paired = ids.length > 1;
  const sides = [stopId.value, ...ids.filter((id) => id !== stopId.value)].map((id) => {
    const { lines, next, towards: ends } = describe(id);
    const name = snapshot.stops[id][0];
    // The two sides of a pair are told apart by where they go; a single stop by its name.
    const details = paired ? [name, `stop ${id}`, `lines ${shortList(lines) || 'none'}`] : [`stop ${id}`];
    if (next) details.push(`next stop: ${snapshot.stops[next][0]}`);
    const all = arrivalsAt(snapshot, index, id, time, epoch, { limit: SHOWN_ALONE });
    const departures = paired && !expanded.has(id) ? all.slice(0, SHOWN_PER_SIDE) : all;
    return {
      id, departures, heading: paired ? towards(ends) : name, details: details.join(' · '),
      more: departures.length < all.length,
    };
  });
  return {
    time, epoch, ids, sides, status,
    estimated: sides.some((side) => side.departures.some(isEstimate)),
    age: status === 'live' ? Math.max(0, Math.round(epoch - index.timestamp)) : 0,
    warnings: warnings(snapshot, time.date),
  };
});

/** The buses heading here, or null if their positions cannot be shown. */
const buses = computed(() => {
  if (!board.value || !mapReady.value || board.value.status === 'off') return null;
  const positions = feed.vehicles();
  return positions ? approaching(positions, timetable.value.snapshot, board.value.ids, board.value.epoch) : null;
});

watch(buses, (list) => {
  map.value?.showBuses(list ?? []);
  if (!list?.length || !mapVisible()) return;
  const { time, epoch, status } = board.value;
  // Buses are usually off the screen at street zoom, so show the next one, once per choice.
  // Wait for the predictions, or the bus picked might not be the first one due.
  if (following.value) framed = stopId.value; // the map is on the user
  if (framed === stopId.value || status === 'loading') return;
  framed = stopId.value;
  // A few hours only, so tomorrow's run of the same trip is not taken for this one.
  const soon = arrivalsAt(timetable.value.snapshot, feed.current(epoch).index, stopId.value, time, epoch,
    { hours: 3, limit: Infinity });
  map.value.fit(placeOf(stopId.value), [nextBus(list, stopId.value, soon)]);
});

let stopWatching = null;

/** Hears of new bus positions only while there is a stop and its map on a page in sight. */
function watchBuses() {
  const wanted = !document.hidden && mode.value === 'departures' && Boolean(stopId.value) && mapVisible();
  if (wanted === Boolean(stopWatching)) return;
  if (wanted) {
    stopWatching = feed.watchVehicles(tick);
  } else {
    stopWatching();
    stopWatching = null;
  }
}
onMounted(() => document.addEventListener('visibilitychange', watchBuses));
onUnmounted(() => {
  document.removeEventListener('visibilitychange', watchBuses);
  stopWatching?.();
});

/** Fetches the feed while a stop is on screen. */
async function update() {
  watchBuses();
  if (document.hidden) return;
  if (mode.value === 'directions') {
    if (journeyAsked && await feed.refresh()) tick();
    return;
  }
  if (!stopId.value) return;
  const requests = [feed.refresh()];
  if (mapVisible()) requests.push(feed.refreshVehicles());
  if ((await Promise.all(requests)).some(Boolean)) tick();
}

function choose(id) {
  search.value?.cancel();
  following.value = false; // the map goes to the stop
  listWanted = false;
  placing.value = false;
  stopId.value = id;
  expanded.clear();
  choices.value = null;
  history.replaceState(null, '', `?stop=${id}`);
  map.value?.select(placeOf(id)); // first, so that showing the next bus wins
  framed = null;
  tick();
  update();
  document.querySelector('main').scrollTop = 0; // arrivals sit just under the search row
}

/** A list of places to pick from, with their distance if known. */
async function offer(title, found) {
  choices.value = listOf(title, found);
  await nextTick();
  document.getElementById('choices').scrollIntoView({ block: 'nearest' });
}

function listOf(title, found) {
  const { snapshot, describe } = timetable.value;
  return {
    title,
    entries: found.map(({ place, distance }) => {
      const [first] = place.ids;
      const text = [snapshot.stops[first][0], ...place.ids.map((id) => towards(describe(id).towards))];
      if (distance !== undefined) text.splice(1, 0, rounded(distance));
      return { id: first, text: text.join(' · ') };
    }),
  };
}

/** The places nearest the chosen stop, itself left out. */
const closeBy = computed(() => {
  if (!timetable.value || !stopId.value) return null;
  const chosen = placeOf(stopId.value);
  const found = nearestPlaces(timetable.value.places, chosen.lat, chosen.lon, CLOSE_BY + 1)
    .filter(({ place }) => place !== chosen).slice(0, CLOSE_BY);
  return found.length ? listOf('Stops close by', found) : null;
});

function onLocating() {
  liveOff();
  placing.value = false;
  choices.value = null;
  position = null;
  known.value = null;
  directions.value?.at(null); // a new position is on its way
  map.value?.showUser();
}

function onLocated({ latitude, longitude, accuracy }, usable) {
  position = [latitude, longitude, accuracy, usable];
  framed = stopId.value; // the next bus must not pull the map away again
  map.value?.showUser(...position);
  if (!usable) return;
  directions.value?.at({ lat: latitude, lon: longitude });
  offer('Stops near you', nearestPlaces(timetable.value.places, latitude, longitude));
}

function togglePlacing() {
  placing.value = !placing.value;
  picking.value = null;
  if (!placing.value) return;
  search.value?.cancel(); // a location still on its way would take the spot back
  stopFollowing();
}

function showFix(view, stale = false) {
  if (!fix) return;
  const { latitude, longitude, accuracy } = fix.coords;
  map.value?.showUser(latitude, longitude, accuracy, fix.usable, { view, stale });
}

function onFix(coords, usable) {
  const better = !fix || (usable && !fix.usable); // worth fitting the view to
  fix = { coords, usable };
  liveNote.value = usable ? 'Showing your live position.' : 'Only a rough position so far.';
  showFix(!following.value ? 'none' : better ? 'fit' : 'keep');
  if (usable) known.value = { lat: coords.latitude, lon: coords.longitude };
  if (!usable || !listWanted || mode.value !== 'departures' || search.value?.searching()) return; // not into a search
  const { latitude, longitude } = coords;
  if (listedAt && metres(listedAt.latitude, listedAt.longitude, latitude, longitude) < RELIST_METRES) return;
  const found = nearestPlaces(timetable.value.places, latitude, longitude);
  if (listedAt) choices.value = listOf('Stops near you', found); // without scrolling the page
  else offer('Stops near you', found);
  listedAt = coords;
}

const live = useLivePosition({
  onFix,
  onStale() {
    liveNote.value = fix ? 'No new position for 30 seconds.' : 'Still waiting for your position.';
    showFix('none', true);
  },
  onDenied() {
    following.value = false;
    fix = null;
    known.value = null;
    directions.value?.at(null);
    map.value?.showUser();
    liveNote.value = 'Location is not allowed. You can set your position on the map, or search for a stop.';
  },
});
const liveLabel = computed(() => {
  if (!live.on.value) return 'Follow my position';
  return following.value ? 'Stop following my position' : 'Centre the map on me';
});

function liveOff() {
  if (!live.on.value) return;
  live.stop();
  following.value = false;
  fix = null;
  known.value = null;
  liveNote.value = '';
  map.value?.showUser();
}

/** The user's own switching off: directions go on from the last position. */
function stopFollowing() {
  if (known.value) directions.value?.at(known.value);
  liveOff();
}

/** Off, then following; after the user has moved the map, back to them; while following, off. */
function toggleLive() {
  if (live.on.value && following.value) return stopFollowing();
  if (!live.on.value && !(window.isSecureContext && navigator.geolocation)) {
    liveNote.value = 'This browser only shares your location with a secure (https) page.';
    return;
  }
  following.value = true;
  if (live.on.value) return showFix('fit');
  placing.value = false;
  search.value?.cancel();
  choices.value = null;
  position = null;
  fix = null;
  listedAt = null;
  listWanted = true;
  map.value.showUser();
  liveNote.value = 'Finding your position…';
  live.start();
}

function showBuses() {
  following.value = false;
  map.value.fit(placeOf(stopId.value), buses.value);
}

/** The user's own word for where they are beats the device's. */
function onPlace({ lat, lon }) {
  placing.value = false;
  if (mode.value === 'directions') {
    directions.value?.setPoint(picking.value ?? 'from', { lat, lon });
    picking.value = null;
    return;
  }
  known.value = { lat, lon };
  position = [lat, lon, undefined, true]; // a dot with no circle
  framed = stopId.value; // the next bus must not pull the map away from it
  map.value.showUser(...position);
  offer('Stops near the spot you picked', nearestPlaces(timetable.value.places, lat, lon));
}

// However placing ends (Cancel, Escape, a hidden map), no end of a journey is waiting for a tap.
watch(placing, (on) => { if (!on) picking.value = null; });
const stopPlacing = ({ key }) => { if (key === 'Escape') placing.value = false; };
const hint = computed(() => ({ from: 'Tap where you start', to: 'Tap where you want to go' }[picking.value] ?? 'Tap the map where you are'));
onMounted(() => document.addEventListener('keydown', stopPlacing));
onUnmounted(() => document.removeEventListener('keydown', stopPlacing));

function onTap(hits) {
  if (mode.value === 'directions') return directions.value?.setStop(picking.value ?? 'to', hits[0].ids[0]);
  if (hits.length === 1) return choose(hits[0].ids[0]);
  search.value?.cancel();
  listWanted = false;
  offer('Which stop?', hits.map((place) => ({ place })));
}

function onMapReady() {
  mapReady.value = true;
  if (position) map.value.showUser(...position); // before the stop, whose view wins
  if (mode.value === 'directions') {
    map.value.showEnds(journeyEnds);
    return map.value.showJourney(journeyDrawn, true);
  }
  if (!stopId.value) return;
  map.value.select(placeOf(stopId.value)); // chosen while the map was loading
  tick();
  update();
}

async function setMapHidden(hidden) {
  mapHidden.value = hidden;
  placing.value = false;
  stopFollowing(); // its button goes with the map
  await nextTick();
  if (!hidden) {
    map.value?.resize();
    // Framed again: while hidden the map had no size of its own to fit a journey into.
    if (mode.value === 'directions') map.value?.showJourney(journeyDrawn, true);
  }
  tick();
  update();
}

async function toggleMap() {
  await setMapHidden(!mapHidden.value);
  document.getElementById(mapHidden.value ? 'show-map' : 'map-toggle')?.focus(); // the button pressed has gone
}

/** Between a stop's departures and the ways from here to there. */
function show(next) {
  if (mode.value === next) return;
  mode.value = next;
  placing.value = false;
  picking.value = null;
  typing.value = false;
  if (next === 'directions') {
    opened.value = true;
    search.value?.cancel();
    map.value?.select(null);
    map.value?.showEnds(journeyEnds);
    map.value?.showJourney(journeyDrawn, true);
  } else {
    map.value?.showEnds([]);
    map.value?.showJourney(null);
    if (stopId.value) map.value?.select(placeOf(stopId.value));
  }
  document.querySelector('main').scrollTop = 0;
  tick();
  update();
}

/** A stop named in a journey opens its departures. */
function openStop(id) {
  show('departures');
  choose(id);
}

/** The user wants to give one end of the journey by tapping the map. */
async function onPick(which) {
  if (mapHidden.value) await toggleMap(); // first: it ends any placing
  picking.value = which;
  placing.value = true;
}

function onJourneyEnds(from, to, fit) {
  journeyEnds = [from, to];
  map.value?.showEnds(journeyEnds, fit);
}

function onDraw(journey, fit) {
  journeyDrawn = journey;
  if (mode.value !== 'directions') return;
  if (fit) following.value = false; // or the next position would take the map off the way
  map.value?.showJourney(journey, fit);
}

/** A way picked to be seen on a map that may be hidden. The focus stays on its button. */
function onShowOnMap() {
  following.value = false;
  if (mapHidden.value) setMapHidden(false);
}

function onAsking(asking) {
  journeyAsked = asking;
  if (asking) update();
}

async function onTyping(active) {
  typing.value = active;
  if (active) placing.value = false; // the map and its Cancel button may be out of sight
  await nextTick();
  if (!active) map.value?.resize();
}

watch(mapHidden, (hidden) => document.body.classList.toggle('map-collapsed', hidden));
watch(typing, (active) => document.body.classList.toggle('typing', active));

async function start() {
  await load();
  if (!timetable.value) return;
  const wanted = new URLSearchParams(location.search).get('stop');
  if (wanted && Object.hasOwn(timetable.value.snapshot.stops, wanted)) {
    await nextTick();
    choose(wanted);
  }
}
onMounted(start);
</script>

<template>
  <SiteHeader current="app" />

  <StopMap
    v-if="timetable" ref="map" :places="timetable.places" :start="stopId ? placeOf(stopId) : null" :dark="dark" :placing="placing" :hint="hint" :journey="mode === 'directions'"
    @tap="onTap" @place="onPlace" @moved="following = false" @ready="onMapReady"
  >
    <div v-if="mapReady && !mapHidden" class="on-map">
      <button id="map-toggle" type="button" @click="toggleMap">Hide map</button>
      <button id="set-position" type="button" @click="togglePlacing">{{ placing ? 'Cancel' : 'Set my position' }}</button>
    </div>
    <button
      v-if="mapReady && !mapHidden" id="live" type="button" :aria-label="liveLabel" :title="liveLabel"
      :class="{ on: live.on.value, following }" @click="toggleLive"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" class="centre" /><path d="M12 1.5V5M12 19v3.5M1.5 12H5M19 12h3.5" /></svg>
    </button>
  </StopMap>

  <main>
    <p id="status" role="status">{{ problem || (timetable ? '' : 'Loading the timetable…') }}</p>
    <button v-if="problem" id="retry" type="button" @click="start">Try again</button>

    <section id="app" :hidden="!timetable">
      <template v-if="timetable">
        <button v-if="mapReady && mapHidden" id="show-map" type="button" @click="toggleMap">Show map</button>
        <div class="modes" role="group" aria-label="What to show">
          <button id="mode-departures" type="button" :aria-pressed="mode === 'departures'" @click="show('departures')">Departures</button>
          <button id="mode-directions" type="button" :aria-pressed="mode === 'directions'" @click="show('directions')">Directions</button>
        </div>
        <DirectionsPanel
          v-if="opened" v-show="mode === 'directions'" ref="directions" :snapshot="timetable.snapshot" :describe="timetable.describe"
          :now="now" :known="known" :notice="liveNote" :can-place="mapReady" :active="mode === 'directions'"
          @typing="onTyping" @pick="onPick" @show="onJourneyEnds" @choose="openStop" @asking="onAsking"
          @draw="onDraw" @map="onShowOnMap"
        />
        <div v-show="mode === 'departures'">
          <StopSearch ref="search" :stops="timetable.snapshot.stops" :describe="timetable.describe" :can-place="mapReady" @choose="choose" @locating="onLocating" @located="onLocated" @typing="onTyping" />
          <p id="live-note" role="status">{{ liveNote }}</p>
          <NearbyStops id="choices" :choices="choices" @choose="choose" />
          <div id="warnings">
            <p v-for="warning in board?.warnings" :key="warning" class="warning">{{ warning }}</p>
          </div>
          <div id="stop">
            <template v-if="board">
              <LiveStatus
                :status="board.status" :age="board.age" :buses="buses && mapVisible() ? buses.length : null"
                @show-buses="showBuses"
              />
              <DepartureList
                v-for="side in board.sides" :key="side.id" v-bind="side" :routes="timetable.snapshot.routes"
                @more="expanded.add(side.id)"
              />
              <p v-if="board.estimated" id="estimates" class="details">≈ marks an estimated time.</p>
            </template>
          </div>
          <NearbyStops id="close-by" :choices="closeBy" @choose="choose" />
        </div>
        <p id="built">{{ built }}</p>
      </template>
    </section>

    <SiteFooter compact />
  </main>
</template>
