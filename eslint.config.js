import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'private/', 'reports/', 'research_notes/'] },
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  { files: ['web/**/*.{js,vue}'], languageOptions: { globals: { ...globals.browser, __APP_VERSION__: 'readonly' } } },
  // The browser tests send functions into the page, so they use both.
  { files: ['tests/**/*.mjs'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { files: ['scripts/**/*.mjs', '*.config.js'], languageOptions: { globals: globals.node } },
];
