<script setup>
defineProps({ line: { type: String, required: true }, colour: { type: String, required: true }, textColour: { type: String, required: true } });
</script>

<template>
  <span class="route" :style="{ background: colour, color: textColour }">{{ line }}</span>
</template>
