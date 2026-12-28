// Follows the device's position until told to stop.
import { USABLE_METRES } from './locate.js';

const OLD_MS = 30_000;

/**
 * `onFix(coords, usable)` gets each reading worth showing, `onStale` hears of 30 s without one,
 * and `onDenied` of a refusal, after which it has stopped. `pause` and `resume` keep what is known
 * about the last reading; `stop` is for good.
 */
export function trackPosition(geolocation, { onFix, onStale, onDenied }) {
  let heardAt = Date.now(); // the last reading passed on, or the start
  let lastUsable = -Infinity;
  let newest = -Infinity; // by the device's own clock
  let quiet;
  let watch;
  let listening = false;
  let over = false;

  const listen = () => {
    clearTimeout(quiet);
    quiet = setTimeout(onStale, Math.max(0, heardAt + OLD_MS - Date.now()));
  };
  const pause = () => {
    if (!listening) return;
    listening = false;
    clearTimeout(quiet);
    geolocation.clearWatch(watch);
  };
  const stop = () => {
    pause();
    over = true;
  };
  const found = ({ coords, timestamp }) => {
    const now = Date.now();
    // Not one remembered from before, nor one that arrives after a newer one.
    if (!listening || now - timestamp > OLD_MS || timestamp < newest) return;
    const usable = coords.accuracy <= USABLE_METRES;
    if (!usable && now - lastUsable < OLD_MS) return; // a rough one would throw away a good one
    if (usable) lastUsable = now;
    newest = timestamp;
    heardAt = now;
    listen();
    onFix(coords, usable);
  };
  const failed = (error) => {
    if (!listening || error.code !== error.PERMISSION_DENIED) return; // anything else may pass
    stop();
    onDenied();
  };
  const resume = () => {
    if (over || listening) return;
    listening = true;
    listen();
    watch = geolocation.watchPosition(found, failed, { enableHighAccuracy: true, maximumAge: 0 });
  };

  resume();
  return { pause, resume, stop };
}
