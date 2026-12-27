<script setup>
// One side of a road: where it goes and its next buses.
import RouteBadge from './RouteBadge.vue';
import { clock, lateness } from '../lib/format.js';

defineProps({
  heading: { type: String, required: true },
  details: { type: String, required: true },
  departures: { type: Array, required: true },
  routes: { type: Object, required: true },
  more: Boolean,
});
defineEmits(['more']);

// A wide uncertainty means a modelled time, so it is marked as approximate.
const timeOf = (departure) => (departure.live && departure.uncertainty > 60 ? '≈ ' : '')
  + clock(departure.expected) + (departure.expected >= 86400 ? ' tomorrow' : '');
</script>

<template>
  <section>
    <h2>{{ heading }}</h2>
    <p class="details">{{ details }}</p>
    <ol>
      <li v-for="departure in departures" :key="`${departure.tripId} ${departure.serviceDate} ${departure.stopSequence}`">
        <RouteBadge :line="departure.route" :colour="routes[departure.routeId][2]" :text-colour="routes[departure.routeId][3]" />
        <span class="headsign">{{ departure.headsign }}</span>
        <span class="time">{{ timeOf(departure) }}<small :class="departure.live ? 'live' : 'timetabled'">{{
          departure.live ? `live · ${lateness(departure)}` : 'scheduled' }}</small></span>
      </li>
      <li v-if="!departures.length">No departures in the next 24 hours.</li>
    </ol>
    <button v-if="more" type="button" @click="$emit('more')">Show more</button>
  </section>
</template>
