// The whole drawing of the Strait, shared by the Home and Contact pages.
import * as THREE from 'three';
import { createKit } from './kit.js';
import { buildLandmarks } from './landmarks.js';
import { buildTraffic } from './traffic.js';
import { buildWorld } from './world.js';

/** Returns the scene, its tools, and `animate(time, seconds, moving)` for what moves in it. */
export function buildCity() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0, 100, 290);
  scene.background = new THREE.Color();
  const kit = createKit(scene);
  const { road } = buildWorld(kit);
  buildLandmarks(kit);
  const { rings, buses, placeBus, ferry, sea } = buildTraffic(kit, road);

  function animate(time, dt, moving) {
    for (const bus of buses) {
      if (moving) bus.u = (bus.u + dt * .012) % 1;
      placeBus(bus);
    }
    ferry.position.set(32 + Math.sin(time * .09) * 14, -.35 + Math.sin(time * 1.3) * .06, -16);
    ferry.rotation.y = Math.cos(time * .09) >= 0 ? 0 : Math.PI;
    sea.position.x = Math.sin(time * .5) * .7;
    for (const move of kit.moving3d) move(time);
    rings.forEach((r, i) => r.scale.setScalar(1 + ((time * .5 + i * .17) % 1) * 1.4));
  }

  return { scene, kit, animate };
}
