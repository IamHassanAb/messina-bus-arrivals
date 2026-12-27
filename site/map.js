// The stop map. Loaded after the arrivals, and the page works without it.
// MapLibre GL JS with OpenFreeMap tiles (decision 024).

const LIBRARY = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/';
// Pinned: the browser refuses the files if they change.
const SCRIPT_HASH = 'sha256-6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=';
const STYLE_HASH = 'sha256-qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=';
const TILE_STYLES = 'https://tiles.openfreemap.org/styles/';

const CENTRE = [15.5545, 38.1875]; // central Messina, [lon, lat]
export const DOTS_ZOOM = 13; // below this, no stops
export const STOPS_ZOOM = 15; // from here, stops can be tapped
const TAP_PIXELS = 22; // half of a 44 px finger target

function loadElement(tag, attributes) {
  return new Promise((resolve, reject) => {
    const node = Object.assign(document.createElement(tag), attributes);
    node.onload = resolve;
    node.onerror = () => reject(new Error(`could not load ${node.src || node.href}`));
    document.head.append(node);
  });
}

/** The background style, or a blank one so the stops still show without tiles. */
async function backgroundStyle(dark) {
  try {
    const response = await fetch(TILE_STYLES + (dark ? 'dark' : 'liberty'), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    const colour = dark ? '#1b1b1b' : '#eeeeee';
    return { version: 8, sources: {}, layers: [{ id: 'blank', type: 'background', paint: { 'background-color': colour } }] };
  }
}

const points = (items) => ({
  type: 'FeatureCollection',
  features: items.map(({ lon, lat, ...properties }) => ({
    type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lon, lat] },
  })),
});

const circle = (id, source, paint, zooms = {}) => ({ id, type: 'circle', source, paint, ...zooms });

/**
 * `onTap` gets the places under a finger, nearest first (more than one only if they
 * can't be told apart). `onZoom` is told whether stops are hidden.
 * Rejects if the library or WebGL is unavailable.
 */
export async function createStopMap(container, places, { start, onTap, onZoom }) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const [, , style] = await Promise.all([
    loadElement('link', { rel: 'stylesheet', href: `${LIBRARY}maplibre-gl.css`, integrity: STYLE_HASH, crossOrigin: 'anonymous' }),
    loadElement('script', { src: `${LIBRARY}maplibre-gl.js`, integrity: SCRIPT_HASH, crossOrigin: 'anonymous' }),
    backgroundStyle(dark),
  ]);

  const { maplibregl } = window;
  const map = new maplibregl.Map({
    container,
    style,
    center: start ? [start.lon, start.lat] : CENTRE,
    zoom: STOPS_ZOOM,
    maxZoom: 19,
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  await new Promise((resolve) => map.once('style.load', resolve));

  map.addSource('places', {
    type: 'geojson',
    data: points(places.map(({ lon, lat, ids }, index) => ({ lon, lat, index, pair: ids.length > 1 }))),
  });
  map.addSource('selected', { type: 'geojson', data: points(start ? [start] : []) });
  map.addSource('user', { type: 'geojson', data: points([]) });

  const blue = dark ? '#64b5f6' : '#1565c0';
  const ring = dark ? '#000000' : '#ffffff';
  map.addLayer(circle('dots', 'places', { 'circle-radius': 3, 'circle-color': blue },
    { minzoom: DOTS_ZOOM, maxzoom: STOPS_ZOOM }));
  map.addLayer(circle('stops', 'places', {
    'circle-radius': ['case', ['get', 'pair'], 10, 8],
    'circle-color': blue,
    'circle-stroke-color': ring,
    'circle-stroke-width': ['case', ['get', 'pair'], 4, 2],
  }, { minzoom: STOPS_ZOOM }));
  map.addLayer(circle('selected', 'selected', {
    'circle-radius': 12, 'circle-color': '#e65100', 'circle-stroke-color': ring, 'circle-stroke-width': 3,
  }));
  map.addLayer(circle('user', 'user', {
    'circle-radius': 8, 'circle-color': '#00a152', 'circle-stroke-color': ring, 'circle-stroke-width': 3,
  }));

  const zoomChanged = () => onZoom(map.getZoom() < DOTS_ZOOM);
  map.on('zoomend', zoomChanged);
  zoomChanged();

  map.on('click', ({ point, lngLat, originalEvent }) => {
    if (originalEvent.target.closest?.('.bus')) return; // a bus was tapped, not a stop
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
  map.on('mouseenter', 'stops', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'stops', () => { map.getCanvas().style.cursor = ''; });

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

  return {
    select(place) {
      map.getSource('selected').setData(points([{ lon: place.lon, lat: place.lat }]));
      map.easeTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), STOPS_ZOOM) });
    },
    showUser(lat, lon) {
      map.getSource('user').setData(points([{ lon, lat }]));
      map.easeTo({ center: [lon, lat], zoom: STOPS_ZOOM });
    },
    resize() { map.resize(); },
    showBuses,
    fit(place, list) {
      const bounds = new maplibregl.LngLatBounds([place.lon, place.lat], [place.lon, place.lat]);
      for (const bus of list) bounds.extend([bus.lon, bus.lat]);
      map.fitBounds(bounds, { padding: 50, maxZoom: 16 });
    },
  };
}
