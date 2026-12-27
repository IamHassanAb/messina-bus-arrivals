<script setup>
// Says how fresh the live data is and how many buses are on the way.
import { computed } from 'vue';

const props = defineProps({
  status: { type: String, required: true }, // loading | live | unavailable | off
  age: { type: Number, default: 0 },
  buses: { type: Number, default: null }, // null: no positions to speak of
});
defineEmits(['show-buses']);

const text = computed(() => ({
  loading: 'Checking for live times…',
  live: `Live from BusOne ${props.age} s ago · not every bus`,
  unavailable: 'No live times. Timetable only.',
  off: 'Live times are switched off. Timetable only.',
}[props.status]));
</script>

<template>
  <p class="live-status">{{ text }}</p>
  <p v-if="buses === 0" class="buses">No bus positions for this stop right now.</p>
  <p v-else-if="buses" class="buses">
    {{ buses }} {{ buses > 1 ? 'buses' : 'bus' }} on the way.
    <button type="button" @click="$emit('show-buses')">Show on map</button>
  </p>
</template>
