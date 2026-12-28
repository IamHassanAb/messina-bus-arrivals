// Stops as people see them: the two sides of a road are one "place".
// Pure functions over the snapshot, with no page or map code.

export const PAIR_METRES = 30;
const METRES_PER_DEGREE = 111320;

export function metres(latA, lonA, latB, lonB) {
  const east = (lonB - lonA) * METRES_PER_DEGREE * Math.cos((latA * Math.PI) / 180);
  return Math.hypot((latB - latA) * METRES_PER_DEGREE, east);
}

/** Pairs two stops when each is the other's nearest and they are within PAIR_METRES. */
export function groupStops(stops) {
  const byLatitude = Object.keys(stops).sort((a, b) => stops[a][1] - stops[b][1]);
  const nearest = new Map();
  const consider = (id, other, distance) => {
    const best = nearest.get(id);
    if (!best || distance < best.distance || (distance === best.distance && Number(other) < Number(best.other))) {
      nearest.set(id, { other, distance });
    }
  };
  byLatitude.forEach((a, i) => {
    for (let j = i + 1; j < byLatitude.length; j += 1) {
      const b = byLatitude[j];
      if ((stops[b][1] - stops[a][1]) * METRES_PER_DEGREE > PAIR_METRES) break;
      const distance = metres(stops[a][1], stops[a][2], stops[b][1], stops[b][2]);
      if (distance > PAIR_METRES) continue;
      consider(a, b, distance);
      consider(b, a, distance);
    }
  });

  const places = [];
  const placeOf = new Map();
  for (const id of Object.keys(stops)) {
    if (placeOf.has(id)) continue;
    const partner = nearest.get(id)?.other;
    const ids = partner && nearest.get(partner).other === id ? [id, partner] : [id];
    ids.sort((a, b) => Number(a) - Number(b));
    const average = (column) => ids.reduce((sum, stop) => sum + stops[stop][column], 0) / ids.length;
    const place = { ids, lat: average(1), lon: average(2) };
    places.push(place);
    for (const stop of ids) placeOf.set(stop, place);
  }
  return { places, placeOf };
}

export function nearestPlaces(places, lat, lon, count = 5) {
  return places
    .map((place) => ({ place, distance: metres(lat, lon, place.lat, place.lon) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count);
}

const mostCommon = (counts) => [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/**
 * For each stop: where its buses go, which lines leave from it, which only finish there, and the
 * usual next stop.
 */
export function describeStops(snapshot) {
  const headsigns = new Map();
  const lines = new Map();
  const calls = new Map(); // trip -> [[stop_sequence, stop]]
  for (const [stop, entries] of Object.entries(snapshot.departures)) {
    headsigns.set(stop, new Map());
    lines.set(stop, new Set());
    for (const [, trip, sequence] of entries) {
      const [route, , headsign] = snapshot.trips[trip];
      count(headsigns.get(stop), headsign);
      lines.get(stop).add(snapshot.routes[route][0]);
      if (!calls.has(trip)) calls.set(trip, []);
      calls.get(trip).push([sequence, stop]);
    }
  }
  // A trip's last stop is not among the departures; the trip itself says where it ends.
  const ending = new Map();
  for (const [trip, [route, , , last, , sequence]] of Object.entries(snapshot.trips)) {
    if (last === undefined) continue;
    calls.get(trip)?.push([sequence, last]);
    if (!ending.has(last)) ending.set(last, new Set());
    ending.get(last).add(snapshot.routes[route][0]);
  }
  const inOrder = (names) => [...names].sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
  const following = new Map();
  for (const trip of calls.values()) {
    trip.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < trip.length; i += 1) {
      if (!following.has(trip[i][1])) following.set(trip[i][1], new Map());
      count(following.get(trip[i][1]), trip[i + 1][1]);
    }
  }
  return (stop) => ({
    towards: mostCommon(headsigns.get(stop) ?? new Map()),
    lines: inOrder(lines.get(stop) ?? []),
    ending: inOrder([...(ending.get(stop) ?? [])].filter((line) => !lines.get(stop)?.has(line))),
    next: following.has(stop) ? mostCommon(following.get(stop))[0] : null,
  });
}
