// The Duomo with its bell tower and fountain, the university, the Madonnina, the pylons and the lighthouse.
import * as THREE from 'three';
import { campus, church, coast, column, tower } from './layout.js';

export function buildLandmarks(kit) {
  const { M, V, P, add, box, solid, path, segments, ring, ribbon, face, curve, arch, circle, cutout, strut, moving, moving3d, redraws, token } = kit;

  // ---------- the Duomo, its bell tower and the fountain ----------
  {
    const { x, z } = church;
    box(5.6, 5, 9, [x, 2.5, z]);
    const gable = new THREE.Shape([[-2.8, 0], [2.8, 0], [0, 2.3]].map(([a, b]) => new THREE.Vector2(a, b)));
    solid(new THREE.ExtrudeGeometry(gable, { depth: 9, bevelEnabled: false }).translate(0, 0, -4.5), { at: [x, 5, z] });
    box(1.5, 3, 8, [x + 3.55, 1.5, z - .4]);
    const front = face(x, 0, z + 4.53);
    for (let y = .7; y < 5; y += .7) segments([P(-2.8, y), P(2.8, y)], M.faint, front);
    for (const [at, w, h] of [[0, 1.7, 3.3], [-1.85, 1, 2.1], [1.85, 1, 2.1]]) {
      arch(front, at, 0, w, h, M.ink, true); arch(front, at, 0, w * .66, h * .82, M.warmLine, true);
    }
    for (const r of [.85, .62, .2]) circle(front, 0, 5, r, r === .62 ? M.warmLine : M.ink);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; segments([P(Math.cos(a) * .2, 5 + Math.sin(a) * .2), P(Math.cos(a) * .62, 5 + Math.sin(a) * .62)], M.warmLine, front); }

    const t = tower;
    box(3.4, 15, 3.4, [t.x, 7.5, t.z]);
    for (const y of [3.6, 7.4, 11.2, 15]) box(3.9, .28, 3.9, [t.x, y, t.z]);
    solid(new THREE.ConeGeometry(2.1, 5.4, 4).rotateY(Math.PI / 4), { at: [t.x, 17.8, t.z], angle: 1 });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid(new THREE.ConeGeometry(.34, 2.3, 4).rotateY(Math.PI / 4), { at: [t.x + a * 1.55, 16.25, t.z + b * 1.55], angle: 1 });
    segments([V(t.x, 20.4, t.z), V(t.x, 21.8, t.z), V(t.x - .4, 21.3, t.z), V(t.x + .4, 21.3, t.z)], M.warmLine);
    const faces = [face(t.x, 0, t.z + 1.73), face(t.x + 1.73, 0, t.z, Math.PI / 2)];
    faces.forEach((f, n) => {
      // calendar dial below, astronomical dial above it
      for (const r of [1, .76, .18]) circle(f, 0, 1.9, r, M.ink);
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; segments([P(Math.cos(a) * .76, 1.9 + Math.sin(a) * .76), P(Math.cos(a) * 1, 1.9 + Math.sin(a) * 1)], M.soft, f); }
      for (const r of [1.45, 1.36, 1.02, .34]) circle(f, 0, 5.5, r, M.warmLine);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        segments([P(Math.cos(a) * .34, 5.5 + Math.sin(a) * .34), P(Math.cos(a) * 1.02, 5.5 + Math.sin(a) * 1.02)], M.soft, f);
        circle(f, Math.cos(a + .26) * 1.19, 5.5 + Math.sin(a + .26) * 1.19, .09, M.ink);
      }
      const hand = moving(add(new THREE.Group(), f)); hand.position.set(0, 5.5, .03);
      segments([P(0, -.3), P(0, 1.15)], M.ink, hand); circle(hand, 0, .85, .16, M.warmLine);
      moving3d.push((time) => { hand.rotation.z = -time * .35; });
      // two tall pointed windows with bells at the top
      for (const at of [-.72, .72]) { arch(f, at, 11.5, 1.15, 3.1, M.ink, true); arch(f, at, 11.5, .85, 2.8, M.soft, true); }
      if (n) for (const at of [-.72, .72]) {
        const bell = moving(add(new THREE.Group(), f)); bell.position.set(at, 13.6, .05);
        cutout(bell, [[-.1, 0], [.1, 0], [.22, -.5], [.38, -.75], [-.38, -.75], [-.22, -.5]], M.warm, M.ink);
        moving3d.push((time) => { bell.rotation.z = Math.sin(time * 2.2 + at * 3) * .3; });
      }
    });
    // the niche where two women ring the bell beside the rooster
    arch(faces[0], 0, 7.6, 2.8, 3.4, M.ink, true);
    for (const at of [-.78, .78]) {
      const woman = moving(add(new THREE.Group(), faces[0])); woman.position.set(at, 7.7, .06);
      cutout(woman, [[-.34, 0], [.34, 0], [.12, 1.15], [-.12, 1.15]], M.warm, M.ink);
      circle(woman, 0, 1.38, .2, M.warmLine);
      segments([P(0, 1), P(-at * .6, 1.5)], M.warmLine, woman);
      moving3d.push((time) => { woman.rotation.z = Math.sin(time * 2 + at) * .09; });
    }
    cutout(faces[0], [[-.3, 8.15], [-.45, 8.75], [-.2, 8.55], [.08, 8.62], [.14, 9.05], [.24, 8.95], [.38, 9.02], [.3, 8.8], [.26, 8.4], [.05, 8.15], [.05, 7.75], [-.05, 7.75], [-.05, 8.1]], M.warm, M.ink);
    // the lion that waves a flag
    const lion = add(new THREE.Group(), faces[0]); lion.position.set(-.15, 11.4, .12); lion.scale.setScalar(1.7);
    cutout(lion, [[-.25, 0], [-.1, 0], [0, .34], [.2, .48], [.55, .58], [.62, .72], [.3, .72], [.62, .92], [.58, 1.04], [.28, .96], [.42, 1.16], [.57, 1.25], [.4, 1.38], [.22, 1.44], [0, 1.3], [-.02, 1], [-.22, .74], [-.36, .46], [-.22, .3], [-.32, .1]], M.warm, M.ink);
    path([P(-.34, .46), P(-.56, .62), P(-.56, .95), P(-.38, 1.1), P(-.48, 1.28)], M.warmLine, lion);
    segments([P(.56, .6), P(.56, 2.1)], M.ink, lion);
    const flag = moving(add(new THREE.Group(), lion)); flag.position.set(.56, 2.1, 0);
    cutout(flag, [[0, 0], [.75, -.08], [.55, -.3], [.75, -.52], [0, -.46]], M.sage, M.ink);
    moving3d.push((time) => { flag.scale.x = 1 + Math.sin(time * 3) * .15; });

    // the tiered fountain in the square
    const f = V(x + 1.2, 0, z + 9);
    for (const [r1, r2, h, y] of [[2, 2.1, .5, .25], [.32, .45, 1.1, 1.05], [1.15, .65, .32, 1.75], [.18, .24, .8, 2.3], [.6, .3, .26, 2.8]]) solid(new THREE.CylinderGeometry(r1, r2, h, 8), { at: [f.x, y, f.z] });
    solid(new THREE.ConeGeometry(.24, 1, 6), { at: [f.x, 3.45, f.z], fill: M.card });
    path(ring(.16, 4.1, 12).map((p) => p.add(f)), M.ink);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, out = (r, y) => V(f.x + Math.cos(a) * r, y, f.z + Math.sin(a) * r);
      path(curve(out(1.1, 1.9), out(1.75, 2.3), out(1.85, .55)), M.sageLine);
    }
  }

  // ---------- the university's central campus ----------
  function palm(x, z, h) {
    const top = V(x + .35, h, z);
    path(curve(V(x, 0, z), V(x - .15, h * .55, z), top), M.ink);
    path(curve(V(x + .14, 0, z), V(x, h * .55, z), top), M.ink);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, tip = V(top.x + Math.cos(a) * 1.7, h - .55, z + Math.sin(a) * 1.7);
      path(curve(top, V(top.x + Math.cos(a) * .9, h + .85, z + Math.sin(a) * .9), tip), M.sageLine);
    }
  }
  {
    const { x, z } = campus, base = 1.2;
    box(17.6, base, 6.4, [x, base / 2, z + .9]);
    box(9, 6, 4, [x, base + 3, z], { fill: M.tint });
    for (const y of [base + 3.15, base + 6.05]) box(9.5, .24, 4.4, [x, y, z]);
    for (let k = -4.5; k <= 4.51; k += .45) segments([V(x + k, base + 6.17, z + 2.1), V(x + k, base + 6.65, z + 2.1)], M.ink);
    segments([V(x - 4.6, base + 6.65, z + 2.1), V(x + 4.6, base + 6.65, z + 2.1)], M.ink);
    box(2.2, 1.3, .3, [x, base + 6.8, z + 2], { fill: M.card });
    const crest = face(x, base + 6.85, z + 2.17);
    circle(crest, 0, 0, .52, M.warmLine); circle(crest, 0, 0, .41, M.ink);
    for (const [at, h] of [[-.18, .28], [0, .4], [.18, .28]]) path([P(at - .07, -.16), P(at - .07, h - .16), P(at + .07, h - .16), P(at + .07, -.16)], M.warmLine, crest);

    const front = face(x, base, z + 2.02);
    for (const at of [-3.3, -1.65, 0, 1.65, 3.3]) {
      arch(front, at, 0, 1.3, 2.85, M.ink); arch(front, at, 0, .98, 2.66, M.warmLine);
      segments([P(at, 0), P(at, 2.17), P(at - .49, 2.17), P(at + .49, 2.17)], M.soft, front);
    }
    for (const at of [-4.25, -2.48, -.82, .82, 2.48, 4.25]) segments([P(at - .09, 0), P(at - .09, 3), P(at + .09, 0), P(at + .09, 3)], M.soft, front);
    for (let at = -3.6; at <= 3.61; at += 1.2) {
      arch(front, at, 3.5, .72, 2.1, M.ink); arch(front, at, 3.5, .5, 1.96, M.soft);
      segments([P(at - .46, 3.45), P(at + .46, 3.45), P(at, 5.62), P(at, 5.82)], M.ink, front);
    }
    for (const side of [-1, 1]) {
      const wx = x + side * 6.4;
      box(3.6, 4.8, 4.4, [wx, base + 2.4, z + .7], { fill: M.tint });
      box(4, .24, 4.8, [wx, base + 4.85, z + .7]);
      const wing = face(wx, base, z + 2.92);
      for (const y of [.5, 2.05, 3.5]) for (const at of [-1.05, 0, 1.05]) {
        path([P(at - .28, y), P(at + .28, y), P(at + .28, y + .95), P(at - .28, y + .95), P(at - .28, y)], M.ink, wing);
        segments([P(at - .38, y + 1.06), P(at + .38, y + 1.06)], M.soft, wing);
      }
    }
    // the wide staircase and the garden below it
    const edge = z + 4.1;
    for (let i = 0; i < 6; i++) box(6 + i * .55, base - i * .2, .46, [x, (base - i * .2) / 2, edge + .23 + i * .46]);
    for (const side of [-1, 1]) {
      palm(x + side * 5.2, edge + 2.3, 4.6);
      for (const k of [0, 1]) solid(new THREE.CylinderGeometry(.85, .7, .8, 9), { at: [x + side * (6.6 + k * 1.5), 1.25, edge + 1.6 + k * 1.3], edge: M.sageLine, angle: 1 });
      for (const k of [0, 1]) path([V(x + side * (6.6 + k * 1.5), 0, edge + 1.6 + k * 1.3), V(x + side * (6.6 + k * 1.5), .85, edge + 1.6 + k * 1.3)], M.ink);
    }
  }

  // the sickle harbour and the Madonnina on its column
  const sickle = new THREE.CatmullRomCurve3([[0, 27], [8, 32], [16, 30], [20, 23], [18, 15], [13, 13]].map(([x, z]) => V(coast(27) + x, 0, z)));
  const quay = ribbon(sickle.getSpacedPoints(80), 2.6, .12, M.fill);
  path(quay.left, M.ink); path(quay.right, M.ink);
  // the fort at the tip, with its curved wall and the Latin blessing on it
  const mad = V(column.x, 0, column.z);
  const R = 3.3, H = 2.6;
  solid(new THREE.CylinderGeometry(R, R * 1.08, H, 36, 1, false, -Math.PI / 2, Math.PI), { at: [mad.x, H / 2, mad.z] });
  solid(new THREE.PlaneGeometry(R * 2.08, H), { at: [mad.x, H / 2, mad.z] });
  for (const [r, y] of [[R + .18, H + .02], [R + .18, H + .3]]) path(Array.from({ length: 25 }, (_, i) => V(mad.x - Math.cos(i / 24 * Math.PI) * r, y, mad.z + Math.sin(i / 24 * Math.PI) * r)), M.ink);
  for (let i = 0; i <= 24; i += 2) {
    const px = mad.x - Math.cos(i / 24 * Math.PI) * (R + .18), pz = mad.z + Math.sin(i / 24 * Math.PI) * (R + .18);
    segments([V(px, H, pz), V(px, H + .3, pz)], M.ink);
  }
  const words = document.createElement('canvas'); words.width = 1024; words.height = 210;
  const wordsTexture = new THREE.CanvasTexture(words); wordsTexture.colorSpace = THREE.SRGBColorSpace; wordsTexture.anisotropy = 4;
  const drawWords = () => {
    const g = words.getContext('2d');
    g.clearRect(0, 0, 1024, 210);
    g.fillStyle = token('--ink');
    g.font = '700 62px Fraunces, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('VOS ET IPSAM CIVITATEM', 512, 60, 780); g.fillText('BENEDICIMUS', 512, 148, 780);
    wordsTexture.needsUpdate = true;
  };
  redraws.push(drawWords);
  document.fonts.ready.then(drawWords);
  add(new THREE.Mesh(new THREE.CylinderGeometry(R * 1.1, R * 1.1, 1.8, 36, 1, true, -Math.PI * .43, Math.PI * .86),
    new THREE.MeshBasicMaterial({ map: wordsTexture, transparent: true }))).position.set(mad.x, H * .52, mad.z);

  // the column and the gilded figure that blesses the harbour
  solid(new THREE.CylinderGeometry(1.25, 1.55, 1.2, 8), { at: [mad.x, H + .6, mad.z] });
  solid(new THREE.CylinderGeometry(.5, .9, 10.4, 8), { at: [mad.x, H + 6.4, mad.z] });
  for (const [r, y] of [[.95, H + 2.4], [.78, H + 5.4], [.64, H + 8.6]]) solid(new THREE.CylinderGeometry(r, r, .22, 8), { at: [mad.x, y, mad.z] });
  solid(new THREE.CylinderGeometry(1, .55, .6, 8), { at: [mad.x, H + 11.9, mad.z] });
  solid(new THREE.SphereGeometry(.8, 10, 8), { at: [mad.x, H + 12.9, mad.z], edge: M.warmLine, angle: 1 });
  solid(new THREE.ConeGeometry(.78, 3, 9), { at: [mad.x, H + 15.1, mad.z], fill: M.warm, edge: M.ink });
  solid(new THREE.SphereGeometry(.36, 10, 8), { at: [mad.x, H + 16.65, mad.z], fill: M.warm, edge: M.ink, angle: 30 });
  path([V(mad.x + .25, H + 15.7, mad.z), V(mad.x + .95, H + 15.9, mad.z + .2), V(mad.x + 1.2, H + 16.75, mad.z + .2)], M.warmLine);
  path([V(mad.x - .25, H + 15.6, mad.z), V(mad.x - .8, H + 15.1, mad.z + .25)], M.warmLine);
  box(.42, .55, .06, [mad.x - .95, H + 15, mad.z + .28], { fill: M.card, edge: M.ink });
  for (const r of [.62, .5]) path(ring(r, H + 17.3, 24).map((p) => p.add(V(mad.x, 0, mad.z))), M.warmLine);
  const stars = moving(add(new THREE.Group())); stars.position.set(mad.x, H + 16.75, mad.z);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, c = V(Math.cos(a) * .95, Math.sin(a) * .95, 0);
    segments([V(c.x - .09, c.y, 0), V(c.x + .09, c.y, 0), V(c.x, c.y - .09, 0), V(c.x, c.y + .09, 0)], M.warmLine, stars);
  }
  moving3d.push((time) => { stars.rotation.z = time * .25; });

  // the two pylons of the Strait, banded like the real ones, and the cape's lighthouse
  function pylon(x, z, band, pale, lines, h = 30) {
    const at = (level, i) => { const s = 3.8 - 3 * level; return V(x + [-s, s, s, -s][i], level * h, z + [-s, -s, s, s][i]); };
    for (let k = 0; k < 8; k++) {
      const a = k / 8, b = (k + 1) / 8, braces = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        strut(at(a, i), at(b, i), .2 - k * .012, k % 2 ? pale : band, lines);
        braces.push(at(b, i), at(b, j), at(a, i), at(b, j), at(a, j), at(b, i));
      }
      segments(braces, k % 2 ? M.soft : lines);
    }
    const end = (side, out, up) => V(x + side * out, h + up, z);
    strut(end(-1, 6.2, 0), end(1, 6.2, 0), .16, band, lines);
    for (const side of [-1, 1]) {
      strut(end(side, 6.2, 0), end(side, 7.6, 2.8), .12, band, lines);
      segments([end(side, 7.6, 2.8), end(1, 0, 3.6), end(side, 6.2, 0), end(side, .8, -3), end(side, 6.2, 0), end(side, 6.2, -1.4)], lines);
    }
    segments([V(x, h, z), V(x, h + 3.6, z)], lines);
    const beacon = solid(new THREE.SphereGeometry(.45, 8, 6), { at: [x, h + 3.9, z], fill: M.warm, edge: lines, angle: 40 });
    moving(beacon);
    moving3d.push((time) => { beacon.visible = Math.sin(time * 3) > -.4; });
  }
  pylon(coast(-100) - 3.2, -100, M.warm, M.card, M.warmLine);
  pylon(63, -112, M.fill, M.fill, M.soft);
  {
    const x = coast(-88) - 1.2, z = -88;
    solid(new THREE.CylinderGeometry(.68, 1.05, 5.2, 12), { at: [x, 2.6, z] });
    for (const y of [1.5, 3.4]) solid(new THREE.CylinderGeometry(.99 - y * .07, 1.02 - y * .07, .7, 12), { at: [x, y, z], fill: M.warm });
    solid(new THREE.CylinderGeometry(1.05, 1.05, .18, 12), { at: [x, 5.3, z] });
    solid(new THREE.CylinderGeometry(.55, .55, .85, 8), { at: [x, 5.8, z], fill: M.card });
    solid(new THREE.ConeGeometry(.8, .8, 8), { at: [x, 6.65, z], fill: M.warm, angle: 30 });
    const beam = moving(add(new THREE.Group())); beam.position.set(x, 5.8, z);
    for (const way of [1, -1]) segments([V(0, 0, 0), V(way * 13, .9, 1.7), V(0, 0, 0), V(way * 13, -.9, -1.7), V(way * 13, .9, 1.7), V(way * 13, -.9, -1.7)], M.warmLine, beam);
    moving3d.push((time) => { beam.rotation.y = time * .6; });
  }
}
