// Journeys from one point to another on the scheduled timetable (docs/JOURNEY-RULES.md).
// RAPTOR: round k finds the earliest arrivals with k buses. Pure functions, no page code.

import { addDays, serviceActive, timetableEnd } from './engine.js';
import { metres } from './places.js';

const DAY = 86400;
const WALKING_SPEED = 1.2; // metres a second
const DETOUR = 1.3; // streets are longer than the straight line
const TRANSFER_METRES = 300; // straight line, between two stops
const ACCESS_METRES = 500; // to the first stop, and from the last
const LONG_ACCESS_METRES = 1000; // further, if that arrives much sooner
const WORTH_WALKING = 600; // seconds sooner
const FAR_METRES = 1500; // when no stop is close enough, the three nearest up to here
const WALK_ALL_THE_WAY = 1800; // seconds; a longer walk is not offered
const CHANGE = 60; // seconds to spare when changing buses
const BUSES = 3; // at most, in one journey
const MUCH_LATER = 3600; // seconds after the soonest arrival; anything later is not offered

const walking = (distance) => Math.round((distance * DETOUR) / WALKING_SPEED);

/** For each stop, the others a few minutes' walk away, and how long each takes. */
function footpaths(stops) {
  const byLatitude = Object.keys(stops).sort((a, b) => stops[a][1] - stops[b][1]);
  const paths = new Map(byLatitude.map((id) => [id, []]));
  byLatitude.forEach((a, i) => {
    for (let j = i + 1; j < byLatitude.length; j += 1) {
      const b = byLatitude[j];
      if (metres(stops[a][1], stops[a][2], stops[b][1], stops[a][2]) > TRANSFER_METRES) break;
      const distance = metres(stops[a][1], stops[a][2], stops[b][1], stops[b][2]);
      if (distance > TRANSFER_METRES) continue;
      paths.get(a).push([b, walking(distance)]);
      paths.get(b).push([a, walking(distance)]);
    }
  });
  return paths;
}

/**
 * Splits a pattern's trips into groups in which none overtakes another, so that the first of a
 * group to leave a stop is also its first at every later one. `all` keeps the whole pattern.
 */
function inOrder({ routeId, stops, trips }) {
  const groups = [];
  for (const trip of [...trips].sort((a, b) => a.times[0] - b.times[0])) {
    const group = groups.find((other) => other.at(-1).times.every((secs, i) => secs <= trip.times[i]));
    if (group) group.push(trip);
    else groups.push([trip]);
  }
  return groups.map((group) => ({ routeId, stops, trips: group, all: trips }));
}

/** What doesn't change with the question: build it once for a snapshot. */
export function buildNetwork(snapshot) {
  const calls = new Map(); // trip -> [[sequence, stop, seconds]]
  for (const [stop, entries] of Object.entries(snapshot.departures)) {
    for (const [secs, trip, sequence] of entries) {
      if (!calls.has(trip)) calls.set(trip, []);
      calls.get(trip).push([sequence, stop, secs]);
    }
  }

  // Trips of one line that stop at the same places, in the same order, share a pattern.
  const patterns = new Map();
  for (const [tripId, own] of calls) {
    const [routeId, serviceId, headsign, last, arrival, lastSequence] = snapshot.trips[tripId];
    own.push([lastSequence, last, arrival]);
    own.sort((a, b) => a[0] - b[0]);
    const stops = own.map(([, stop]) => stop);
    const key = `${routeId}|${stops}`;
    if (!patterns.has(key)) patterns.set(key, { routeId, stops, trips: [] });
    patterns.get(key).trips.push({
      tripId, serviceId, headsign,
      times: own.map(([, , secs]) => secs),
      sequences: own.map(([sequence]) => sequence),
    });
  }

  const through = new Map(); // stop -> [[pattern, position in it]]
  for (const pattern of [...patterns.values()].flatMap(inOrder)) {
    pattern.stops.forEach((stop, position) => {
      if (!through.has(stop)) through.set(stop, []);
      through.get(stop).push([pattern, position]);
    });
  }

  const services = [...new Set(Object.values(snapshot.trips).map(([, serviceId]) => serviceId))];
  return { snapshot, through, services, paths: footpaths(snapshot.stops) };
}

/** The stops within `reach` metres to walk to from a point, or from them to it: stop -> seconds. */
function stopsNear(stops, [lat, lon], reach) {
  const all = Object.entries(stops)
    .map(([id, [, stopLat, stopLon]]) => [id, metres(lat, lon, stopLat, stopLon)])
    .sort((a, b) => a[1] - b[1]);
  const close = all.filter(([, distance]) => distance <= reach);
  const chosen = close.length ? close : all.filter(([, distance]) => distance <= FAR_METRES).slice(0, 3);
  return new Map(chosen.map(([id, distance]) => [id, walking(distance)]));
}

/** Whether a trip runs that day and has not been cancelled. */
const runs = (day, trip) => day.services.has(trip.serviceId) && !day.cancelled.has(`${trip.tripId}|${day.date}`);

/** The first bus of a pattern to leave its stop at `position` at or after `ready`. */
function firstBus(pattern, position, ready, days) {
  let found = null;
  for (const day of days) {
    for (const trip of pattern.trips) {
      const secs = trip.times[position] + day.shift;
      if (secs >= ready && runs(day, trip) && (!found || secs < found.secs)) {
        found = { trip, day, secs };
      }
    }
  }
  return found;
}

/**
 * The earliest-arrival search leaves as soon as it can, and may then wait at a change. Going
 * backwards, take for each earlier bus the latest one that still makes the next.
 */
function leaveLater(buses) {
  for (let i = buses.length - 2; i >= 0; i -= 1) {
    const [bus, next] = [buses[i], buses[i + 1]];
    const by = next.trip.times[next.on] + next.day.shift - next.before.walk - CHANGE;
    let leaves = bus.trip.times[bus.on] + bus.day.shift;
    for (const day of bus.days) {
      for (const trip of bus.pattern.all) {
        const secs = trip.times[bus.on] + day.shift;
        if (secs > leaves && runs(day, trip) && trip.times[bus.off] + day.shift <= by) {
          leaves = secs;
          buses[i] = { ...bus, trip, day };
        }
      }
    }
  }
  return buses;
}

/** The legs of the journey that ends with `lastBus` and a walk of `egress` seconds. */
function describe(snapshot, lastBus, egress) {
  let buses = [];
  for (let bus = lastBus; bus; bus = bus.before.bus) buses.unshift(bus);
  buses = leaveLater(buses);

  const legs = [];
  let at = null; // null: the point asked about
  for (const { pattern, trip, day, on, off, before } of buses) {
    const [from, to] = [pattern.stops[on], pattern.stops[off]];
    if (before.walk) legs.push({ type: 'walk', from: at, to: from, secs: before.walk });
    legs.push({
      type: 'bus',
      routeId: pattern.routeId,
      route: snapshot.routes[pattern.routeId][0],
      tripId: trip.tripId,
      headsign: trip.headsign,
      serviceDate: day.date,
      from, to,
      fromSequence: trip.sequences[on],
      toSequence: trip.sequences[off],
      depart: trip.times[on] + day.shift,
      arrive: trip.times[off] + day.shift,
    });
    at = to;
  }
  if (egress) legs.push({ type: 'walk', from: at, to: null, secs: egress });

  const rides = legs.filter((leg) => leg.type === 'bus');
  return {
    leave: rides[0].depart - buses[0].before.walk,
    arrive: rides.at(-1).arrive + egress,
    changes: rides.length - 1,
    legs,
  };
}

/**
 * The rounds: the earliest arrival with one bus, then two, then three. `access` and `egress` are
 * the stops to walk to and from; nothing that arrives at `target` or later is wanted.
 */
function search({ snapshot, through, paths }, { days, now, access, egress, target }) {
  const byBus = new Map(); // stop -> the earliest a bus has got there
  // stop -> the earliest we can be there to board: {secs, walk just before, bus that brought us}
  let reached = new Map([...access].map(([stop, secs]) => [stop, { secs: now.secs + secs, walk: secs, bus: null }]));
  let improved = new Set(reached.keys());
  const found = [];

  for (let round = 1; round <= BUSES && improved.size; round += 1) {
    const before = reached; // with fewer buses
    reached = new Map(before);

    // Each pattern once, from the first of its stops that the last round got to sooner.
    const queue = new Map();
    for (const stop of improved) {
      for (const [pattern, position] of through.get(stop) ?? []) {
        if (!(queue.get(pattern) <= position)) queue.set(pattern, position);
      }
    }
    improved = new Set();

    const arrivals = new Map(); // stop -> the bus that got there sooner than any before
    for (const [pattern, start] of queue) {
      let bus = null; // the one we are on
      for (let i = start; i < pattern.stops.length; i += 1) {
        const stop = pattern.stops[i];
        if (bus) {
          const secs = bus.trip.times[i] + bus.day.shift;
          if (secs < Math.min(byBus.get(stop) ?? Infinity, target)) {
            byBus.set(stop, secs);
            arrivals.set(stop, { ...bus, off: i, arrive: secs });
          }
        }
        const label = before.get(stop);
        if (!label || i === pattern.stops.length - 1) continue;
        const next = firstBus(pattern, i, label.secs + (label.bus ? CHANGE : 0), days);
        if (!next) continue;
        // Board here if it catches an earlier bus, or the same one with less walking.
        const same = bus && next.trip === bus.trip && next.day === bus.day;
        if (!bus || next.secs < bus.trip.times[i] + bus.day.shift || (same && label.walk < bus.before.walk)) {
          bus = { pattern, trip: next.trip, day: next.day, days, on: i, before: label };
        }
      }
    }

    const reach = (stop, label) => {
      if (label.secs >= Math.min(reached.get(stop)?.secs ?? Infinity, target)) return;
      reached.set(stop, label);
      improved.add(stop);
    };
    let best = null;
    for (const [stop, bus] of arrivals) {
      reach(stop, { secs: bus.arrive, walk: 0, bus });
      // One walk between two buses: only from where a bus has just arrived.
      for (const [other, secs] of paths.get(stop)) reach(other, { secs: bus.arrive + secs, walk: secs, bus });
      const last = egress.get(stop);
      if (last !== undefined && bus.arrive + last < target) {
        target = bus.arrive + last;
        best = { bus, last };
      }
    }
    if (best) found.push(describe(snapshot, best.bus, best.last));
  }
  return found;
}

/**
 * Ways from one point to another, leaving at or after `now`. Points are [lat, lon]; `now` is
 * {date, secs} in Rome time, and times in the answer count from the midnight that starts that date.
 * `cancelled` holds "tripId|serviceDate" of buses not to be taken.
 *
 * `journeys` has at most one for each number of buses, soonest arrival first: more changes are
 * only offered when they arrive sooner, and a long walk to or from a stop only when it arrives
 * much sooner. None arrives over an hour after the soonest. `walk` is the walk all the way, if short
 * enough to offer.
 * `timetable` says how much there is to search for that date: 'full', 'partial' (past the weekly
 * timetable, with trips added one by one) or 'none'.
 */
export function planJourneys(network, from, to, now, { cancelled = new Set() } = {}) {
  const { snapshot, services } = network;
  // Yesterday's trips can run past midnight, and late in the day the next bus may be tomorrow's.
  const days = [-1, 0, 1].map((offset) => {
    const date = addDays(now.date, offset);
    return { date, shift: offset * DAY, cancelled, services: new Set(services.filter((id) => serviceActive(snapshot, id, date))) };
  });
  const timetable = !days[1].services.size ? 'none' : now.date > timetableEnd(snapshot) ? 'partial' : 'full';

  const direct = walking(metres(...from, ...to));
  const walk = direct <= WALK_ALL_THE_WAY ? { secs: direct } : null;
  const target = walk ? now.secs + walk.secs : Infinity;

  const within = (reach) => {
    const [access, egress] = [from, to].map((point) => stopsNear(snapshot.stops, point, reach));
    return { journeys: search(network, { days, now, access, egress, target }), stopsNear: access.size > 0 && egress.size > 0 };
  };
  const near = within(ACCESS_METRES);
  const far = within(LONG_ACCESS_METRES);
  const byChanges = new Map(near.journeys.map((journey) => [journey.changes, journey]));
  for (const journey of far.journeys) {
    const nearlyAsGood = near.journeys.some((other) => other.changes <= journey.changes && other.arrive < journey.arrive + WORTH_WALKING);
    if (!nearlyAsGood) byChanges.set(journey.changes, journey);
  }
  const offered = [...byChanges.values()];
  const soonest = Math.min(...offered.map((journey) => journey.arrive));
  const journeys = offered
    .filter((journey) => journey.arrive <= soonest + MUCH_LATER)
    .filter((journey) => !offered.some((other) => other.changes < journey.changes && other.arrive <= journey.arrive))
    .sort((a, b) => a.arrive - b.arrive);

  return { journeys, walk, timetable, stopsNear: far.stopsNear };
}
