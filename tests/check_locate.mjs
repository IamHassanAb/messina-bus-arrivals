// Checks web/src/lib/locate.js with a made-up device and clock.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { findPosition } from '../web/src/lib/locate.js';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000_000 });
const wait = (seconds) => mock.timers.tick(seconds * 1000);

function device() {
  const it = { results: [], watching: false };
  const geolocation = {
    watchPosition(found, failed, options) {
      it.found = (accuracy, secondsOld = 0) => found({ coords: { accuracy }, timestamp: Date.now() - secondsOld * 1000 });
      it.fail = (code) => failed({ code, PERMISSION_DENIED: 1 });
      it.options = options;
      it.watching = true;
      return 7;
    },
    clearWatch(id) {
      assert.equal(id, 7);
      it.watching = false;
    },
  };
  it.stop = findPosition(geolocation, (result) => it.results.push(result.coords?.accuracy ?? result));
  return it;
}

// A phone, as measured: hours old and rough first, then better and better.
let phone = device();
assert.deepEqual(phone.options, { enableHighAccuracy: true, maximumAge: 0 });
phone.found(2000, 31006);
phone.found(80);
wait(2);
phone.found(62);
phone.found(73); // a worse one later does not replace it
assert.deepEqual(phone.results, []);
wait(1);
assert.deepEqual(phone.results, [62]);
assert.equal(phone.watching, false);
phone.found(5); // on its way when the watch ended
phone.fail(1);
wait(60);
assert.deepEqual(phone.results, [62]);

// Good enough to stop at once.
phone = device();
phone.found(12);
assert.deepEqual(phone.results, [12]);
assert.equal(phone.watching, false);

// A kept reading that has since grown old gives way to a newer one, even a rougher one.
phone = device();
phone.found(100, 29);
wait(2);
phone.found(200);
wait(1);
assert.deepEqual(phone.results, [200]);

// A laptop, as measured: 200 km wide at first, usable seconds later.
phone = device();
phone.found(200000);
wait(6);
phone.found(120);
wait(3);
assert.deepEqual(phone.results, [120]);

// Never better than rough: handed over at the limit, for the page to say so.
phone = device();
phone.found(2000);
wait(14);
assert.deepEqual(phone.results, []);
wait(1);
assert.deepEqual(phone.results, [2000]);

// Only old positions, or only failures: nothing.
phone = device();
phone.found(10, 31);
wait(15);
assert.deepEqual(phone.results, [{}]);
phone = device();
phone.fail(2);
wait(15);
assert.deepEqual(phone.results, [{}]);
phone = device();
phone.fail(3);
phone.found(20); // a passing failure
assert.deepEqual(phone.results, [20]);

// Time taken over the permission question does not count against the device.
phone = device();
wait(30);
phone.found(100);
wait(3);
assert.deepEqual(phone.results, [100]);
phone = device();
wait(39);
assert.deepEqual(phone.results, []);
wait(1);
assert.deepEqual(phone.results, [{}]);

phone = device();
phone.fail(1);
assert.deepEqual(phone.results, [{ denied: true }]);

// Given up on: no answer, ever.
phone = device();
phone.found(100);
phone.stop();
assert.equal(phone.watching, false);
phone.found(5);
wait(60);
assert.deepEqual(phone.results, []);
