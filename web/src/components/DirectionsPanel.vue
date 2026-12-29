<script setup>
// Where to go from where, and the ways there. Loaded when first opened. The start and the
// destination stay in the browser: not in the address, not sent anywhere.
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import JourneyCard from './JourneyCard.vue';
import landmarks from '../data/landmarks.json';
import { warnings } from '../lib/board.js';
import { romeNow } from '../lib/engine.js';
import * as feed from '../lib/feed.js';
import { duration, rounded, stopDetails } from '../lib/format.js';
import { noJourney, withLive } from '../lib/journey.js';
import { drawnWay, journeyKey, journeyPath, pathsFor, wayKey } from '../lib/path.js';
import { cancelledTrips } from '../lib/live.js';
import { findPosition, USABLE_METRES } from '../lib/locate.js';
import { buildNetwork, planJourneys } from '../lib/router.js';
import { findStops, indexStops } from '../lib/search.js';

const SHOWN = 8;

const props = defineProps({
  snapshot: { type: Object, required: true },
  describe: { type: Function, required: true },
  now: { type: Date, required: true },
  known: { type: Object, default: null }, // {lat, lon}: a position better than asking again
  notice: { type: String, default: '' }, // what live position has to say
  canPlace: Boolean, // there is a map to pick on
  active: Boolean, // this view is the one on screen
});
const emit = defineEmits(['typing', 'pick', 'show', 'choose', 'asking', 'draw', 'map']);

const MINE = { mine: true, label: 'My position' };
const from = shallowRef(MINE);
const to = shallowRef(null);
const field = ref(null); // the box being filled in: 'from' or 'to'
const query = ref('');
const shown = ref(SHOWN);
const located = shallowRef(null); // where the device says we are
const said = ref(''); // what finding the position has to say
const answer = shallowRef(null);
const touch = matchMedia('(pointer: coarse)');
let giveUp = null; // ends the location request under way
let network = null;
let asked = 0; // the latest question: an older answer is dropped
let drawn = []; // the ends last answered
let drawnAt = ''; // and where they were

const places = Object.fromEntries(landmarks.map((place) => [place.id, place]));
// "place-" keeps their names apart from stop numbers.
const placeIndex = indexStops(
  Object.fromEntries(landmarks.map(({ id, name, also, lat, lon }) => [`place-${id}`, [`${name} ${also}`, lat, lon]])),
  () => ({ lines: [], towards: [] }),
);
const stopIndex = computed(() => indexStops(props.snapshot.stops, props.describe));

const asPlace = ({ name, lat, lon }) => ({ key: name, name, about: 'Place', end: { label: name, lat, lon } });
const stopEnd = (id) => {
  const [name, lat, lon] = props.snapshot.stops[id];
  return { label: name, lat, lon };
};
const suggestions = computed(() => {
  if (!query.value.trim()) return landmarks.map(asPlace);
  return [
    ...findStops(placeIndex, query.value).map(({ id }) => asPlace(places[id.slice('place-'.length)])),
    ...findStops(stopIndex.value, query.value).map((stop) => ({
      key: stop.id, name: stop.name, about: stopDetails(stop), end: stopEnd(stop.id),
    })),
  ];
});

function open(which) {
  field.value = which;
  query.value = '';
  shown.value = SHOWN;
  if (touch.matches) emit('typing', true);
}

function close() {
  field.value = null;
  query.value = '';
  document.activeElement?.blur();
  emit('typing', false);
}

/** Closes the suggestions once focus has left the boxes and what they offer. */
function onFocusOut(event) {
  if (event.currentTarget.contains(event.relatedTarget)) return;
  field.value = null;
  query.value = '';
  emit('typing', false);
}

function onInput(event) {
  query.value = event.target.value;
  shown.value = SHOWN;
}

function set(which, end) {
  (which === 'from' ? from : to).value = end;
  locate();
}

function take(end) {
  const which = field.value;
  close();
  set(which, end);
}

function onEnter() {
  if (query.value.trim() && suggestions.value.length) take(suggestions.value[0].end);
}

function pickOnMap() {
  const which = field.value;
  close();
  emit('pick', which);
}

function swap() {
  [from.value, to.value] = [to.value, from.value];
  locate();
}

/** Asks the device where it is, if the journey starts or ends there and nothing better is known. */
function locate() {
  giveUp?.();
  said.value = '';
  if (!to.value || !from.value || !(from.value.mine || to.value.mine) || props.known) return;
  located.value = null;
  if (!window.isSecureContext || !navigator.geolocation) {
    said.value = 'This browser only shares your location with a secure (https) page. Choose where you start.';
    return;
  }
  said.value = 'Finding your position…';
  giveUp = findPosition(navigator.geolocation, ({ coords, denied }) => {
    if (denied) {
      said.value = 'Location is not allowed. Choose where you start.';
    } else if (!coords) {
      said.value = 'Your location could not be found. Choose where you start.';
    } else if (coords.accuracy > USABLE_METRES) {
      said.value = `Your device only knows where you are to within ${rounded(coords.accuracy)}. Choose where you start.`;
    } else {
      said.value = '';
      located.value = { lat: coords.latitude, lon: coords.longitude };
    }
  });
}
onUnmounted(() => giveUp?.());

const point = (end) => (end?.mine ? props.known ?? located.value : end);
const ready = computed(() => Boolean(point(from.value) && point(to.value)));
// Where the two ends are, to about 100 m: live position moves them.
const spots = computed(() => [from.value, to.value].map((end) => {
  const at = point(end);
  return at ? `${at.lat.toFixed(3)},${at.lon.toFixed(3)}` : '';
}).join(' '));
const minute = computed(() => Math.floor(props.now.getTime() / 60000));
// Read again as time passes, so that a bus cancelled meanwhile is planned around.
const cancelled = computed(() => cancelledTrips(feed.current(props.now.getTime() / 1000).index).sort().join());

/** Works the journeys out again: for a new question, and each minute as buses leave. */
async function plan() {
  asked += 1;
  const mine = asked;
  if (!props.active) return;
  if (!ready.value) {
    answer.value = null;
    drawn = [];
    emit('asking', false);
    return;
  }
  const ends = [from.value, to.value];
  const changed = ends[0] !== drawn[0] || ends[1] !== drawn[1];
  if (changed) {
    answer.value = null; // the old cards answer another question
    picked.value = ''; // so the first way is drawn,
    fitNext = true; // and all of it brought into view
  }
  await new Promise((resolve) => { setTimeout(resolve, 30); }); // let the page say it is looking
  if (mine !== asked) return;
  network ??= buildNetwork(props.snapshot);
  const [a, b] = ends.map(point);
  const time = romeNow(props.now);
  const options = { cancelled: new Set(cancelled.value.split(',')) };
  answer.value = { ...planJourneys(network, [a.lat, a.lon], [b.lat, b.lon], time, options), date: time.date };
  // With no bus to draw, one that turns up later must not pull the map to itself.
  if (!answer.value.journeys.length) fitNext = false;
  emit('asking', true);
  // A new question fits the map to its ends; a move only redraws them.
  if (changed || spots.value !== drawnAt) emit('show', a, b, changed);
  drawn = ends;
  drawnAt = spots.value;
}
watch([from, to, ready, spots, minute, cancelled, () => props.active], plan);

const clockNow = computed(() => romeNow(props.now));
const journeys = computed(() => {
  if (!answer.value) return [];
  const epoch = props.now.getTime() / 1000;
  const { index } = feed.current(epoch);
  const now = { date: answer.value.date, secs: clockNow.value.secs };
  return answer.value.journeys.map((journey) => withLive(journey, index, now, epoch));
});
// The way drawn on the map: the one the user picked, for as long as it is offered, or the first.
const picked = ref('');
const onMap = computed(() => drawnWay(journeys.value, picked.value));
let pathsFile = null; // the lines' paths, asked for when there is first something to draw
let fitNext = false;
let drawing = 0; // the latest drawing: an older one still waiting for the paths is dropped

function loadPaths() {
  pathsFile ??= fetch(`${import.meta.env.BASE_URL}data/paths.json`, { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
    .then((file) => pathsFor(file, props.snapshot)) // better straight lines than wrong ones
    .catch(() => { pathsFile = null; return null; }); // straight lines now, another try next time
  return pathsFile;
}

async function draw() {
  drawing += 1;
  const mine = drawing;
  // An end can be lost while its cards are out of sight, and then there is nothing to draw.
  if (!onMap.value || !ready.value) return emit('draw', null);
  const paths = await loadPaths();
  if (mine !== drawing || !onMap.value || !ready.value) return;
  emit('draw', journeyPath(onMap.value, point(from.value), point(to.value), props.snapshot, paths), fitNext);
  fitNext = false;
}
// Drawn again only when the way or an end of it changes, not as its times do.
watch(() => (onMap.value ? `${journeyKey(onMap.value)}|${spots.value}` : ''), draw);

function showOnMap(journey) {
  const same = wayKey(journey) === wayKey(onMap.value);
  picked.value = wayKey(journey);
  fitNext = true;
  if (same) draw(); // nothing changes, but the map may have been moved
  emit('map');
}

const note = computed(() => {
  const lost = 'Your position is not known. Choose a place or a stop instead.';
  if (!to.value) return 'Choose where you are going.';
  if (!from.value) return 'Choose where you start.';
  if (answer.value) return noJourney(answer.value);
  return ready.value ? 'Looking for ways there…' : said.value || lost;
});

defineExpose({
  // The position to go on with until the next question, or null to forget the last one.
  at(position) { located.value = position; },
  setPoint(which, { lat, lon }) { set(which, { label: 'Point on the map', lat, lon }); },
  setStop(which, id) { set(which, stopEnd(id)); },
});
</script>

<template>
  <div class="directions">
    <div @focusout="onFocusOut">
      <form class="ends" role="search" @submit.prevent="onEnter">
        <label for="from-box">From</label>
        <input
          id="from-box" type="search" autocomplete="off" enterkeyhint="search" :value="field === 'from' ? query : from?.label ?? ''"
          :placeholder="from?.label ?? 'Start'" @focus="open('from')" @input="onInput" @keydown.esc="close"
        >
        <label for="to-box">To</label>
        <input
          id="to-box" type="search" autocomplete="off" enterkeyhint="search" :value="field === 'to' ? query : to?.label ?? ''"
          :placeholder="to?.label ?? 'A place or a stop'" @focus="open('to')" @input="onInput" @keydown.esc="close"
        >
        <button id="swap" type="button" aria-label="Swap start and destination" title="Swap start and destination" :disabled="!to" @click="swap">⇅</button>
      </form>
      <!-- As in the stop search: the box keeps the focus while these are tapped, so nothing moves. -->
      <div v-if="field" id="suggest" @mousedown.prevent>
        <div class="shortcuts">
          <button v-if="field === 'from' || !from?.mine" id="use-mine" type="button" @click="take(MINE)">My position</button>
          <button v-if="canPlace" id="pick-map" type="button" @click="pickOnMap">Pick on the map</button>
        </div>
        <p v-if="!suggestions.length" role="status" class="details">No place or stop matches.</p>
        <ul v-else id="suggestions">
          <li v-for="item in suggestions.slice(0, shown)" :key="item.key">
            <button type="button" @click="take(item.end)">
              <span>{{ item.name }}</span>
              <span class="details">{{ item.about }}</span>
            </button>
          </li>
        </ul>
        <button v-if="suggestions.length > shown" id="more-suggestions" type="button" @click="shown += SHOWN">Show more</button>
      </div>
    </div>

    <div v-show="!field">
      <p class="details" role="status">{{ notice }}</p>
      <p id="journey-note" role="status">{{ note }}</p>
      <template v-if="answer">
        <p v-for="warning in warnings(snapshot, answer.date)" :key="warning" class="warning">{{ warning }}</p>
        <JourneyCard
          v-for="(journey, i) in journeys" :key="i" :journey="journey" :stops="snapshot.stops" :routes="snapshot.routes"
          :now="clockNow.secs" :mappable="canPlace && journeys.length > 1" :shown="journey === onMap"
          @choose="emit('choose', $event)" @map="showOnMap(journey)"
        />
        <p v-if="answer.walk" id="walk-all" class="journey">Walk all the way: about {{ duration(answer.walk.secs) }}.</p>
        <p class="details">
          Walking is estimated in a straight line: hills and stairs are not counted. Places ©
          <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.
        </p>
      </template>
    </div>
  </div>
</template>

<style>
.ends { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .5rem; align-items: center; }
.ends label { font-size: 12px; color: var(--muted); }
.ends label[for='to-box'] { grid-column: 1; }
#swap { grid-column: 3; grid-row: 1 / span 2; min-width: 44px; align-self: stretch; font-size: 18px; }
#swap:disabled { opacity: .4; cursor: default; }
.shortcuts { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .6rem; }
#suggestions { margin: .25rem 0; }
#suggestions li { padding: 0; border: 0; }
#suggestions button { display: grid; width: 100%; padding: .6rem 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; text-align: left; font-weight: 400; }
#journey-note { font-size: 13px; }
#journey-note:empty { display: none; }
#walk-all { font-size: 13px; }
</style>
