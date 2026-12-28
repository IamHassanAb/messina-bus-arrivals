// Asks the device where it is, and waits a few seconds for an answer worth using. A first answer
// can be hours old or hundreds of kilometres wide, so neither is taken at its word.

export const USABLE_METRES = 250; // a wider circle cannot say which stops are near
const GOOD_METRES = 30; // as good as a phone gets in a street
const OLD_MS = 30_000;
const SETTLE_MS = 3000; // after the first usable answer, in case a better one follows
const LIMIT_MS = 15_000; // after the first answer of any kind
const SILENCE_MS = 40_000; // for that first answer, which may wait on a permission question

/**
 * Calls `done` once: with `{ coords }` for the best recent position, `{ denied: true }`, or `{}`
 * if there was none. Returns a function that gives up, after which `done` is never called.
 */
export function findPosition(geolocation, done) {
  let best = null;
  let bestAt; // when the device took it
  let deadline;
  let settling;
  let answered = false;
  let over = false;
  let watch;

  const stop = () => {
    over = true;
    clearTimeout(deadline);
    clearTimeout(settling);
    geolocation.clearWatch(watch);
  };
  const finish = (result) => {
    stop();
    done(result);
  };
  const settle = () => finish(best ? { coords: best } : {});
  const heard = () => {
    if (answered) return;
    answered = true;
    clearTimeout(deadline);
    deadline = setTimeout(settle, LIMIT_MS);
  };

  deadline = setTimeout(settle, SILENCE_MS);
  watch = geolocation.watchPosition(({ coords, timestamp }) => {
    if (over) return;
    heard();
    const old = (at) => Date.now() - at > OLD_MS; // remembered from earlier: the user has moved on
    if (old(timestamp)) return;
    if (!best || coords.accuracy <= best.accuracy || old(bestAt)) [best, bestAt] = [coords, timestamp];
    if (best.accuracy <= GOOD_METRES) settle();
    else if (best.accuracy <= USABLE_METRES) settling ??= setTimeout(settle, SETTLE_MS);
  }, (error) => {
    if (over) return;
    if (error.code === error.PERMISSION_DENIED) finish({ denied: true });
    else heard(); // a passing failure: a position may still follow
  }, { enableHighAccuracy: true, maximumAge: 0 });
  return stop;
}
