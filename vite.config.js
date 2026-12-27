import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const page = (file) => resolve(import.meta.dirname, 'web', file);

export default defineConfig({
  root: 'web',
  plugins: [vue()],
  define: { __APP_VERSION__: JSON.stringify(version), __VUE_OPTIONS_API__: false },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1100, // the map library, which loads after the arrivals
    rolldownOptions: { input: {
      home: page('index.html'), app: page('app/index.html'), contact: page('contact/index.html'),
      privacy: page('privacy/index.html'), liveTest: page('live-test.html'),
    } },
  },
});
