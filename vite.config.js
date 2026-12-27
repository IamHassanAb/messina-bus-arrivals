import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const page = (file) => resolve(import.meta.dirname, 'web', file);

export default defineConfig({
  root: 'web',
  plugins: [{ name: 'app-version', transformIndexHtml: (html) => html.replaceAll('%APP_VERSION%', version) }],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1100, // the map library, which loads after the arrivals
    rolldownOptions: { input: { main: page('index.html'), liveTest: page('live-test.html') } },
  },
});
