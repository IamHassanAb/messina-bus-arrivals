// Which buses are on their way to a stop, from BusOne's vehicle positions.
// No page or map code here.

export const VEHICLES_URL = 'https://proxy.busone.app/messina/vehicle-positions.json';
const MAX_FIX_AGE = 300; // seconds; an older position would mislead

/** Buses that have yet to pass any of `stopIds`. `epoch` is now in Unix seconds. */
export function approaching(feed, snapshot, stopIds, epoch) {
  const calls = new Map(); // trip -> its last call at any of these stops
  for (const stop of stopIds) {
    for (const [, trip, sequence] of snapshot.departures[stop] ?? []) {
      if (!(calls.get(trip)?.sequence > sequence)) calls.set(trip, { stop, sequence });
    }
  }
  return (feed.entity ?? []).flatMap(({ id, vehicle }) => {
    const trip = vehicle?.trip?.trip_id;
    const call = calls.get(trip);
    if (!call || !vehicle.position) return [];
    const { stop, sequence } = call;
    const age = Math.round(epoch - vehicle.timestamp);
    const next = vehicle.current_stop_sequence; // the stop it is heading to or standing at
    // Without it there is no telling whether the bus has already gone by.
    if (next === undefined || next > sequence || age > MAX_FIX_AGE) return [];
    const [routeId, , headsign] = snapshot.trips[trip];
    const [line, , colour, textColour] = snapshot.routes[routeId];
    return [{
      id,
      tripId: trip,
      stop,
      lat: vehicle.position.latitude,
      lon: vehicle.position.longitude,
      bearing: vehicle.position.bearing ?? null,
      line,
      colour,
      textColour,
      headsign,
      age: Math.max(0, age),
      stopsBefore: sequence - next, // stops it serves before this one
      stopped: vehicle.current_status === 'STOPPED_AT',
    }];
  });
}

/**
 * The bus to bring into view: the first of `arrivals` (those at `stopId`, soonest first)
 * that is on the map. Without one, the bus with fewest stops to go, on that side if any.
 */
export function nextBus(buses, stopId, arrivals) {
  const here = buses.filter((bus) => bus.stop === stopId);
  for (const { tripId } of arrivals) {
    const due = here.find((bus) => bus.tripId === tripId);
    if (due) return due;
  }
  return (here.length ? here : buses).reduce((a, b) => (b.stopsBefore < a.stopsBefore ? b : a));
}
