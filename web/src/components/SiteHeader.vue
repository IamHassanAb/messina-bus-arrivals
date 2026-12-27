<script setup>
// The name, the four pages and the light/dark switch. The app adds its map button.
import { useTheme } from '../composables/useTheme.js';

defineProps({ current: { type: String, required: true } });

const { dark, toggle } = useTheme();
const base = import.meta.env.BASE_URL;
const pages = [
  { id: 'home', name: 'Home', path: '' },
  { id: 'app', name: 'Live map', path: 'app/' },
  { id: 'contact', name: 'Contact', path: 'contact/' },
  { id: 'privacy', name: 'Privacy', path: 'privacy/' },
];
</script>

<template>
  <header>
    <!-- The app page has no other heading to be its title. -->
    <component :is="current === 'app' ? 'h1' : 'p'" class="brand">Messina Bus</component>
    <nav aria-label="Pages">
      <a v-for="page in pages" :key="page.id" :href="base + page.path" :aria-current="page.id === current ? 'page' : null">{{ page.name }}</a>
    </nav>
    <div class="tools">
      <slot />
      <button id="theme-toggle" type="button" :aria-label="dark ? 'Use light colours' : 'Use dark colours'" @click="toggle">
        {{ dark ? 'Light' : 'Dark' }}
      </button>
    </div>
  </header>
</template>
