<script setup>
const moving = defineModel({ type: Boolean, required: true });
</script>

<template>
  <button id="motion" type="button" @click="moving = !moving">{{ moving ? 'Pause motion' : 'Play motion' }}</button>
</template>
