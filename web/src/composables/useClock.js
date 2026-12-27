// A "now" that moves every 10 s while the page is on screen, and whenever `tick` is called.
import { onMounted, onUnmounted, ref } from 'vue';

export function useClock(onTick) {
  const now = ref(new Date());
  const tick = () => { now.value = new Date(); };
  const whileVisible = () => {
    if (document.hidden) return;
    tick();
    onTick();
  };
  let timer;
  onMounted(() => {
    timer = setInterval(whileVisible, 10_000); // ages the live data; a new copy is fetched when one is due
    document.addEventListener('visibilitychange', whileVisible);
  });
  onUnmounted(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', whileVisible);
  });
  return { now, tick };
}
