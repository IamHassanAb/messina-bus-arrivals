// Light or dark: the device's choice, unless the switch was used. The switch is remembered on this device.
import { computed, onMounted, onUnmounted, ref, watchEffect } from 'vue';

const KEY = 'theme';

export function useTheme() {
  const chosen = ref(remembered());
  const system = matchMedia('(prefers-color-scheme: dark)');
  const systemDark = ref(system.matches);
  const follow = (event) => { systemDark.value = event.matches; };
  // The switch used in another tab.
  const stored = (event) => { if (event.key === KEY) chosen.value = remembered(); };
  onMounted(() => {
    system.addEventListener('change', follow);
    window.addEventListener('storage', stored);
  });
  onUnmounted(() => {
    system.removeEventListener('change', follow);
    window.removeEventListener('storage', stored);
  });

  const dark = computed(() => (chosen.value ? chosen.value === 'dark' : systemDark.value));
  watchEffect(() => {
    if (chosen.value) document.documentElement.dataset.theme = chosen.value;
    else delete document.documentElement.dataset.theme;
  });

  function toggle() {
    chosen.value = dark.value ? 'light' : 'dark';
    try { localStorage.setItem(KEY, chosen.value); } catch { /* storage is blocked: it lasts until the page closes */ }
  }
  return { dark, toggle };
}

function remembered() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}
