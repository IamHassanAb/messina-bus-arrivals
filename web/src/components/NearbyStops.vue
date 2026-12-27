<script setup>
// A short list of places to pick from: the nearest ones, or those under a finger on the map.
defineProps({ choices: { type: Object, default: null } }); // { title, entries: [{ id, text }] }
defineEmits(['choose']);
</script>

<template>
  <div id="choices">
    <template v-if="choices">
      <h2>{{ choices.title }}</h2>
      <ul>
        <li v-for="entry in choices.entries" :key="entry.id">
          <button type="button" @click="$emit('choose', entry.id)">{{ entry.text }}</button>
        </li>
      </ul>
    </template>
  </div>
</template>
