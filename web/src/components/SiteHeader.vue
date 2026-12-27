<script setup>
defineProps({ toggle: Boolean, mapHidden: Boolean });
defineEmits(['toggle-map']);
</script>

<template>
  <header>
    <h1>Messina bus arrivals</h1>
    <button id="map-toggle" type="button" :hidden="!toggle" @click="$emit('toggle-map')">
      {{ mapHidden ? 'Show map' : 'Hide map' }}
    </button>
  </header>
</template>
