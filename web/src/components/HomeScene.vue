<script setup>
// The drawing behind the Home page. The page is complete without it, so it is fetched
// after the words are on screen, and any failure just leaves it out.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({ moving: { type: Boolean, required: true } });
const emit = defineEmits(['failed']);

const canvas = ref(null);
const labels = ref(null);
let scene = null;
let gone = false;

onMounted(() => {
  const start = async () => {
    try {
      const { createHomeScene } = await import('../scene/homeScene.js');
      if (gone) return;
      scene = createHomeScene(canvas.value, labels.value, {
        sections: () => [...document.querySelectorAll('.stage')],
        covered: () => [...document.querySelectorAll('header, .stage > *, footer')],
        moving: props.moving,
      });
    } catch (error) {
      console.warn('The drawing could not be shown.', error);
      emit('failed');
    }
  };
  // Two frames: the first paints the page, then the work starts.
  requestAnimationFrame(() => requestAnimationFrame(start));
});
watch(() => props.moving, (value) => scene?.setMoving(value));
onBeforeUnmount(() => {
  gone = true;
  scene?.remove();
});
</script>

<template>
  <canvas id="scene" ref="canvas" aria-hidden="true"></canvas>
  <div id="scene-names" ref="labels" aria-hidden="true"></div>
</template>
