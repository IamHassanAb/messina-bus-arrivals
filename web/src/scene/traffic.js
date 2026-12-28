// What moves along the road and on the water: stops, buses, the ferry, waves, and the sun.
import * as THREE from 'three';
import { coast, roadX } from './layout.js';

export function buildTraffic(kit, road) {
  const { M, rand, V, add, box, solid, path, segments, ring, line, moving } = kit;

  // stops, with a ring on the ground
  const rings = [];
  for (const z of [37, 24, 2, -20, -42, -66]) {
    const x = roadX(z) + 2.2;
    path([V(x, 0, z), V(x, 3, z)], M.ink);
    box(.18, 1, 1.3, [x, 3.3, z], { fill: M.sage, edge: M.ink });
    rings.push(moving(path(ring(1, .08), M.sageLine)));
    rings.at(-1).position.set(x, 0, z);
  }
  // a shelter at the stop the camera visits
  const sx = roadX(2) + 2.9;
  for (const z of [-2.6, -.4]) path([V(sx + .5, 0, z), V(sx + .5, 2.2, z)], M.ink);
  box(1.3, .12, 2.6, [sx, 2.26, -1.5], { fill: M.card });

  // ---------- buses ----------
  function label(text, colour) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 80;
    const g = c.getContext('2d');
    g.fillStyle = colour; g.strokeStyle = '#fff'; g.lineWidth = 6;
    g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, 116, 68, 34); else g.rect(6, 6, 116, 68); // older Safari
    g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '700 42px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 43);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false }));
    sprite.scale.set(2.4, 1.5, 1);
    return sprite;
  }
  function bus(number, colour, start) {
    const g = new THREE.Group();
    box(1.7, 1.7, 4.4, [0, 1.3, 0], { fill: M.warm, parent: g });
    box(1.5, .2, 2.4, [0, 2.26, -.3], { fill: M.card, parent: g });
    for (const side of [-.87, .87]) for (const k of [-1.55, -.55, .45, 1.45]) box(.02, .65, .75, [side, 1.6, k], { fill: M.fill, parent: g });
    box(1.4, .8, .02, [0, 1.55, 2.22], { fill: M.fill, parent: g });
    for (const x of [-.85, .85]) for (const z of [-1.35, 1.35]) solid(new THREE.CylinderGeometry(.42, .42, .25, 12).rotateZ(Math.PI / 2), { at: [x, .42, z], fill: M.card, parent: g });
    const tag = label(number, colour); tag.position.y = 3.7; g.add(tag);
    moving(add(g));
    return { g, u: start };
  }
  // u runs along the road from south (0) to north (1)
  const uAt = (z) => (80 - z) / 189;
  const buses = [bus('1', '#c62828', uAt(17)), bus('24', '#4527a0', uAt(52)), bus('1', '#c62828', uAt(-30)), bus('27', '#00695c', uAt(-70))];
  const placeBus = (b) => {
    const p = road.getPointAt(b.u), t = road.getTangentAt(b.u);
    const right = V(-t.z, 0, t.x).multiplyScalar(.72);
    b.g.position.set(p.x + right.x, 0, p.z + right.z);
    b.g.rotation.y = Math.atan2(t.x, t.z);
  };

  // ---------- the ferry and the waves ----------
  const ferry = moving(add(new THREE.Group()));
  const hull = new THREE.Shape();
  [[-5, -1.8], [3.4, -1.8], [6, 0], [3.4, 1.8], [-5, 1.8]].forEach(([x, y], i) => (i ? hull.lineTo(x, y) : hull.moveTo(x, y)));
  solid(new THREE.ExtrudeGeometry(hull, { depth: 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2), { edge: M.sageLine, parent: ferry });
  box(6, 1.3, 2.6, [-1, 2.15, 0], { edge: M.sageLine, parent: ferry });
  box(2.6, 1, 2, [0, 3.3, 0], { edge: M.sageLine, parent: ferry });
  box(.9, 1.6, .9, [-2.6, 3.6, 0], { fill: M.warm, edge: M.ink, parent: ferry });
  for (let k = 0; k < 8; k++) box(.02, .4, .02, [-3.6 + k * .75, 2.2, 1.31], { edge: M.ink, parent: ferry });
  segments([V(-5.4, .1, -1.6), V(-10, .1, -2.8), V(-5.4, .1, 1.6), V(-10, .1, 2.8), V(-6, .1, 0), V(-12, .1, 0)], M.soft, ferry);

  const waves = [];
  for (let i = 0; i < 520; i++) {
    const z = 90 - rand() * 260, x = coast(Math.max(z, -109)) + 2 + rand() * (51 - coast(Math.max(z, -109))), length = 1 + rand() * 2.6;
    if (x > coast(27) - 2 && x < coast(27) + 24 && z > 9 && z < 35) continue;
    waves.push(V(x, -.3, z), V(x + length, -.3, z));
  }
  const sea = moving(segments(waves, M.soft));
  const sun = add(new THREE.Group()); sun.position.set(58, 26, -200);
  const sunLine = line('--warm'); sunLine.fog = false;
  for (const r of [9, 7]) path(ring(r, 0, 60).map((p) => V(p.x, p.z, 0)), sunLine, sun);

  return { rings, buses, placeBus, ferry, sea };
}
