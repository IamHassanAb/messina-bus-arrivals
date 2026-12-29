// What a stop's board says: the departures to show and the warnings above them.
import { nextDepartures, timetableEnd } from './engine.js';
import { LOOK_BACK, overlay } from './live.js';

/** Departures still to come, with live times when `index` (the indexed feed) has any. */
export function arrivalsAt(snapshot, index, id, now, epoch, { hours = 24, limit = 8 } = {}) {
  // Start earlier than now so a bus running late is still found.
  const scheduled = nextDepartures(snapshot, id, { date: now.date, secs: now.secs - LOOK_BACK },
    { limit: Infinity, horizonHours: hours + LOOK_BACK / 3600 });
  return overlay(scheduled, index, now, epoch, { limit });
}

export function warnings(snapshot, date) {
  const found = [];
  const ended = timetableEnd(snapshot);
  if (date > ended) {
    const added = date <= snapshot.meta.valid_to ? ' Only trips added since then are shown.' : '';
    found.push(`ATM's published timetable ended on ${ended}.${added}`);
  }
  if (snapshot.meta.corrected?.includes(date)) {
    found.push('Today is a holiday, but ATM\'s calendar also lists the weekday buses. They are left out here.');
  }
  if (snapshot.meta.provisional) found.push('This timetable is provisional: dates were added by BusOne, not published by ATM.');
  return found;
}
