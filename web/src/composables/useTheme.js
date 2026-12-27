// Light or dark: the device's choice, unless the switch was used. The switch is remembered on this device.
// One state for the whole page, so the header's switch and the map agree.
import { computed, ref, watchEffect } from 'vue';

const KEY = 'theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const systemDark = ref(system.matches);
system.addEventListener('change', (event) => { systemDark.value = event.matches; });
const chosen = ref(remembered());
// The switch used in another tab.
window.addEventListener('storage', (event) => { if (event.key === KEY) chosen.value = remembered(); });
const dark = computed(() => (chosen.value ? chosen.value === 'dark' : systemDark.value));
watchEffect(() => {
  if (chosen.value) document.documentElement.dataset.theme = chosen.value;
  else delete document.documentElement.dataset.theme;
});

function toggle() {
  chosen.value = dark.value ? 'light' : 'dark';
  try { localStorage.setItem(KEY, chosen.value); } catch { /* storage is blocked: it lasts until the page closes */ }
}

export const useTheme = () => ({ dark, toggle });

function remembered() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}
