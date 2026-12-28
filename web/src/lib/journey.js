// A journey as it stands now: live times laid over the timetable's (docs/JOURNEY-RULES.md), and
// what to say when there is none. Pure functions, no page code.

import { atStop } from './live.js';

const CHANGE = 60; // seconds to spare when changing buses, as the route finder allows

/** A stop's time now: the live one if there is one. */
function time(leg, scheduled, stopSequence, index, now, epoch) {
  const said = atStop({ tripId: leg.tripId, serviceDate: leg.serviceDate, stopSequence, secs: scheduled }, index, now, epoch);
  if (said === 'cancelled' || said === 'skipped') return { secs: scheduled, live: false, trouble: said };
  return said
    ? { secs: said.expected, scheduled, live: true, uncertainty: said.uncertainty }
    : { secs: scheduled, scheduled, live: false };
}

/**
 * The journey with each bus's `on` and `off` times as they are now. The time to leave is never
 * later than the timetable's: a bus reported late may still make it up. `trouble` lists what
 * may spoil the journey.
 */
export function withLive(journey, index, now, epoch) {
  const legs = journey.legs.map((leg) => (leg.type === 'walk' ? leg : {
    ...leg,
    on: time(leg, leg.depart, leg.fromSequence, index, now, epoch),
    off: time(leg, leg.arrive, leg.toSequence, index, now, epoch),
  }));
  const buses = legs.filter((leg) => leg.type === 'bus');
  const trouble = [];
  for (const [i, bus] of buses.entries()) {
    const said = bus.on.trouble ?? bus.off.trouble;
    if (said === 'cancelled') trouble.push(`Line ${bus.route} is cancelled.`);
    else if (said === 'skipped') trouble.push(`Line ${bus.route} will miss out one of these stops.`);
    const next = buses[i + 1];
    if (!next || !(bus.off.live || next.on.live)) continue;
    const walk = legs[legs.indexOf(next) - 1];
    const spare = next.on.secs - bus.off.secs - (walk.type === 'walk' ? walk.secs : 0);
    if (spare < CHANGE) trouble.push(`You may miss the change to line ${next.route}.`);
  }
  const first = legs.indexOf(buses[0]);
  const walkFirst = first ? legs[0].secs : 0;
  const { tripId, serviceDate, fromSequence, depart, route } = buses[0];
  // A prediction well past no longer gives the time shown, but it still says the bus has gone.
  const boarding = atStop({ tripId, serviceDate, stopSequence: fromSequence, secs: depart }, index, now, epoch, Infinity);
  if (boarding?.expected < depart && boarding.expected < now.secs + walkFirst) {
    trouble.unshift(`Line ${route} is running early and may be gone before you get there.`);
  }
  const walkLast = legs.at(-1).type === 'walk' ? legs.at(-1).secs : 0;
  return {
    ...journey,
    legs,
    leave: Math.min(depart, buses[0].on.secs, boarding?.expected ?? depart) - walkFirst,
    arrive: buses.at(-1).off.secs + walkLast,
    trouble,
  };
}

/** Why there is no bus journey to show, or '' if there is one. */
export function noJourney({ journeys, walk, timetable, stopsNear }) {
  if (journeys.length) return '';
  if (timetable === 'none') return 'There is no timetable for today, so no journey can be worked out.';
  if (walk) return 'No bus gets you there sooner than walking.';
  if (!stopsNear) return 'There is no bus stop within 1.5 km of one of these places.';
  return 'No bus journey was found between now and tomorrow night.';
}
