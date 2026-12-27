<script setup>
defineProps({ toggle: Boolean, mapHidden: Boolean, dark: Boolean });
defineEmits(['toggle-map', 'toggle-theme']);
</script>

<template>
  <header>
    <h1>Messina Bus</h1>
    <div class="tools">
      <button id="map-toggle" type="button" :hidden="!toggle" @click="$emit('toggle-map')">
        {{ mapHidden ? 'Show map' : 'Hide map' }}
      </button>
      <button id="theme-toggle" type="button" :aria-label="dark ? 'Use light colours' : 'Use dark colours'" @click="$emit('toggle-theme')">
        {{ dark ? 'Light' : 'Dark' }}
      </button>
    </div>
  </header>
</template>
