<script setup>
// A page's three.js drawing. The page is complete without it, so it is fetched after the
// words are on screen, and any failure just leaves it out.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const DRAWINGS = {
  home: () => import('../scene/homeScene.js'),
  contact: () => import('../scene/contactScene.js'),
  privacy: () => import('../scene/privacyScene.js'),
};

const WAIT_MS = 15000; // then the page goes on without the drawing

const props = defineProps({
  view: { type: String, required: true },
  moving: { type: Boolean, required: true },
});
const emit = defineEmits(['failed']);

const canvas = ref(null);
const names = ref(null);
let drawing = null;
let gone = false;
let timer;

onMounted(() => {
  const start = async () => {
    try {
      const late = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('The drawing took too long to arrive.')), WAIT_MS);
      });
      const { create } = await Promise.race([DRAWINGS[props.view](), late]);
      clearTimeout(timer);
      if (gone) return;
      drawing = create(canvas.value, names.value, {
        sections: () => [...document.querySelectorAll('.stage')],
        covered: () => [...document.querySelectorAll('header, .stage > *, #motion, footer')],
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
  clearTimeout(timer);
  drawing?.remove();
});
</script>

<template>
  <canvas class="scene" ref="canvas" aria-hidden="true"></canvas>
  <div class="scene-names" ref="names" aria-hidden="true"></div>
</template>
