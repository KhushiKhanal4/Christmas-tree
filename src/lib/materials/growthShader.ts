import { Vector2, Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { GROW_DURATION, MOVE_DURATION } from "@/lib/scene/clock";
import { getNeedleTexture } from "./needleTexture";

/**
 * Uniform objects shared by every patched material. Updating `.value` once per
 * frame animates all of them.
 */
export const growthUniforms = {
  uTime: { value: 0 },
  uMoveStart: { value: -1000 },
  uGrowDur: { value: GROW_DURATION },
  uMoveDur: { value: MOVE_DURATION },
  uSway: { value: 1 },
  /** Pointer on the plane of the letters (world space, em). */
  uPointer: { value: new Vector3(0, 0, 0) },
  /** Smoothed pointer velocity (em / s). */
  uPointerVel: { value: new Vector2(0, 0) },
  /** 0..1 — rises while the hand moves over the tree, eases off when it rests. */
  uPointerStrength: { value: 0 },
};

export interface GrowthOptions {
  /** Gentle wind sway, strongest at the sprig tip. */
  sway?: boolean;
  /** Snow dusting on upward-facing needles. */
  snow?: boolean;
  /** Fine needle grain on solid surfaces (the letter bodies). */
  needles?: boolean;
}

const VERTEX_HEADER = /* glsl */ `
attribute vec2 aLife;   // x: birth time, y: death time
attribute vec3 aDelta;  // offset (in local space) from the old position to the new one
uniform float uTime;
uniform float uMoveStart;
uniform float uGrowDur;
uniform float uMoveDur;
uniform float uSway;
uniform vec3 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerStrength;
#ifdef NEEDLE_TEXTURE
varying vec3 vNeedlePos;
#endif
#ifdef SNOW_DUST
attribute float aSnow;
varying float vSnowAmount;
varying float vSnowUp;
varying float vSnowGrain;
#endif
float growEaseOutBack(float x) {
  const float c1 = 1.25;
  const float c3 = c1 + 1.0;
  return 1.0 + c3 * pow(x - 1.0, 3.0) + c1 * pow(x - 1.0, 2.0);
}
float growEaseInOut(float x) {
  return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0;
}
`;

const VERTEX_TRANSFORM = /* glsl */ `
#include <begin_vertex>
{
  float gIn = growEaseOutBack(clamp((uTime - aLife.x) / uGrowDur, 0.0, 1.0));
  float gOut = 1.0 - smoothstep(0.0, 1.0, clamp((uTime - aLife.y) / (uGrowDur * 0.6), 0.0, 1.0));
  float g = max(gIn * gOut, 0.0);
  float m = growEaseInOut(clamp((uTime - uMoveStart) / max(uMoveDur, 1e-4), 0.0, 1.0));
  transformed *= g;
#if defined(SWAY) && defined(USE_INSTANCING)
  vec3 swayOrigin = instanceMatrix[3].xyz;
  float phase = swayOrigin.x * 3.1 + swayOrigin.y * 2.3 + swayOrigin.z * 7.0;
  float h = transformed.y * transformed.y;
  transformed.x += sin(uTime * 1.1 + phase) * 0.035 * uSway * h;
  transformed.z += sin(uTime * 0.83 + phase * 1.7) * 0.025 * uSway * h;

  // Brushing a hand through the branches: sprigs near the pointer are swept
  // along with the motion, pushed aside and pressed in a little, and rustle.
  // Everything is weighted by height along the sprig, so bases stay put.
  vec2 toSprig = swayOrigin.xy - uPointer.xy;
  float near = exp(-dot(toSprig, toSprig) / 0.2) * uPointerStrength;
  if (near > 0.002) {
    vec2 sweep = clamp(uPointerVel * 0.07, vec2(-0.22), vec2(0.22));
    vec2 aside = normalize(toSprig + 1e-4) * 0.09;
    vec3 push = vec3(sweep + aside, -0.05) * near;
    mat3 im = mat3(instanceMatrix);
    vec3 local = vec3(dot(im[0], push) / dot(im[0], im[0]),
                      dot(im[1], push) / dot(im[1], im[1]),
                      dot(im[2], push) / dot(im[2], im[2]));
    float rustle = sin(uTime * 19.0 + phase * 5.0) * near * min(length(uPointerVel), 3.0) * 0.1;
    transformed += (local + vec3(rustle, 0.0, rustle * 0.6)) * h;
  }
#endif
  transformed += aDelta * (1.0 - m);
}
#ifdef NEEDLE_TEXTURE
  vNeedlePos = transformed; // glyph-local, so the grain travels with the letter
#endif
#ifdef SNOW_DUST
{
  vSnowAmount = aSnow;
  vec3 snowN = objectNormal;
  vec4 snowP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  snowN = mat3(instanceMatrix) * snowN;
  snowP = instanceMatrix * snowP;
#endif
  vSnowUp = normalize(mat3(modelMatrix) * snowN).y;
  // Per-vertex speckle: which needles catch snow. Cheap hashes instead of
  // per-pixel noise, which mattered across millions of needle pixels.
  float hInst = fract(sin(dot(snowP.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float hVert = fract(sin(dot(position, vec3(39.346, 11.135, 83.155))) * 24634.6345);
  vSnowGrain = hInst * 0.55 + hVert * 0.45;
}
#endif
`;

const FRAGMENT_HEADER = /* glsl */ `
#ifdef SNOW_DUST
varying float vSnowAmount;
varying float vSnowUp;
varying float vSnowGrain;
#endif
#ifdef NEEDLE_TEXTURE
varying vec3 vNeedlePos;
uniform sampler2D uNeedleMap;
#endif
`;

const FRAGMENT_SNOW = /* glsl */ `
#include <color_fragment>
#ifdef SNOW_DUST
  float snowGrain = vSnowGrain;
  float facingUp = smoothstep(0.45, 0.9, vSnowUp);
  float snowMask = facingUp * smoothstep(0.0, 0.35, vSnowAmount * 1.2 - (1.0 - snowGrain) - 0.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.94), snowMask);
#endif
#ifdef NEEDLE_TEXTURE
  {
    // Two lookups of a needle texture at different scales and rotations,
    // blended so the tiling never lines up.
    vec2 q = vNeedlePos.xy + vNeedlePos.z * 0.6;
    vec3 a = texture2D(uNeedleMap, q * 1.35).rgb;
    vec3 b = texture2D(uNeedleMap, mat2(0.6, -0.8, 0.8, 0.6) * q * 0.8 + 0.37).rgb;
    diffuseColor.rgb = max(a, b) * 0.85 + min(a, b) * 0.15;
  }
#endif
`;

const FRAGMENT_SNOW_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
#ifdef SNOW_DUST
  roughnessFactor = mix(roughnessFactor, 0.95, snowMask);
#endif
`;

/**
 * Patches a built-in material so instances can sprout, wither, glide to new
 * layout positions and sway — all on the GPU from per-instance attributes.
 */
export function applyGrowth<T extends Material>(material: T, options: GrowthOptions = {}): T {
  const defines = [options.sway && "SWAY", options.snow && "SNOW_DUST", options.needles && "NEEDLE_TEXTURE"].filter(
    Boolean,
  ) as string[];

  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, growthUniforms);
    const defineBlock = defines.map((d) => `#define ${d}\n`).join("");
    shader.vertexShader = defineBlock + VERTEX_HEADER + shader.vertexShader.replace("#include <begin_vertex>", VERTEX_TRANSFORM);
    // Lit materials only (depth materials have no colour stage). Lambert has
    // no roughness stage, so that part is applied only where it exists.
    if (options.needles) shader.uniforms.uNeedleMap = { value: getNeedleTexture() };
    if ((options.snow || options.needles) && shader.fragmentShader.includes("#include <color_fragment>")) {
      shader.fragmentShader =
        defineBlock +
        FRAGMENT_HEADER +
        shader.fragmentShader
          .replace("#include <color_fragment>", FRAGMENT_SNOW)
          .replace("#include <roughnessmap_fragment>", FRAGMENT_SNOW_ROUGHNESS);
    }
  };
  material.customProgramCacheKey = () => `growth:${defines.join(",")}:${material.type}`;
  return material;
}
