// Follows the device's position until told to stop.
import { USABLE_METRES } from './locate.js';

const OLD_MS = 30_000;

/**
 * `onFix(coords, usable)` gets each reading worth showing, `onStale` hears of 30 s without one,
 * and `onDenied` of a refusal, after which it has stopped. Returns a function that stops it.
 */
export function trackPosition(geolocation, { onFix, onStale, onDenied }) {
  let lastUsable = -Infinity;
  let quiet;
  let over = false;
  let watch;
  const listen = () => {
    clearTimeout(quiet);
    quiet = setTimeout(onStale, OLD_MS);
  };
  const stop = () => {
    if (over) return;
    over = true;
    clearTimeout(quiet);
    geolocation.clearWatch(watch);
  };

  listen();
  watch = geolocation.watchPosition(({ coords, timestamp }) => {
    const now = Date.now();
    if (over || now - timestamp > OLD_MS) return;
    const usable = coords.accuracy <= USABLE_METRES;
    if (!usable && now - lastUsable < OLD_MS) return; // a rough one would throw away a good one
    if (usable) lastUsable = now;
    listen();
    onFix(coords, usable);
  }, (error) => {
    if (over || error.code !== error.PERMISSION_DENIED) return; // anything else may pass
    stop();
    onDenied();
  }, { enableHighAccuracy: true, maximumAge: 0 });
  return stop;
}
