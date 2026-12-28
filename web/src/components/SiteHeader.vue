<script setup>
// The name, the four pages and the light/dark switch: the same on every page.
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
  <header :class="{ full: current === 'app' }">
    <div class="bar">
      <!-- The app page has no other heading to be its title. -->
      <component :is="current === 'app' ? 'h1' : 'p'" class="brand"><a :href="base">Messina Bus</a></component>
      <nav aria-label="Pages">
        <a v-for="page in pages" :key="page.id" :href="base + page.path" :aria-current="page.id === current ? 'page' : null">{{ page.name }}</a>
      </nav>
      <button id="theme-toggle" type="button" :aria-label="dark ? 'Use light colours' : 'Use dark colours'" @click="toggle">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="dark">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
          </template>
          <path v-else d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
        </svg>
        {{ dark ? 'Light' : 'Dark' }}
      </button>
    </div>
  </header>
</template>
