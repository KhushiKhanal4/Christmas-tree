import { Color, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking } from "three";
import { applyGrowth } from "./growthShader";

/**
 * Needle material. Colour comes from per-vertex colours (needle base → tip,
 * baked occlusion) multiplied by a per-instance tint. A slight sheen and low
 * metalness-free roughness give the waxy highlights real fir needles have.
 */
export function createEvergreenMaterial() {
  // Lambert shading: needles are matte, and with hundreds of thousands of
  // overlapping needles the cheaper lighting model matters for frame rate.
  const material = new MeshLambertMaterial({ vertexColors: true });
  return applyGrowth(material, { sway: true, snow: true });
}

/** Shadow-casting counterpart so shadows sprout and move with the needles. */
export function createEvergreenDepthMaterial() {
  return applyGrowth(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
}

/**
 * The letter body beneath the branches. Dark and matte: wherever it shows
 * between sprigs it reads as the shadowed interior of a bough. Instanced per
 * character and animated by the same growth shader as the foliage.
 */
export function createCoreMaterial() {
  return applyGrowth(new MeshLambertMaterial({ color: new Color("#17402a") }), { needles: true });
}

export function createCoreDepthMaterial() {
  return applyGrowth(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
}
