// A drawing seen from one spot, in a box of its own on the page.
import * as THREE from 'three';
import { createNames, createPlayer } from './player.js';

export function fixedView(canvas, layer, { scene, kit, animate, from, to, names: list, moving }) {
  const camera = new THREE.PerspectiveCamera(40, 1, .5, 700);
  const eye = new THREE.Vector3(...from), target = new THREE.Vector3(...to);
  const names = createNames(layer, list);

  function draw(renderer, time, dt, isMoving) {
    animate(time, dt, isMoving);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    // Stand further back when the box is squarer, so nothing is cut off at the sides.
    camera.position.copy(eye).sub(target).multiplyScalar(Math.max(1, 1.34 / camera.aspect)).add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    // The words stay inside the box.
    names.update(camera, canvas, ({ x, y, element, width }) => {
      const half = element.offsetWidth / 2 + 4;
      return { x: Math.min(width - half, Math.max(half, x)), y: Math.max(element.offsetHeight + 18, y) };
    });
  }

  const player = createPlayer(canvas, { kit, moving, draw });
  player.start();
  return {
    setMoving: player.setMoving,
    remove() {
      names.remove();
      player.remove();
    },
  };
}
