// The Home page's drawing of the Strait: the camera moves to a new view as each section of the page arrives.
// Loaded after the page's words, and only where the browser can draw it.
import * as THREE from 'three';
import { bake } from './bake.js';
import { createKit } from './kit.js';
import { buildLandmarks } from './landmarks.js';
import { campus, coast, column, roadX, tower } from './layout.js';
import { buildTraffic } from './traffic.js';
import { buildWorld } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// One view for each section, in the page's order.
const SHOTS = [
  { from: [20, 28, 78], to: [28, 4, -10], tall: { from: [12, 34, 90], to: [3, 5, -8] } }, // the Strait from the south
  { from: [roadX(2) + 18, 9, 25], to: [roadX(2) - 1, 2, -2] }, // a stop on the coast road
  { from: [8, 70, 40], to: [-6, 0, -2] }, // from above, like a map
  { from: [tower.x + 17, 13, tower.z + 26], to: [tower.x + 2, 10.4, tower.z], // the bell tower
    tall: { from: [tower.x + 22, 17, tower.z + 40], to: [tower.x + 1, 10.4, tower.z] } },
  { from: [campus.x + 12, 12, campus.z + 26], to: [campus.x, 3.6, campus.z + 2], // the university
    tall: { from: [campus.x + 12, 18, campus.z + 42], to: [campus.x, 3.6, campus.z + 2] } },
  { from: [44, 17, -52], to: [6, 14, -104] }, // up to Torre Faro
  { from: [30, 60, 96], to: [18, 0, -26] }, // the whole Strait
];

const NAMES = [
  ['Madonnina', V(column.x, 21, column.z)],
  ['Duomo bell tower', V(tower.x, 23, tower.z)],
  ['University of Messina', V(campus.x, 10, campus.z)],
  ['Torre Faro', V(coast(-100) - 3.2, 23, -100)],
  ['Calabria', V(68, 8, -55)],
];

/**
 * @param canvas fills the window, behind the page
 * @param labels an element over the canvas for the place names
 * @param sections () => the page's sections, one for each view
 * @param covered () => elements a place name must not sit on
 */
export function createHomeScene(canvas, labels, { sections, covered, moving = true }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0, 100, 290);
  scene.background = new THREE.Color();
  const camera = new THREE.PerspectiveCamera(40, 1, .5, 700);

  const kit = createKit(scene);
  const { road } = buildWorld(kit);
  buildLandmarks(kit);
  const { rings, buses, placeBus, ferry, sea } = buildTraffic(kit, road);
  bake(scene, kit.movers);

  const names = NAMES.map(([text, at]) => {
    const element = labels.appendChild(document.createElement('span'));
    element.textContent = text;
    element.hidden = true;
    return { element, at };
  });

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const eye = V(...SHOTS[0].from), target = V(...SHOTS[0].to);
  const wanted = { from: eye.clone(), to: target.clone() };
  const projected = V(0, 0, 0);
  let past = 0; // 0 at the first section, 1 from the second on
  let time = 0;
  let last = performance.now();
  let request = 0;
  let dirty = true; // something changed since the last drawing

  const narrow = () => canvas.clientWidth <= 720 || canvas.clientHeight > canvas.clientWidth;

  // A tall screen is narrow, so some views stand further back.
  const shot = (i) => (narrow() && SHOTS[i].tall) || SHOTS[i];

  /** Where the camera should be for how far the page is scrolled. */
  function aim() {
    const mid = innerHeight / 2;
    const centres = sections().map((s) => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; });
    const count = Math.min(centres.length, SHOTS.length);
    let i = 0;
    while (i < count - 2 && centres[i + 1] < mid) i++;
    let f = THREE.MathUtils.clamp((mid - centres[i]) / (centres[i + 1] - centres[i] || 1), 0, 1);
    f = f * f * (3 - 2 * f);
    past = i ? 1 : f;
    wanted.from.set(...shot(i).from).lerp(V(...shot(i + 1).from), f);
    wanted.to.set(...shot(i).to).lerp(V(...shot(i + 1).to), f);
  }

  // Keep the drawing clear of the words: to the right on a wide screen; on a phone down, then up.
  function frameScene() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    camera.aspect = w / h;
    camera.fov = narrow() ? (w / h > .65 ? 48 : 56) : 40;
    camera.setViewOffset(w, h, narrow() ? 0 : -w * .17, narrow() ? h * (-.17 + .39 * past) : 0, w, h);
  }

  function size() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    changed();
  }

  function placeNames() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const blocked = covered().map((element) => element.getBoundingClientRect());
    for (const { element, at } of names) {
      projected.copy(at).project(camera);
      const x = (projected.x + 1) / 2 * width, y = (1 - projected.y) / 2 * height;
      element.hidden = projected.z > 1 || x < 60 || x > width - 60 || y < 80 || y > height - 8
        || blocked.some((r) => x + 60 > r.left && x - 60 < r.right && y > r.top && y - 34 < r.bottom);
      element.style.left = `${x}px`;
      element.style.top = `${y - 12}px`;
    }
  }

  const schedule = () => { request = requestAnimationFrame(frame); };

  /** Something changed, so draw again; restarts the loop if it had stopped. */
  function changed() {
    dirty = true;
    if (request || document.hidden) return;
    last = performance.now();
    schedule();
  }

  function frame(now) {
    request = 0;
    const dt = Math.min((now - last) / 1000, .05);
    last = now;

    aim();
    const ease = still.matches ? 1 : 1 - Math.pow(.002, dt);
    const gliding = eye.distanceToSquared(wanted.from) + target.distanceToSquared(wanted.to) > .001;
    // Paused and arrived: the picture cannot change, so the loop stops to save the battery.
    if (!moving && !gliding && !dirty) return;
    dirty = false;

    if (moving) time += dt;
    for (const bus of buses) {
      if (moving) bus.u = (bus.u + dt * .012) % 1;
      placeBus(bus);
    }
    ferry.position.set(32 + Math.sin(time * .09) * 14, -.35 + Math.sin(time * 1.3) * .06, -16);
    ferry.rotation.y = Math.cos(time * .09) >= 0 ? 0 : Math.PI;
    sea.position.x = Math.sin(time * .5) * .7;
    for (const move of kit.moving3d) move(time);
    rings.forEach((r, i) => r.scale.setScalar(1 + ((time * .5 + i * .17) % 1) * 1.4));

    eye.lerp(wanted.from, ease);
    target.lerp(wanted.to, ease);
    frameScene();
    camera.position.copy(eye);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    placeNames();
    schedule();
  }

  // Nothing is drawn while the tab is hidden.
  function run() {
    cancelAnimationFrame(request);
    request = 0;
    changed();
  }

  function repaint() {
    kit.paint();
    changed();
  }

  const resized = new ResizeObserver(size);
  resized.observe(canvas);
  const themed = new MutationObserver(repaint);
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  system.addEventListener('change', repaint);
  addEventListener('scroll', changed, { passive: true });
  document.addEventListener('visibilitychange', run);
  document.fonts.ready.then(repaint);

  kit.paint();
  size();
  aim();
  eye.copy(wanted.from);
  target.copy(wanted.to);
  run();

  return {
    setMoving(value) {
      moving = value;
      changed();
    },
    remove() {
      cancelAnimationFrame(request);
      resized.disconnect();
      themed.disconnect();
      system.removeEventListener('change', repaint);
      removeEventListener('scroll', changed);
      document.removeEventListener('visibilitychange', run);
      labels.replaceChildren();
      renderer.dispose();
    },
  };
}
