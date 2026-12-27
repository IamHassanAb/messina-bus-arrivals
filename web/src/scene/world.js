// The land, the sea, the coast road, the streets of the city and the hills.
import * as THREE from 'three';
import { campus, church, coast, roadX } from './layout.js';

export function buildWorld(kit) {
  const { M, rand, V, add, box, solid, path, segments, ribbon } = kit;

  const zs = Array.from({ length: 91 }, (_, i) => 80 - i * 2.1); // 80 down to -109

  // water, then Sicily on top of it
  add(new THREE.Mesh(new THREE.PlaneGeometry(800, 800).rotateX(-Math.PI / 2), M.water)).position.y = -.35;
  const land = new THREE.Shape();
  land.moveTo(coast(zs[0]), -zs[0]);
  for (const z of zs) land.lineTo(coast(z), -z);
  land.lineTo(-140, -zs.at(-1)); land.lineTo(-140, -zs[0]);
  add(new THREE.Mesh(new THREE.ShapeGeometry(land).rotateX(-Math.PI / 2), M.fill));
  path(zs.map((z) => V(coast(z), .03, z)), M.ink);
  path(zs.map((z) => V(coast(z) + .9, -.3, z)), M.soft);
  path(zs.map((z) => V(coast(z) - 1.1, .03, z)), M.faint);

  // the road and the route painted on it
  for (const side of [-1.5, 1.5]) path(zs.map((z) => V(roadX(z) + side, .04, z)), M.ink);
  const road = new THREE.CatmullRomCurve3(zs.map((z) => V(roadX(z), 0, z)));
  ribbon(road.getSpacedPoints(300), .34, .06, M.warm);

  // ---------- the city ----------
  const windows = [];
  const win = (x, y, z, alongZ) => {
    const c = alongZ ? [[0, 0, -.22], [0, 0, .22], [0, .55, .22], [0, .55, -.22]] : [[-.22, 0, 0], [.22, 0, 0], [.22, .55, 0], [-.22, .55, 0]];
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; windows.push(V(x + p[0], y + p[1], z + p[2]), V(x + q[0], y + q[1], z + q[2])); });
  };
  const taken = (x, z) => (x > church.x - 9.5 && x < church.x + 6.5 && z > church.z - 8 && z < church.z + 13)
    || (x > campus.x - 11 && x < campus.x + 11 && z > campus.z - 6 && z < campus.z + 16);
  for (let z = 68; z > -78; z -= 5.4) {
    for (let col = 0; col < 4; col++) {
      const w = 3 + rand() * 1.6, d = 3 + rand() * 1.4;
      const x = roadX(z) - 4.6 - col * 6 - rand() * 1.2;
      const tall = z > -12 && z < 40 ? 1.5 : 0;
      const h = 2 + rand() * 3.2 + tall - (z < -45 ? .8 : 0);
      if (rand() < (z < -45 ? .45 : .12) || taken(x, z)) continue;
      box(w, h, d, [x, h / 2, z], { edge: col > 1 ? M.soft : M.ink });
      if (rand() < .45) {
        const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w, 1.1, d);
        solid(roof, { at: [x, h + .55, z], edge: col > 1 ? M.soft : M.ink, angle: 1 });
      }
      if (col < 2) {
        for (let y = .5; y < h - .7; y += 1.15) {
          for (let k = -d / 2 + .7; k < d / 2 - .4; k += 1) win(x + w / 2 + .02, y, z + k, true);
          for (let k = -w / 2 + .7; k < w / 2 - .4; k += 1) win(x + k, y, z + d / 2 + .02, false);
        }
      }
    }
  }
  segments(windows, M.soft);

  // trees between road and sea
  for (let z = 62; z > -86; z -= 4.3) {
    if (rand() < .3) continue;
    const x = roadX(z) - 2.4;
    path([V(x, 0, z), V(x, 1.3, z)], M.ink);
    solid(new THREE.IcosahedronGeometry(.75 + rand() * .3, 0), { at: [x, 1.9, z], edge: M.sageLine, angle: 1 });
  }

  // ridges: Peloritani behind the city, Aspromonte across the water
  function ridge(x, height, rough, edge, phase, to = -200) {
    const crest = [], vertices = [], index = [];
    for (let z = 110; z >= to; z -= 3) {
      const wave = Math.sin(z * .055 + phase) * .55 + Math.sin(z * .14 + phase * 2) * .3 + Math.sin(z * .37 + phase * 3) * .12;
      const y = Math.max(.3, height + wave * rough), at = x + Math.sin(z * .09 + phase) * 3;
      const i = crest.push(V(at, y, z)) - 1;
      vertices.push(at, -.4, z, at, y, z);
      if (i) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(index);
    add(new THREE.Mesh(g, M.fill));
    path(crest, edge);
    const slopes = [];
    for (let i = 2; i < crest.length - 2; i += 4) slopes.push(crest[i], V(crest[i].x + 1.5 + rand() * 2, crest[i].y * (.35 + rand() * .3), crest[i].z - 3 - rand() * 4));
    segments(slopes, M.faint);
  }
  ridge(-38, 6, 4, M.soft, 1, -96);
  ridge(-52, 11, 6, M.soft, 4, -130);
  ridge(-70, 18, 8, M.faint, 2);
  const calabria = [];
  for (let z = 80; z >= -220; z -= 4) calabria.push(V(59 + Math.sin(z * .06) * 3.5 + Math.max(0, -z - 110) * -.16, .02, z));
  const shore = new THREE.Shape();
  shore.moveTo(calabria[0].x, -calabria[0].z);
  for (const p of calabria) shore.lineTo(p.x, -p.z);
  shore.lineTo(220, -calabria.at(-1).z); shore.lineTo(220, -calabria[0].z);
  add(new THREE.Mesh(new THREE.ShapeGeometry(shore).rotateX(-Math.PI / 2), M.fill)).position.y = -.05;
  path(calabria, M.soft);
  ridge(76, 6, 4, M.soft, 5);
  ridge(92, 12, 6, M.soft, 3);
  ridge(116, 19, 9, M.faint, 6);
  for (let z = 36; z > -130; z -= 3.4) if (rand() < .65) box(1.6, 1 + rand() * 1.8, 1.8, [62.5 + rand() * 8, 1, z], { edge: M.soft });

  return { road };
}
