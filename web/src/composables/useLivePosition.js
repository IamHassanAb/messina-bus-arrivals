// Follows the user while they have asked for it, and only while the page is in sight.
import { onMounted, onUnmounted, ref } from 'vue';
import { trackPosition } from '../lib/track.js';

export function useLivePosition({ onFix, onStale, onDenied }) {
  const on = ref(false);
  let end = null;
  const pause = () => {
    end?.();
    end = null;
  };
  const stop = () => {
    on.value = false;
    pause();
  };
  const run = () => {
    end ??= trackPosition(navigator.geolocation, {
      onFix, onStale, onDenied: () => { stop(); onDenied(); },
    });
  };
  const start = () => {
    on.value = true;
    run();
  };
  const sight = () => {
    if (!on.value) return;
    if (document.hidden) pause();
    else run();
  };
  onMounted(() => document.addEventListener('visibilitychange', sight));
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', sight);
    pause();
  });
  return { on, start, stop };
}
