<script setup>
// A page's three.js drawing. The page is complete without it, so it is fetched after the
// words are on screen, and any failure just leaves it out.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const DRAWINGS = {
  home: () => import('../scene/homeScene.js'),
  contact: () => import('../scene/contactScene.js'),
  privacy: () => import('../scene/privacyScene.js'),
};

const props = defineProps({
  view: { type: String, required: true },
  moving: { type: Boolean, required: true },
});
const emit = defineEmits(['failed']);

const canvas = ref(null);
const names = ref(null);
let drawing = null;
let gone = false;

onMounted(() => {
  const start = async () => {
    try {
      const { create } = await DRAWINGS[props.view]();
      if (gone) return;
      drawing = create(canvas.value, names.value, {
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
watch(() => props.moving, (value) => drawing?.setMoving(value));
onBeforeUnmount(() => {
  gone = true;
  drawing?.remove();
});
</script>

<template>
  <canvas class="scene" ref="canvas" aria-hidden="true"></canvas>
  <div class="scene-names" ref="names" aria-hidden="true"></div>
</template>
