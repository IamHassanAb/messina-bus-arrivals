// Scheduled arrivals from the snapshot (docs/ARRIVAL-RULES.md).
// Wall-clock arithmetic in Europe/Rome, matching reference/gtfs_arrivals.py.

const DAY = 86400;

export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 = Monday, as in the snapshot's weekday flags. */
function weekdayIndex(isoDate) {
  return (new Date(`${isoDate}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The current date and seconds since midnight in Rome, whatever the phone's time zone. */
export function romeNow(instant = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant).map((part) => [part.type, part.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    secs: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  };
}

/** The last day of the weekly timetable. Dates added one by one can come after it. */
export function timetableEnd(snapshot) {
  return Object.values(snapshot.calendar).map(([, , end]) => end).sort().at(-1);
}

export function serviceActive(snapshot, serviceId, isoDate) {
  const exception = snapshot.calendar_dates[isoDate]?.[serviceId];
  if (exception === 1) return true;
  if (exception === 2) return false;
  const calendar = snapshot.calendar[serviceId];
  if (!calendar) return false;
  const [weekdays, start, end] = calendar;
  return start <= isoDate && isoDate <= end && weekdays[weekdayIndex(isoDate)] === '1';
}

/** Index of the first departure at or after `secs`. */
function firstFrom(entries, secs) {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (entries[middle][0] < secs) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Next departures from a stop. `now` is {date, secs} in Rome time.
 * In the result, `secs` counts from the midnight that starts `now.date`.
 */
export function nextDepartures(snapshot, stopId, now, { limit = 8, horizonHours = 24 } = {}) {
  const entries = Object.hasOwn(snapshot.departures, stopId) ? snapshot.departures[stopId] : [];
  const found = [];
  // Service days run past midnight, so yesterday's can still be running.
  for (const offset of [-1, 0, 1]) {
    const serviceDate = addDays(now.date, offset);
    const from = now.secs - offset * DAY;
    const until = from + horizonHours * 3600;
    for (let i = firstFrom(entries, from); i < entries.length; i += 1) {
      const [departure, tripId, stopSequence] = entries[i];
      if (departure > until) break;
      const [routeId, serviceId, headsign] = snapshot.trips[tripId];
      if (!serviceActive(snapshot, serviceId, serviceDate)) continue;
      found.push({
        tripId,
        routeId,
        route: snapshot.routes[routeId][0],
        headsign,
        serviceDate,
        stopSequence,
        secs: departure + offset * DAY,
      });
    }
  }
  found.sort((a, b) => a.secs - b.secs || (a.route < b.route ? -1 : a.route > b.route ? 1 : 0));
  return found.slice(0, limit);
}
