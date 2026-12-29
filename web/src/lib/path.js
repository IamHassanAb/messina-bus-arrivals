// Where a journey runs on the map: each bus along its line's own path, each walk straight across
// (docs/JOURNEY-RULES.md). Pure functions, no page code.

const SCALE = 100_000; // as scripts/build_paths.py writes them

/** The file of line paths, unless it was made from another timetable, whose trips may differ. */
export const pathsFor = (file, snapshot) => (file.source_sha256 === snapshot.meta.source_sha256 ? file : null);

/** The points of a path, as [lon, lat]. They are written as steps from the one before. */
function decode(line) {
  const points = [];
  let lat = 0;
  let lon = 0;
  for (let i = 0; i < line.length; i += 2) {
    lat += line[i];
    lon += line[i + 1];
    points.push([lon / SCALE, lat / SCALE]);
  }
  return points;
}

/** The stretch of its path a bus leg rides, or null if it is not known. */
function ridden(leg, paths) {
  const path = paths?.paths[paths.trips[leg.tripId]];
  if (!path) return null;
  const from = path.at[path.seq.indexOf(leg.fromSequence)];
  const to = path.at[path.seq.indexOf(leg.toSequence)];
  return from === undefined || to === undefined ? null : decode(path.line).slice(from, to + 1);
}

const busLegs = (journey) => journey.legs.filter((leg) => leg.type === 'bus');

/**
 * What to draw for a journey from one {lat, lon} to another. `lines` are the legs in order, as
 * {walk, rough, points}; `rough` marks a bus drawn straight for want of its path. `calls` are the
 * stops where a bus is boarded or left, and `boards` where each line is boarded, in its colours.
 * `paths` is the file of line paths, or null without it.
 */
export function journeyPath(journey, from, to, { stops, routes }, paths) {
  const at = (id) => [stops[id][2], stops[id][1]];
  const lines = [];
  const calls = [];
  const boards = [];
  for (const leg of journey.legs) {
    if (leg.type === 'walk') {
      lines.push({
        walk: true,
        rough: false,
        points: [leg.from ? at(leg.from) : [from.lon, from.lat], leg.to ? at(leg.to) : [to.lon, to.lat]],
      });
      continue;
    }
    const along = ridden(leg, paths);
    // Joined to both stops: a few stand well off their line, and the bus still serves them.
    lines.push({ walk: false, rough: !along, points: [at(leg.from), ...along ?? [], at(leg.to)] });
    for (const id of [leg.from, leg.to]) calls.push(at(id));
    const [, , colour, textColour] = routes[leg.routeId];
    boards.push({ point: at(leg.from), route: leg.route, colour, textColour });
  }
  return { lines, calls, boards };
}

/** What tells one journey from another, however its times move. */
export const journeyKey = (journey) => busLegs(journey).map((leg) => `${leg.tripId}:${leg.from}:${leg.to}`).join(' ');

/** The same lines between the same stops, whichever trips run them. */
export const wayKey = (journey) => busLegs(journey).map((leg) => `${leg.routeId}:${leg.from}:${leg.to}`).join(' ');

/** The way to draw: the picked one for as long as it is offered, even by a later bus, or the first. */
export const drawnWay = (journeys, picked) => journeys.find((journey) => wayKey(journey) === picked) ?? journeys[0];
