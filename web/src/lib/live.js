// Live times from BusOne laid over the scheduled departures
// (docs/ARRIVAL-RULES.md, "Live overlay"). No page code here.

export const FEED_URL = 'https://proxy.busone.app/messina/trip-updates.json';
export const MAX_FEED_AGE = 60; // seconds; an older feed is not shown as live
export const LOOK_BACK = 3600; // a late bus is still listed this long after its scheduled time
const PAST_PREDICTION = 60;

const isoDate = (yyyymmdd) => `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;

/** Indexes a GTFS-Realtime JSON feed by trip and service date. */
export function indexFeed(feed) {
  const trips = new Map();
  for (const { trip_update: update } of feed.entity ?? []) {
    const trip = update?.trip;
    if (!trip?.trip_id || !trip.start_date) continue;
    trips.set(`${trip.trip_id}|${isoDate(trip.start_date)}`, {
      canceled: trip.schedule_relationship === 'CANCELED',
      stops: [...(update.stop_time_update ?? [])].sort((a, b) => a.stop_sequence - b.stop_sequence),
    });
  }
  return { timestamp: feed.header.timestamp, trips };
}

export const isFresh = (index, epoch) => Boolean(index) && epoch - index.timestamp <= MAX_FEED_AGE;

/**
 * The prediction for one departure: {expected, uncertainty}, `null` for none,
 * or 'skipped' if the bus will not call. Times count like `departure.secs`.
 */
function predict(departure, trip, toSecs) {
  const own = trip.stops.find((s) => s.stop_sequence === departure.stopSequence);
  // Without an entry for this stop, the delay at the nearest earlier one carries on.
  const entry = own ?? trip.stops.findLast((s) => s.stop_sequence < departure.stopSequence
    && s.schedule_relationship !== 'SKIPPED');
  if (!entry || entry.schedule_relationship === 'NO_DATA') return null;
  if (entry.schedule_relationship === 'SKIPPED') return 'skipped';
  const uncertainty = entry.arrival?.uncertainty ?? entry.departure?.uncertainty ?? null;
  if (own?.arrival?.time) return { expected: toSecs(Number(own.arrival.time)), uncertainty };
  const delay = own ? (own.arrival?.delay ?? own.departure?.delay) : (entry.departure?.delay ?? entry.arrival?.delay);
  return delay === undefined ? null : { expected: departure.secs + delay, uncertainty };
}

/**
 * What the feed says about one bus at one stop: {expected, uncertainty}, `null` for nothing,
 * 'skipped' if it will not call there, or 'cancelled'. A time more than `past` seconds ago counts
 * as nothing.
 */
export function atStop(departure, index, now, epoch, past = PAST_PREDICTION) {
  const trip = isFresh(index, epoch) ? index.trips.get(`${departure.tripId}|${departure.serviceDate}`) : null;
  if (!trip) return null;
  if (trip.canceled) return 'cancelled';
  const prediction = predict(departure, trip, (time) => now.secs + Math.round(time - epoch));
  if (typeof prediction !== 'object') return prediction;
  return prediction && prediction.expected >= now.secs - past ? prediction : null;
}

/** The trips the feed says will not run, as "tripId|serviceDate". */
export const cancelledTrips = (index) => [...(index?.trips ?? [])].filter(([, trip]) => trip.canceled).map(([key]) => key);

/**
 * Applies the feed to scheduled departures and keeps the ones still to come.
 * `departures` should start LOOK_BACK before now; `index` is null without live data.
 * `now` is {date, secs} in Rome time and `epoch` the same instant in Unix seconds.
 */
export function overlay(departures, index, now, epoch, { limit = 8 } = {}) {
  const toSecs = (time) => now.secs + Math.round(time - epoch);
  const live = isFresh(index, epoch) ? index : null;
  const result = [];
  for (const departure of departures) {
    const scheduledOnly = { ...departure, expected: departure.secs, live: false, uncertainty: null };
    const trip = live?.trips.get(`${departure.tripId}|${departure.serviceDate}`);
    if (trip?.canceled) continue;
    const prediction = trip ? predict(departure, trip, toSecs) : null;
    if (prediction === 'skipped') continue;
    if (prediction && prediction.expected >= now.secs - PAST_PREDICTION) {
      result.push({ ...departure, ...prediction, live: true });
    } else if (departure.secs >= now.secs) {
      result.push(scheduledOnly);
    }
  }
  result.sort((a, b) => a.expected - b.expected || (a.route < b.route ? -1 : a.route > b.route ? 1 : 0));
  return result.slice(0, limit);
}
