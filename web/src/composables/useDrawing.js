// Whether this page shows its drawing, and whether the drawing moves.
import { onScopeDispose, ref } from 'vue';

export function useDrawing() {
  // Decided before the first paint, so the page doesn't move when the drawing arrives.
  const drawn = ref(Boolean(document.createElement('canvas').getContext('webgl2')));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const moving = ref(!calm.matches);
  const follow = (event) => { moving.value = !event.matches; };
  calm.addEventListener('change', follow);
  onScopeDispose(() => calm.removeEventListener('change', follow));
  return { drawn, moving };
}
