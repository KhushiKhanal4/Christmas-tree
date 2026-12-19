import type { BufferGeometry, Material, Object3D } from "three";

export function disposeGeometry(geometry: BufferGeometry | null | undefined) {
  geometry?.dispose();
}

export function disposeMaterial(material: Material | Material[] | null | undefined) {
  if (!material) return;
  const list = Array.isArray(material) ? material : [material];
  for (const m of list) m.dispose();
}

/** Disposes every geometry and material below an object. */
export function disposeObject(root: Object3D) {
  root.traverse((child) => {
    const mesh = child as Object3D & {
      geometry?: BufferGeometry;
      material?: Material | Material[];
    };
    disposeGeometry(mesh.geometry);
    disposeMaterial(mesh.material);
  });
}
