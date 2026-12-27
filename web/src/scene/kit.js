// The tools every drawing is made with: flat fills and ink lines that follow the theme's colours.
import * as THREE from 'three';

export function createKit(scene) {
  const tokens = [];
  const redraws = []; // drawings on a canvas, redone when the colours change
  const moving3d = []; // small things that move: each gets the time
  const movers = new Set(); // what must stay a separate object because it moves

  const mesh = (token) => {
    const material = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide });
    tokens.push([material, token]);
    return material;
  };
  const line = (token) => {
    const material = new THREE.LineBasicMaterial();
    tokens.push([material, token]);
    return material;
  };
  const M = {
    fill: mesh('--bg'), card: mesh('--card'), water: mesh('--water'), warm: mesh('--warm-solid'), sage: mesh('--sage'), tint: mesh('tint'),
    ink: line('--ink'), soft: line('--soft'), faint: line('--line'), warmLine: line('--warm'), sageLine: line('--sage'),
  };

  // The tokens are CSS colours, some written as light-dark(), so the browser works each one out.
  const probe = document.createElement('i');
  probe.hidden = true;
  const token = (name) => {
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  };

  function paint() {
    const colour = (name) => new THREE.Color().setStyle(token(name));
    for (const [material, name] of tokens) {
      material.color.copy(name === 'tint' ? colour('--bg').lerp(colour('--warm-solid'), .3) : colour(name));
    }
    redraws.forEach((draw) => draw());
    scene.background.copy(colour('--bg'));
    scene.fog?.color.copy(scene.background);
  }

  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const P = (x, y) => V(x, y, 0);
  const add = (object, parent = scene) => { parent.add(object); return object; };
  const moving = (object) => { movers.add(object); return object; };

  /** A dashed line: a way something travels. */
  function dashed(points, token, dashSize, gapSize) {
    const material = new THREE.LineDashedMaterial({ dashSize, gapSize });
    tokens.push([material, token]);
    // It keeps its own object, because joining would lose where each dash starts.
    moving(path(points, material)).computeLineDistances();
  }

  function solid(geometry, { fill = M.fill, edge = M.ink, angle = 25, at, parent = scene } = {}) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, fill), new THREE.LineSegments(new THREE.EdgesGeometry(geometry, angle), edge));
    if (at) group.position.set(...at);
    return add(group, parent);
  }
  const box = (w, h, d, at, options) => solid(new THREE.BoxGeometry(w, h, d), { at, ...options });
  const path = (points, material, parent) => add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material), parent);
  const segments = (points, material, parent) => add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material), parent);
  const ring = (r, y, n = 40) => Array.from({ length: n + 1 }, (_, i) => V(Math.cos(i / n * Math.PI * 2) * r, y, Math.sin(i / n * Math.PI * 2) * r));

  /** A flat strip along a line of points; returns its two edges. */
  function ribbon(points, width, y, material) {
    const vertices = [], index = [], left = [], right = [];
    points.forEach((p, i) => {
      const next = points[Math.min(i + 1, points.length - 1)], prev = points[Math.max(i - 1, 0)];
      const n = V(-(next.z - prev.z), 0, next.x - prev.x).normalize().multiplyScalar(width / 2);
      left.push(V(p.x + n.x, y, p.z + n.z)); right.push(V(p.x - n.x, y, p.z - n.z));
      vertices.push(p.x + n.x, y, p.z + n.z, p.x - n.x, y, p.z - n.z);
      if (i) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(index);
    add(new THREE.Mesh(geometry, material));
    return { left, right };
  }

  // ---------- drawing on a wall ----------
  function face(x, y, z, turn = 0) { const g = add(new THREE.Group()); g.position.set(x, y, z); g.rotation.y = turn; return g; }
  const curve = (a, b, c, n = 8) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);
  function arch(g, x, y, w, h, material, pointed) {
    const r = w / 2, spring = y + h - r * (pointed ? 1.3 : 1), apex = P(x, y + h);
    const top = pointed
      ? [...curve(P(x - r, spring), P(x - r, spring + r), apex), ...curve(apex, P(x + r, spring + r), P(x + r, spring))]
      : Array.from({ length: 13 }, (_, i) => P(x - Math.cos(i / 12 * Math.PI) * r, spring + Math.sin(i / 12 * Math.PI) * r));
    path([P(x - r, y), ...top, P(x + r, y)], material, g);
  }
  const circle = (g, x, y, r, material) => path(ring(r, 0).map((p) => P(x + p.x, y + p.z)), material, g);
  function cutout(g, points, fill, edge) {
    add(new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))), fill), g);
    path([...points, points[0]].map(([x, y]) => P(x, y)), edge, g);
  }
  function strut(a, b, r, fill, edge) {
    const along = b.clone().sub(a);
    const g = solid(new THREE.CylinderGeometry(r, r, along.length(), 6), { fill, edge, angle: 40 });
    g.position.copy(a).add(b).multiplyScalar(.5);
    g.quaternion.setFromUnitVectors(V(0, 1, 0), along.normalize());
    return g;
  }

  return {
    M, paint, token, line, rand, V, P, add, moving, movers, moving3d, redraws,
    solid, box, path, segments, ring, ribbon, face, curve, arch, circle, cutout, strut, dashed,
  };
}
