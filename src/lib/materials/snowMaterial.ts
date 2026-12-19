import { Color, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from "three";
import { applyGrowth } from "./growthShader";

/**
 * Fresh snow: bright, very rough, with a faint cool emissive lift so it stays
 * luminous in shadow the way real snow does (subsurface scattering, cheaply).
 */
export function createSnowMaterial() {
  return applyGrowth(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0,
      emissive: new Color("#dfe7ec"),
      emissiveIntensity: 0.12,
      envMapIntensity: 0.8,
    }),
  );
}

export function createSnowDepthMaterial() {
  return applyGrowth(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
}
