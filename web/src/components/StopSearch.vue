<script setup>
// The search box, the stops it finds, and "Near me". What is typed and the location stay in the browser.
import { computed, onUnmounted, ref } from 'vue';
import { rounded, shortList, towards } from '../lib/format.js';
import { findPosition, USABLE_METRES } from '../lib/locate.js';
import { findStops, indexStops } from '../lib/search.js';

const SHOWN = 8;

const props = defineProps({
  stops: { type: Object, required: true },
  describe: { type: Function, required: true },
  canPlace: Boolean, // there is a map to set the position on
});
const emit = defineEmits(['choose', 'locating', 'located', 'typing']);

const index = computed(() => indexStops(props.stops, props.describe));
const query = ref('');
const shown = ref(SHOWN);
const matches = computed(() => findStops(index.value, query.value));
const count = computed(() => {
  if (!query.value.trim()) return '';
  const { length } = matches.value;
  if (!length) return 'No stop matches. Try a street name, a stop number or a line.';
  return length === 1 ? '1 stop' : `${length} stops`;
});
const said = ref(''); // what "Near me" has to say
// The map may turn up after the words were said, so the way to use it is filled in here.
const note = computed(() => said.value.replace('{otherwise}', props.canPlace
  ? 'use “Set my position” on the map, or search for a stop' : 'search for a stop'));
const touch = matchMedia('(pointer: coarse)');
let giveUp = null; // ends the location request under way

/** A location still on its way is no longer wanted: the user has picked something meanwhile. */
function cancel() {
  giveUp?.();
  said.value = '';
}
/** Whether the user is in the middle of looking for a stop. */
const searching = () => query.value.trim() !== '' || document.activeElement?.id === 'search';
defineExpose({ cancel, searching });
onUnmounted(() => giveUp?.());

// Not v-model, which waits for a phone keyboard to finish each word.
function onInput(event) {
  cancel(); // a location still on its way would list stops beside the results
  query.value = event.target.value;
  shown.value = SHOWN;
}

/** A stop is chosen only here: by a tap on it, or by Enter for the first one. Never while typing. */
function choose(id) {
  document.activeElement?.blur(); // closes the keyboard and brings the map back
  query.value = '';
  emit('choose', id);
}

function onEnter() {
  if (matches.value.length) choose(matches.value[0].id);
}

/** The map may come back once focus has left the box and the results. */
function onFocusOut(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) emit('typing', false);
}

const named = (lines) => (lines.length ? `${lines.length === 1 ? 'line' : 'lines'} ${shortList(lines)}` : '');

const details = ({ id, lines, ending, towards: ends }) => [
  named(lines),
  ending.length ? `last stop of ${named(ending)}` : '',
  lines.length || !ending.length ? towards(ends) : '', // "End of the line" would say it twice
  `stop ${id}`,
].filter(Boolean).join(' · ');

function locate() {
  if (!window.isSecureContext || !navigator.geolocation) {
    said.value = 'This browser only shares your location with a secure (https) page.';
    return;
  }
  giveUp?.();
  said.value = 'Finding your location…';
  query.value = '';
  document.activeElement?.blur(); // closes the keyboard, so the map returns with the answer
  emit('locating'); // what an earlier answer showed is no longer true
  giveUp = findPosition(navigator.geolocation, answered);
}

/** Says how sure the answer is, and offers no stops "near you" on a rough one. */
function answered({ coords, denied }) {
  if (denied) {
    said.value = 'Location is not allowed. You can {otherwise}.';
  } else if (!coords) {
    said.value = 'Your location could not be found. You can {otherwise}.';
  } else {
    const usable = coords.accuracy <= USABLE_METRES;
    said.value = usable
      ? `Found you, to within ${rounded(coords.accuracy)}.`
      : `Your device only knows where you are to within ${rounded(coords.accuracy)}, too roughly to list stops near you. `
        + 'Check that precise location is on for this browser and this site, or {otherwise}.';
    emit('located', coords, usable);
  }
}
</script>

<template>
  <div @focusout="onFocusOut">
    <form class="find" role="search" @submit.prevent="onEnter">
      <input
        id="search" type="search" :value="query" autocomplete="off" enterkeyhint="search"
        aria-label="Stop name, number or line" placeholder="Stop, number or line"
        @input="onInput" @focus="touch.matches && emit('typing', true)"
      >
      <button id="nearby" type="button" @mousedown.prevent @click="locate">Near me</button>
    </form>
    <!-- The box keeps the focus while the results are tapped, so the keyboard stays and the map does
         not return and move them first. Not every browser gives a tapped button the focus itself. -->
    <div @mousedown.prevent>
      <p id="matches" role="status" class="details">{{ count }}</p>
      <ul v-if="matches.length" id="results">
        <li v-for="stop in matches.slice(0, shown)" :key="stop.id">
          <button type="button" @click="choose(stop.id)">
            <span>{{ stop.name }}</span>
            <span class="details">{{ details(stop) }}</span>
          </button>
        </li>
      </ul>
      <button v-if="matches.length > shown" id="more-stops" type="button" @click="shown += SHOWN">Show more</button>
    </div>
  </div>
  <p id="location-note" role="status">{{ note }}</p>
</template>
