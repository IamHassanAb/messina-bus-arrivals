// Checks web/src/lib/track.js with a made-up device and clock.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { trackPosition } from '../web/src/lib/track.js';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000_000 });
const wait = (seconds) => mock.timers.tick(seconds * 1000);

function device() {
  const it = { heard: [], watching: false, cleared: 0, watches: 0 };
  const geolocation = {
    watchPosition(found, failed, options) {
      it.found = (accuracy, secondsOld = 0) => found({ coords: { accuracy }, timestamp: Date.now() - secondsOld * 1000 });
      it.fail = (code) => failed({ code, PERMISSION_DENIED: 1 });
      it.options = options;
      it.watching = true;
      it.watches += 1;
      return 7;
    },
    clearWatch(id) {
      assert.equal(id, 7);
      it.watching = false;
      it.cleared += 1;
    },
  };
  it.track = trackPosition(geolocation, {
    onFix: (coords, usable) => it.heard.push(`${coords.accuracy}${usable ? '' : ' rough'}`),
    onStale: () => it.heard.push('stale'),
    onDenied: () => it.heard.push('denied'),
  });
  return it;
}
const heard = (phone) => phone.heard.splice(0);

let phone = device();
assert.deepEqual(phone.options, { enableHighAccuracy: true, maximumAge: 0 });
phone.found(2000, 31006); // remembered from hours ago
phone.found(2000); // rough, but all there is
phone.found(20);
phone.found(900); // rough, and a good one is fresh
assert.deepEqual(heard(phone), ['2000 rough', '20']);
wait(29);
phone.found(30);
wait(29);
assert.deepEqual(heard(phone), ['30']);
wait(1);
assert.deepEqual(heard(phone), ['stale']);
phone.found(900); // the good one is old news now
assert.deepEqual(heard(phone), ['900 rough']);
phone.fail(2); // a passing failure
assert.equal(phone.watching, true);

// A reading that arrives after a newer one, however recent, is not a step back.
phone.found(10);
phone.found(12, 5);
assert.deepEqual(heard(phone), ['10']);

// Out of sight and back: a recent good reading still counts, and its age runs on.
phone.track.pause();
assert.equal(phone.watching, false);
phone.found(8); // on its way when the watch was cleared
phone.fail(1);
wait(20);
phone.track.resume();
phone.track.resume(); // once is enough
assert.equal(phone.watches, 2);
phone.found(900);
assert.deepEqual(heard(phone), []);
wait(10);
assert.deepEqual(heard(phone), ['stale']);
// Away for longer: stale at once on return.
phone.found(10);
phone.track.pause();
wait(300);
assert.deepEqual(heard(phone), ['10']);
phone.track.resume();
wait(0);
assert.deepEqual(heard(phone), ['stale']);

phone.track.stop();
assert.equal(phone.watching, false);
phone.track.resume(); // stopped is stopped
assert.equal(phone.watching, false);
phone.found(5);
phone.fail(1);
wait(60);
assert.deepEqual(heard(phone), []);

// Nothing at all for half a minute.
phone = device();
wait(30);
assert.deepEqual(heard(phone), ['stale']);
phone.track.stop();

phone = device();
phone.fail(1);
assert.equal(phone.watching, false);
wait(60);
assert.deepEqual(heard(phone), ['denied']);
phone.track.stop(); // stopping what has stopped does nothing
assert.equal(phone.cleared, 1);
