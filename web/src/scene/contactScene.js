// Contact: letters fly from a post box on the quay to the Madonna of the Letter.
import * as THREE from 'three';
import { bake } from './bake.js';
import { buildCity } from './city.js';
import { fixedView } from './fixedView.js';
import { coast, column } from './layout.js';

/** Adds the post box and its letters to the city. */
function post({ M, V, add, box, solid, path, segments, moving, moving3d, dashed }) {
  const at = V(coast(27) + 9.8, .12, 32);
  for (const side of [-.2, .2]) path([V(at.x + side, .1, at.z), V(at.x + side, 1.4, at.z)], M.ink);
  box(2, 2, 1.2, [at.x, 2.4, at.z], { fill: M.warm });
  solid(new THREE.CylinderGeometry(1, 1, 1.2, 20, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), { at: [at.x, 3.4, at.z], fill: M.warm });
  for (const y of [2.95, 2.45]) box(1.3, .16, .04, [at.x, y, at.z + .62], { fill: M.fill });
  segments([V(at.x - .6, 1.9, at.z + .62), V(at.x + .6, 1.9, at.z + .62), V(at.x - .4, 1.65, at.z + .62), V(at.x + .4, 1.65, at.z + .62)], M.ink);

  // the way up to the figure on the column, 2.6 (the fort's height) + 15 above the sea
  const route = new THREE.QuadraticBezierCurve3(V(at.x, 4.6, at.z), V(at.x - 3, 22, at.z - 1), V(column.x - 1.1, 17.6, column.z + .4));
  dashed(route.getPoints(60), '--warm', .5, .45);
  const letters = Array.from({ length: 5 }, () => {
    const letter = moving(add(new THREE.Group()));
    box(1.7, 1.1, .08, [0, 0, 0], { fill: M.card, parent: letter });
    segments([V(-.85, .55, .06), V(0, -.08, .06), V(0, -.08, .06), V(.85, .55, .06)], M.warmLine, letter);
    return letter;
  });
  moving3d.push((time) => letters.forEach((letter, i) => {
    const u = (time * .07 + i / letters.length) % 1;
    letter.position.copy(route.getPoint(u));
    letter.rotation.set(Math.sin(time + i) * .2, .35 + Math.sin(time * .7 + i) * .3, Math.sin(time * 1.3 + i) * .25);
    letter.scale.setScalar(1.8 - u * .9);
  }));
}

export function create(canvas, layer, { moving }) {
  const { scene, kit, animate } = buildCity();
  post(kit);
  bake(scene, kit.movers);
  return fixedView(canvas, layer, {
    scene,
    kit,
    animate,
    moving,
    from: [6, 20, 63],
    to: [14, 11.6, 27],
    names: [['Madonna of the Letter', new THREE.Vector3(column.x, 21, column.z)]],
  });
}
