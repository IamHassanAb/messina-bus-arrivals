<script setup>
// The search box and "Near me". The location stays in the browser.
import { computed, ref } from 'vue';

const props = defineProps({ stops: { type: Object, required: true } });
const emit = defineEmits(['choose', 'located', 'typing']);

const options = computed(() => Object.entries(props.stops).map(([id, [name]]) => `${name} (${id})`));
const note = ref('');
const touch = matchMedia('(pointer: coarse)');
let asked = 0; // which location request is still wanted

/** A location still on its way is no longer wanted: the user has picked something meanwhile. */
function cancel() {
  asked += 1;
  note.value = '';
}
defineExpose({ cancel });

function onInput(event) {
  const value = event.target.value.trim();
  const id = Object.hasOwn(props.stops, value) ? value : value.match(/\((\d+)\)$/)?.[1];
  if (id && Object.hasOwn(props.stops, id)) {
    event.target.blur(); // closes the keyboard and brings the map back
    emit('choose', id);
  }
}

function locate() {
  if (!window.isSecureContext || !navigator.geolocation) {
    note.value = 'This browser only shares your location with a secure (https) page.';
    return;
  }
  note.value = 'Finding your location…';
  asked += 1;
  const mine = asked;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (mine !== asked) return;
    note.value = coords.accuracy > 100 ? 'Your location is only approximate.' : '';
    emit('located', coords);
  }, (error) => {
    if (mine !== asked) return;
    note.value = error.code === error.PERMISSION_DENIED
      ? 'Location is not allowed. Search for a stop instead.'
      : 'Your location could not be found. Search for a stop instead.';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
</script>

<template>
  <div class="find">
    <input
      id="search" list="stops" autocomplete="off" aria-label="Stop name or number" placeholder="Stop name or number"
      @input="onInput" @focus="touch.matches && emit('typing', true)" @blur="emit('typing', false)"
    >
    <button id="nearby" type="button" @click="locate">Near me</button>
  </div>
  <datalist id="stops">
    <option v-for="option in options" :key="option" :value="option" />
  </datalist>
  <p id="location-note" role="status">{{ note }}</p>
</template>
