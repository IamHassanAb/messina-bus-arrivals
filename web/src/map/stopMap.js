// The stop map. Loaded after the arrivals, and the page works without it.
// MapLibre GL JS with OpenFreeMap tiles (decisions 024, 032).
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const TILE_STYLES = 'https://tiles.openfreemap.org/styles/';

const CENTRE = [15.5545, 38.1875]; // central Messina, [lon, lat]
export const DOTS_ZOOM = 13; // below this, no stops
export const STOPS_ZOOM = 15; // from here, stops can be tapped
const TAP_PIXELS = 22; // half of a 44 px finger target
const WIDEST_SHOWN = 5000; // metres: a wider circle around the user says nothing
const METRES_PER_DEGREE = 111320;

/** The page's colours (styles/tokens.css), worked out for the theme that is on now. */
function token(name) {
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = `var(${name})`;
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}

/** The background style, or a blank one so the stops still show without tiles. */
async function backgroundStyle(dark) {
  try {
    const response = await fetch(TILE_STYLES + (dark ? 'dark' : 'liberty'), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    return { version: 8, sources: {}, layers: [{ id: 'blank', type: 'background', paint: { 'background-color': token('--bg') } }] };
  }
}

const points = (items) => ({
  type: 'FeatureCollection',
  features: items.map(({ lon, lat, ...properties }) => ({
    type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lon, lat] },
  })),
});

const circle = (id, source, paint, zooms = {}) => ({ id, type: 'circle', source, paint, ...zooms });

/** The ground within `radius` metres of a point. */
function disc(lat, lon, radius) {
  const east = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const ring = Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return [lon + (radius / east) * Math.cos(angle), lat + (radius / METRES_PER_DEGREE) * Math.sin(angle)];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
const collection = (features) => ({ type: 'FeatureCollection', features });
const NO_JOURNEY = { lines: [], calls: [], boards: [] };

/** A journey's lines and stops as the map takes them. */
const lineData = ({ lines }) => collection(lines.map(({ points: along, walk, rough }) => feature('LineString', along, { walk, rough })));
const callData = ({ calls }) => collection(calls.map((at) => feature('Point', at)));

/** The zoom at which a circle of that radius is about 240 px across, never closer than the stops. */
const zoomFor = (lat, radius) => Math.min(STOPS_ZOOM, Math.log2((78271.5 * Math.cos((lat * Math.PI) / 180) * 120) / radius));

/**
 * `onTap` gets the places under a finger, nearest first (more than one only if they
 * can't be told apart). `onPlace` gets the spot picked while the user is setting their
 * position. `onMoved` hears that the user has moved the map. `onZoom` is told whether stops are
 * hidden.
 * Rejects if the library or WebGL is unavailable.
 */
export async function createStopMap(container, places, { start, dark, onTap, onPlace, onMoved, onZoom }) {
  const style = await backgroundStyle(dark);
  const map = new maplibregl.Map({
    container,
    style,
    center: start ? [start.lon, start.lat] : CENTRE,
    zoom: STOPS_ZOOM,
    maxZoom: 19,
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-right');

  let selected = start ? [start] : [];
  let user = [];
  let ends = []; // where a journey starts and finishes
  let journey = NO_JOURNEY; // the way drawn between them
  const area = { type: 'FeatureCollection', features: [] }; // how sure the user's position is
  /** Our stops and markers, on top of whichever background style is loaded. */
  function addStops() {
    if (map.getSource('places')) return;
    map.addSource('places', {
      type: 'geojson',
      data: points(places.map(({ lon, lat, ids }, index) => ({ lon, lat, index, pair: ids.length > 1 }))),
    });
    map.addSource('selected', { type: 'geojson', data: points(selected) });
    map.addSource('user', { type: 'geojson', data: points(user) });
    map.addSource('ends', { type: 'geojson', data: points(ends) });
    map.addSource('area', { type: 'geojson', data: area });
    map.addSource('route', { type: 'geojson', data: lineData(journey) });
    map.addSource('calls', { type: 'geojson', data: callData(journey) });
    const [dot, ring, chosen] = [token('--sage'), token('--bg'), token('--warm-solid')];
    // Underneath everything of ours.
    map.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#00a152', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': '#00a152', 'line-width': 1.5 } });
    map.addLayer(circle('dots', 'places', { 'circle-radius': 3, 'circle-color': dot },
      { minzoom: DOTS_ZOOM, maxzoom: STOPS_ZOOM }));
    map.addLayer(circle('stops', 'places', {
      'circle-radius': ['case', ['get', 'pair'], 10, 8],
      'circle-color': dot,
      'circle-stroke-color': ring,
      'circle-stroke-width': ['case', ['get', 'pair'], 4, 2],
    }, { minzoom: STOPS_ZOOM }));
    map.addLayer(circle('selected', 'selected', {
      'circle-radius': 12, 'circle-color': chosen, 'circle-stroke-color': ring, 'circle-stroke-width': 3,
    }));
    // Buses as solid lines, walks dashed: they are straight, not directions along streets.
    const ride = ['!', ['get', 'walk']];
    const round = { 'line-join': 'round', 'line-cap': 'round' };
    map.addLayer({ id: 'route-edge', type: 'line', source: 'route', filter: ride, layout: round, paint: { 'line-color': ring, 'line-width': 9 } });
    map.addLayer({
      id: 'route', type: 'line', source: 'route', filter: ride, layout: round,
      paint: { 'line-color': chosen, 'line-width': 5, 'line-opacity': ['case', ['get', 'rough'], 0.5, 1] },
    });
    map.addLayer({
      id: 'walk', type: 'line', source: 'route', filter: ['get', 'walk'],
      paint: { 'line-color': dot, 'line-width': 4, 'line-dasharray': [1, 1.2] },
    });
    map.addLayer(circle('calls', 'calls', {
      'circle-radius': 5, 'circle-color': ring, 'circle-stroke-color': chosen, 'circle-stroke-width': 3,
    }));
    map.addLayer(circle('ends', 'ends', {
      'circle-radius': 9, 'circle-stroke-width': 4,
      'circle-color': ['case', ['get', 'last'], chosen, ring], // the start is hollow
      'circle-stroke-color': ['case', ['get', 'last'], ring, chosen],
    }));
    map.addLayer(circle('user', 'user', {
      'circle-radius': 8, 'circle-stroke-color': ring, 'circle-stroke-width': 3,
      'circle-color': ['case', ['boolean', ['get', 'stale'], false], '#8a8f98', '#00a152'], // grey: no news
    }));
  }
  try {
    await new Promise((resolve) => map.once('style.load', resolve));
    addStops();
  } catch (error) {
    map.remove(); // a half-made map would keep its WebGL context
    throw error;
  }

  const zoomChanged = () => onZoom(map.getZoom() < DOTS_ZOOM);
  map.on('zoomend', zoomChanged);
  zoomChanged();

  let placing = false;
  /** From far out a finger is hundreds of metres wide, so the first tap only comes closer. */
  function pick(at) {
    if (map.getZoom() < STOPS_ZOOM) map.easeTo({ center: at, zoom: STOPS_ZOOM });
    else onPlace({ lat: at.lat, lon: at.lng });
  }
  // Without a pointer: the arrows move the map and Enter takes its middle.
  map.getCanvas().addEventListener('keydown', ({ key }) => {
    if (key.startsWith('Arrow')) onMoved();
    else if (placing && key === 'Enter') pick(map.getCenter());
  });
  map.on('dragstart', onMoved);

  map.on('click', ({ point, lngLat, originalEvent }) => {
    if (originalEvent.target.closest?.('.bus')) return; // a bus was tapped, not a stop
    if (placing) {
      pick(lngLat);
      return;
    }
    if (!map.getLayer('stops')) return; // between two styles
    const box = [[point.x - TAP_PIXELS, point.y - TAP_PIXELS], [point.x + TAP_PIXELS, point.y + TAP_PIXELS]];
    const found = map.queryRenderedFeatures(box, { layers: ['dots', 'stops'] });
    if (!found.length) return;
    if (map.getZoom() < STOPS_ZOOM) {
      map.easeTo({ center: lngLat, zoom: STOPS_ZOOM });
      return;
    }
    const hits = [...new Set(found.map((feature) => feature.properties.index))]
      .map((index) => {
        const at = map.project([places[index].lon, places[index].lat]);
        return { place: places[index], away: Math.hypot(at.x - point.x, at.y - point.y) };
      })
      .sort((a, b) => a.away - b.away);
    // Take the closest unless another is almost as close to the finger.
    onTap(hits.filter((hit) => hit.away - hits[0].away < 12).map((hit) => hit.place));
  });
  map.on('mouseenter', 'stops', () => { if (!placing) map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'stops', () => { if (!placing) map.getCanvas().style.cursor = ''; });

  // Buses are page elements, not map layers, so their line numbers show even without tiles.
  const buses = new Map(); // feed id -> marker
  const pointArrows = () => {
    for (const marker of buses.values()) {
      const arrow = marker.getElement().querySelector('i');
      if (arrow) arrow.style.transform = `translate(-50%, -50%) rotate(${arrow.dataset.bearing - map.getBearing()}deg) translateY(-1.15rem)`;
    }
  };
  map.on('rotate', pointArrows);

  function busMarker(bus) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'bus';
    return new maplibregl.Marker({ element: node })
      .setLngLat([bus.lon, bus.lat])
      .setPopup(new maplibregl.Popup({ offset: 18, closeButton: false }))
      .addTo(map);
  }

  function showBuses(list) {
    const seen = new Set(list.map((bus) => bus.id));
    for (const [id, marker] of buses) {
      if (seen.has(id)) continue;
      marker.remove();
      buses.delete(id);
    }
    for (const bus of list) {
      if (!buses.has(bus.id)) buses.set(bus.id, busMarker(bus));
      const marker = buses.get(bus.id).setLngLat([bus.lon, bus.lat]);
      const node = marker.getElement();
      let away = bus.stopped ? 'at this stop' : 'this stop is next';
      if (bus.stopsBefore) away = `${bus.stopsBefore} ${bus.stopsBefore > 1 ? 'stops' : 'stop'} before this one`;
      const text = `Line ${bus.line} to ${bus.headsign} · ${away} · seen ${bus.age} s ago`;
      node.textContent = bus.line;
      node.style.background = bus.colour;
      node.style.color = bus.textColour;
      node.setAttribute('aria-label', text);
      if (bus.bearing !== null) {
        const arrow = document.createElement('i');
        arrow.dataset.bearing = bus.bearing;
        arrow.style.borderBottomColor = bus.colour;
        node.append(arrow);
      }
      marker.getPopup().setText(text);
    }
    pointArrows();
  }

  // The line's number where it is boarded: page elements, so they show without tiles too.
  let boards = [];
  function boardMarker({ point, route, colour, textColour }) {
    const node = document.createElement('span');
    node.className = 'board';
    node.textContent = route;
    node.style.background = colour;
    node.style.color = textColour;
    const marker = new maplibregl.Marker({ element: node, anchor: 'bottom', offset: [0, -8] }).setLngLat(point);
    node.setAttribute('role', 'img'); // after MapLibre has given it its own words
    node.setAttribute('aria-label', `Board line ${route} here`);
    return marker.addTo(map);
  }

  /** Clear of the buttons above and the credits below. */
  function frame(coordinates) {
    const bounds = new maplibregl.LngLatBounds();
    for (const at of coordinates) bounds.extend(at);
    map.fitBounds(bounds, { padding: { top: 80, bottom: 80, left: 40, right: 70 }, maxZoom: 16 });
  }

  let theme = 0; // the latest change of theme wins
  let removed = false;
  return {
    /** Changes the colours in place, so the view, the buses and the user's marker stay. */
    async setTheme(nowDark) {
      theme += 1;
      const mine = theme;
      const next = await backgroundStyle(nowDark);
      if (removed || mine !== theme) return;
      map.once('style.load', addStops);
      map.setStyle(next, { diff: false });
    },
    select(place) {
      selected = place ? [{ lon: place.lon, lat: place.lat }] : [];
      map.getSource('selected')?.setData(points(selected));
      if (place) map.easeTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), STOPS_ZOOM) });
    },
    /** Marks the start and the destination of a journey and brings both into view; none, with an empty list. */
    showEnds(list, fit = true) {
      ends = list.map(({ lat, lon }, i) => ({ lat, lon, last: i === list.length - 1 }));
      map.getSource('ends')?.setData(points(ends));
      if (ends.length && fit) frame(ends.map(({ lat, lon }) => [lon, lat]));
    },
    /** Draws a journey as lib/path.js gives it, or none; `fit` brings all of it into view. */
    showJourney(next, fit) {
      journey = next ?? NO_JOURNEY;
      map.getSource('route')?.setData(lineData(journey));
      map.getSource('calls')?.setData(callData(journey));
      for (const marker of boards) marker.remove();
      boards = journey.boards.map(boardMarker);
      if (fit && journey.lines.length) frame(journey.lines.flatMap((line) => line.points));
    },
    setPlacing(on) {
      placing = on;
      map.getCanvas().style.cursor = on ? 'crosshair' : '';
      container.classList.toggle('placing', on); // buses let the tap through: see base.css
      if (on) map.getCanvas().focus({ preventScroll: true }); // ready for the arrows and Enter
    },
    /**
     * The circle shows how sure the position is; the dot only goes with one that is usable. The view
     * is fitted to the circle, or only centred ('keep'), or left alone ('none').
     */
    showUser(lat, lon, radius, exact, { view = 'fit', stale = false } = {}) {
      const shown = radius <= WIDEST_SHOWN;
      user = exact ? [{ lon, lat, stale }] : [];
      area.features = shown ? [disc(lat, lon, radius)] : [];
      map.getSource('user')?.setData(points(user));
      map.getSource('area')?.setData(area);
      if (!shown || view === 'none') return;
      if (view === 'keep' && map.isZooming()) return; // not to fight the user's fingers
      map.easeTo({ center: [lon, lat], ...(view === 'fit' && { zoom: zoomFor(lat, radius) }) });
    },
    resize() { map.resize(); },
    remove() {
      removed = true;
      map.remove();
    },
    showBuses,
    fit(place, list) {
      const bounds = new maplibregl.LngLatBounds([place.lon, place.lat], [place.lon, place.lat]);
      for (const bus of list) bounds.extend([bus.lon, bus.lat]);
      map.fitBounds(bounds, { padding: 50, maxZoom: 16 });
    },
  };
}
