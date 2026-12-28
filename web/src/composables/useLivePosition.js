// Follows the user while they have asked for it, and only while the page is in sight.
import { onMounted, onUnmounted, ref } from 'vue';
import { trackPosition } from '../lib/track.js';

export function useLivePosition({ onFix, onStale, onDenied }) {
  const on = ref(false);
  let track = null;
  const stop = () => {
    on.value = false;
    track?.stop();
    track = null;
  };
  const sight = () => {
    if (document.hidden) track?.pause();
    else track?.resume();
  };
  const start = () => {
    on.value = true;
    track = trackPosition(navigator.geolocation, {
      onFix, onStale, onDenied: () => { stop(); onDenied(); },
    });
    sight();
  };
  onMounted(() => document.addEventListener('visibilitychange', sight));
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', sight);
    stop();
  });
  return { on, start, stop };
}
