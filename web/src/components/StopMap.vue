<script setup>
// The map. The library loads after the arrivals, and the page works if it never does.
import { onMounted, ref } from 'vue';

const props = defineProps({
  places: { type: Array, required: true },
  start: { type: Object, default: null }, // the place to open on
});
const emit = defineEmits(['tap', 'ready', 'failed']);

const container = ref(null);
const zoomedOut = ref(false);
const failed = ref(false);
let map = null;

onMounted(async () => {
  try {
    const { createStopMap } = await import('../map/stopMap.js');
    map = await createStopMap(container.value, props.places, {
      start: props.start,
      onTap: (hits) => emit('tap', hits),
      onZoom: (hidden) => { zoomedOut.value = hidden; },
    });
    emit('ready');
  } catch (error) {
    console.warn('Map unavailable:', error);
    failed.value = true;
  }
});

defineExpose({
  select: (place) => map?.select(place),
  showUser: (lat, lon) => map?.showUser(lat, lon),
  showBuses: (list) => map?.showBuses(list),
  fit: (place, list) => map?.fit(place, list),
  resize: () => map?.resize(),
});
</script>

<template>
  <section id="map-area" aria-label="Map of stops" :hidden="failed">
    <div id="map" ref="container" />
    <p id="zoom-hint" :hidden="!zoomedOut">Zoom in to see stops</p>
  </section>
</template>
