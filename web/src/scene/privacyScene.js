// Privacy: a model of what leaves your device. A laptop and a phone exchange data with BusOne,
// OpenFreeMap and the site host; your position stays under a dome. It may show only what the
// app really does: a change to what the app calls or sends changes this drawing too.
import * as THREE from 'three';
import { bake } from './bake.js';
import { fixedView } from './fixedView.js';
import { createKit } from './kit.js';

// where the three services stand: a bus, a folded map, a stack of servers
const BUS = [3.2, -11], SHEET = [10.4, .8], HOST = [7.6, 8];

function devices({ M, V, box, path, segments }) {
  const screen = (x, y, z, w, h) => {
    const P = (a, b) => V(x + a * w, y + b * h, z);
    path([P(-.5, -.5), P(.5, -.5), P(.5, .5), P(-.5, .5), P(-.5, -.5)], M.soft);
    path([P(-.4, -.35), P(-.15, -.05), P(.1, 0), P(.2, .28), P(.4, .38)], M.warmLine);
    for (const [a, b] of [[-.4, -.35], [.1, 0], [.4, .38]]) box(.22, .22, .04, [x + a * w, y + b * h, z], { fill: M.sage });
  };
  // the laptop, then the phone in front of it to the left
  box(6.4, .25, 4, [-5.6, .12, .6], { fill: M.card });
  for (let k = 0; k < 4; k++) segments([V(-8.2, .27, -.4 + k * .55), V(-3, .27, -.4 + k * .55)], M.soft);
  box(6.4, 4.2, .18, [-5.6, 2.35, -1.45], { fill: M.card });
  screen(-5.6, 2.35, -1.33, 5.6, 3.4);
  box(2.9, 5.4, .35, [-10.4, 2.8, 3], { fill: M.card });
  screen(-10.4, 2.9, 3.2, 2.3, 4.2);
}

// The location pin stays under its own dome, with no line leaving it.
function position({ M, V, add, solid, path, ring, moving, moving3d }) {
  const pin = moving(add(new THREE.Group()));
  solid(new THREE.SphereGeometry(.6, 10, 8), { at: [0, .75, 0], fill: M.warm, edge: M.ink, angle: 30, parent: pin });
  solid(new THREE.ConeGeometry(.5, 1.1, 10).rotateX(Math.PI), { at: [0, -.15, 0], fill: M.warm, edge: M.ink, parent: pin });
  moving3d.push((time) => { pin.position.set(-10.4, 7 + Math.sin(time * 2) * .12, 3); });
  const dome = new THREE.EdgesGeometry(new THREE.SphereGeometry(1.8, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 1);
  add(new THREE.LineSegments(dome, M.sageLine)).position.set(-10.4, 6.1, 3);
  path(ring(1.8, 6.1).map((p) => p.add(V(-10.4, 0, 3))), M.sageLine);
}

function services({ M, V, add, box, solid, segments }) {
  box(3.8, 2, 2, [BUS[0], 1.35, BUS[1]]);
  box(3.82, .75, 2.02, [BUS[0], 1.75, BUS[1]], { fill: M.fill });
  box(3.82, .25, 2.02, [BUS[0], .85, BUS[1]], { fill: M.warm });
  for (const k of [-1.2, 1.2]) solid(new THREE.CylinderGeometry(.42, .42, 2.3, 14).rotateX(Math.PI / 2), { at: [BUS[0] + k, .42, BUS[1]], fill: M.card });
  for (const k of [-1, 0, 1]) {
    const panel = add(new THREE.Group());
    panel.position.set(SHEET[0] + k * 1.3, 1.6, SHEET[1] + (k ? -.28 : .28));
    panel.rotation.y = k ? -k * .4 : 0;
    box(1.34, 3, .08, [0, 0, 0], { fill: M.card, parent: panel });
    segments([V(-.66, .5 + k * .3, .06), V(.66, -.2 - k * .3, .06), V(-.2, 1.5, .06), V(.25, -1.5, .06), V(-.66, -.9, .06), V(.66, -.6, .06)], M.sageLine, panel);
  }
  for (let k = 0; k < 3; k++) {
    box(3.2, .85, 2.2, [HOST[0], .5 + k * 1.05, HOST[1]]);
    for (const a of [-1.1, -.7]) box(.2, .2, .04, [HOST[0] + a, .5 + k * 1.05, HOST[1] + 1.12], { fill: M.sage });
    segments([V(HOST[0] - .2, .5 + k * 1.05, HOST[1] + 1.12), V(HOST[0] + 1.2, .5 + k * 1.05, HOST[1] + 1.12)], M.soft);
  }
}

// The connection held open to BusOne: a steady line, along which word of new positions comes.
function notices({ M, V, box, path, moving, moving3d }) {
  const from = V(-2.2, 2.6, -1.6), to = V(BUS[0] - 2.3, 1.8, BUS[1] - 1.1);
  const line = new THREE.QuadraticBezierCurve3(from, V((from.x + to.x) / 2, 4.6, (from.z + to.z) / 2), to);
  path(line.getPoints(40), M.sageLine);
  const word = moving(box(.3, .3, .3, [0, 0, 0], { fill: M.sage }));
  moving3d.push((time) => { word.position.copy(line.getPoint(1 - ((time * .5) % 1))); });
}

// What goes out, and what comes back.
function traffic({ M, V, box, moving, moving3d, dashed }) {
  [[BUS, 2.6], [SHEET, 2.4], [HOST, 3.4]].forEach(([[x, z], y], n) => {
    const from = V(-2.2, 2.6, -.4), to = V(x - 2.3, y * .7, z);
    const route = new THREE.QuadraticBezierCurve3(from, V((from.x + to.x) / 2, 7, (from.z + to.z) / 2), to);
    dashed(route.getPoints(40), '--warm', .45, .4);
    for (const way of [1, -1]) {
      const packet = moving(box(.5, .5, .5, [0, 0, 0], { fill: way > 0 ? M.warm : M.sage }));
      moving3d.push((time) => {
        const u = (time * .22 + n * .31 + (way > 0 ? 0 : .5)) % 1;
        packet.position.copy(route.getPoint(way > 0 ? u : 1 - u));
        packet.rotation.set(time, time * 1.3, 0);
      });
    }
  });
}

export function create(canvas, layer, { moving }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const kit = createKit(scene);
  for (const build of [devices, position, services, traffic, notices]) build(kit);
  bake(scene, kit.movers);

  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  return fixedView(canvas, layer, {
    scene,
    kit,
    animate: (time) => { for (const move of kit.moving3d) move(time); },
    moving,
    from: [0, 22, 27],
    to: [-.4, 1.4, .6],
    names: [
      ['BusOne: live times', at(BUS[0], 2.8, BUS[1]), 'BusOne'],
      ['OpenFreeMap: roughly where you look', at(SHEET[0], 3.4, SHEET[1]), 'OpenFreeMap'],
      ['Site host: the page', at(HOST[0], 3.6, HOST[1]), 'Site host'],
      ['GPS position: not sent', at(-10.4, 8.4, 3), 'GPS: not sent'],
    ],
  });
}
