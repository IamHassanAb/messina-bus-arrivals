<script setup>
// The map. The library loads after the arrivals, and the page works if it never does.
import { onMounted, onUnmounted, ref, watch } from 'vue';

const props = defineProps({
  places: { type: Array, required: true },
  start: { type: Object, default: null }, // the place to open on
  dark: Boolean,
  placing: Boolean, // the next tap says where the user is
  hint: { type: String, default: 'Tap the map where you are' }, // what that tap is for
  journey: Boolean, // the map shows a journey, not stops to choose from
});
const emit = defineEmits(['tap', 'place', 'moved', 'ready', 'failed']);

const container = ref(null);
const zoomedOut = ref(false);
const failed = ref(false);
let map = null;
let gone = false;

onMounted(async () => {
  try {
    const { createStopMap } = await import('../map/stopMap.js');
    if (gone) return;
    const { dark } = props;
    map = await createStopMap(container.value, props.places, {
      start: props.start,
      dark,
      onTap: (hits) => emit('tap', hits),
      onPlace: (spot) => emit('place', spot),
      onMoved: () => emit('moved'),
      onZoom: (hidden) => { zoomedOut.value = hidden; },
    });
    if (gone) return map.remove(); // left while it was loading
    if (props.dark !== dark) map.setTheme(props.dark); // switched while it was loading
    emit('ready');
  } catch (error) {
    console.warn('Map unavailable:', error);
    failed.value = true;
  }
});

watch(() => props.dark, (value) => map?.setTheme(value));
watch(() => props.placing, (value) => map?.setPlacing(value));

onUnmounted(() => {
  gone = true;
  map?.remove();
});

defineExpose({
  select: (place) => map?.select(place),
  showUser: (...position) => map?.showUser(...position),
  showBuses: (list) => map?.showBuses(list),
  showEnds: (ends, fit) => map?.showEnds(ends, fit),
  showJourney: (journey, fit) => map?.showJourney(journey, fit),
  fit: (place, list) => map?.fit(place, list),
  resize: () => map?.resize(),
});
</script>

<template>
  <section id="map-area" aria-label="Map of stops" :hidden="failed">
    <div id="map" ref="container" />
    <p id="zoom-hint" role="status" :hidden="!placing && (journey || !zoomedOut)">{{ placing ? hint : 'Zoom in to see stops' }}</p>
    <slot />
  </section>
</template>
