import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const page = (file) => resolve(import.meta.dirname, 'web', file);

// The fonts come in as CSS, which Vite's list of licences does not cover.
const fontLicences = () => ({
  name: 'font-licences',
  generateBundle: {
    order: 'post',
    handler(options, bundle) {
      const fonts = ['fraunces', 'jetbrains-mono'].map((font) => {
        const text = readFileSync(new URL(`./node_modules/@fontsource/${font}/LICENSE`, import.meta.url), 'utf-8');
        return `\n## @fontsource/${font}\n\n${text.trim()}\n`;
      });
      bundle['third-party-licences.txt'].source += fonts.join('');
    },
  },
});

export default defineConfig({
  root: 'web',
  plugins: [vue(), fontLicences()],
  define: { __APP_VERSION__: JSON.stringify(version), __VUE_OPTIONS_API__: false },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    license: { fileName: 'third-party-licences.txt' }, // what the libraries' licences ask to have shipped
    chunkSizeWarningLimit: 1100, // the map library, which loads after the arrivals
    rolldownOptions: { input: {
      home: page('index.html'), app: page('app/index.html'), contact: page('contact/index.html'),
      privacy: page('privacy/index.html'), liveTest: page('live-test.html'),
      locationTest: page('location-test.html'),
    } },
  },
});
