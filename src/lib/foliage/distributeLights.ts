import { Vector3, type BufferGeometry } from "three";
import type { InstanceSet } from "@/types/geometry";
import { sampleSurface } from "@/lib/geometry/sampleSurface";
import { range, type Rng } from "@/lib/utils/seededRandom";
import { InstanceSetBuilder } from "./instanceSet";

/** Bulbs and baubles per square em of letter face. */
const LIGHT_DENSITY = 9;
const BAUBLE_DENSITY = 2.2;

type Palette = [number, [number, number, number]][];

// Mostly warm white, with a little gold and the odd red — classic, not garish.
const LIGHT_COLORS: Palette = [
  [0.68, [1.0, 0.74, 0.42]],
  [0.2, [1.0, 0.56, 0.16]],
  [0.12, [1.0, 0.2, 0.12]],
];
// Deep red, antique gold, and an occasional frosted white bauble.
const BAUBLE_COLORS: Palette = [
  [0.55, [0.45, 0.03, 0.04]],
  [0.33, [0.62, 0.42, 0.12]],
  [0.12, [0.82, 0.84, 0.8]],
];

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const _p = new Vector3();
const _sx = new Vector3();
const _sy = new Vector3();
const _sz = new Vector3();

function pick(rng: Rng, palette: Palette) {
  let r = rng();
  for (const [weight, c] of palette) if ((r -= weight) <= 0) return c;
  return palette[0][1];
}

/**
 * Decorations resting on the face of a letter: tiny fairy lights sitting on
 * the outer branch tips, and a few glossy baubles hanging among them.
 */
export function distributeDecorations(core: BufferGeometry, rng: Rng): { lights: InstanceSet; baubles: InstanceSet } {
  const isFace = (_x: number, _y: number, nz: number) => (nz > 0.6 ? 1 : 0);

  const lights = new InstanceSetBuilder();
  const lightSites = sampleSurface(core, LIGHT_DENSITY, rng, isFace);
  for (let i = 0; i < lightSites.count; i++) {
    _p.fromArray(lightSites.positions, i * 3);
    _p.z = range(rng, 0.1, 0.14);
    // The snow slot carries a per-bulb twinkle phase.
    lights.push(X, Y, Z, _p, pick(rng, LIGHT_COLORS), rng(), range(rng, 0.3, 0.6));
  }

  const baubles = new InstanceSetBuilder();
  const baubleSites = sampleSurface(core, BAUBLE_DENSITY, rng, isFace);
  for (let i = 0; i < baubleSites.count; i++) {
    _p.fromArray(baubleSites.positions, i * 3);
    _p.z = range(rng, 0.07, 0.1);
    const r = range(rng, 0.055, 0.075);
    baubles.push(_sx.set(r, 0, 0), _sy.set(0, r, 0), _sz.set(0, 0, r), _p, pick(rng, BAUBLE_COLORS), 0, range(rng, 0.35, 0.6));
  }

  return { lights: lights.build(rng), baubles: baubles.build(rng) };
}
