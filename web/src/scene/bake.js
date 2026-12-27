// Joins everything that stands still into one object per colour, so a phone has a
// few dozen things to draw instead of thousands.
import * as THREE from 'three';

export function bake(scene, movers) {
  scene.updateMatrixWorld(true);
  // The still world first, then the parts of each moving thing, which move with it.
  join(scene, movers);
  for (const mover of movers) if (mover.isGroup) join(mover, movers);
}

function join(root, movers) {
  const groups = new Map(); // material → its points, as seen from the root
  const fromWorld = root.matrixWorld.clone().invert();
  const toRoot = new THREE.Matrix4();
  const joined = [];
  const point = new THREE.Vector3();

  (function walk(object) {
    if (object !== root && movers.has(object)) return;
    // Drawings with a picture on them keep their own object.
    if ((object.isMesh || object.isLine) && !object.material.map) {
      const { position } = object.geometry.attributes;
      const { index } = object.geometry;
      const count = index ? index.count : position.count;
      toRoot.multiplyMatrices(fromWorld, object.matrixWorld);
      let points = groups.get(object.material);
      if (!points) groups.set(object.material, (points = []));
      const push = (i) => {
        point.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(toRoot);
        points.push(point.x, point.y, point.z);
      };
      if (object.isMesh || object.isLineSegments) for (let i = 0; i < count; i++) push(i);
      else for (let i = 1; i < count; i++) { push(i - 1); push(i); } // a strip becomes separate pieces
      joined.push(object);
    }
    object.children.forEach(walk);
  })(root);

  for (const object of joined) {
    object.removeFromParent();
    object.geometry.dispose();
  }
  for (const [material, points] of groups) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    root.add(material.isLineBasicMaterial ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material));
  }
}
