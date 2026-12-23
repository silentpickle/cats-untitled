import * as THREE from "three";

const WHITE = 0xffffff;

/** Puts a drawn picture on the part of a model whose material has this name. */
export function paint(model: THREE.Object3D, material: string, map: THREE.Texture): void {
  // glTF pictures start at the top left; canvas ones are flipped for Three.js's own shapes.
  map.flipY = false;
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const finish = child.material as THREE.MeshStandardMaterial;
    if (finish.name !== material) return;
    finish.color.set(WHITE);
    finish.map = map;
  });
}
