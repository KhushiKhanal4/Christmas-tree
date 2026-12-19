import { Vector3, type BufferGeometry } from "three";
import type { GlyphOutline, InstanceSet } from "@/types/geometry";
import { pointInGlyph } from "@/lib/geometry/createTextShapes";
import { sampleSurface } from "@/lib/geometry/sampleSurface";
import { gaussianish, range, valueNoise2D, type Rng } from "@/lib/utils/seededRandom";
import { FOLIAGE_VARIANTS } from "./createFoliageCluster";
import { InstanceSetBuilder } from "./instanceSet";

/** Sprigs per square em on the face of the letter and on its sides. */
const FRONT_DENSITY = 760;
const SIDE_DENSITY = 150;

const FRONT_MIX = [0.3, 0.32, 0.38]; // branch, tip, tuft
const SIDE_MIX = [0.38, 0.37, 0.25];
const LIFT: [number, number][] = [
  [0.25, 0.6],
  [0.4, 0.85],
  [0.7, 1.3],
];

const isFront = (nz: number) => nz > 0.6;
const isSide = (nz: number) => Math.abs(nz) <= 0.6;

const _p = new Vector3();
const _n = new Vector3();
const _d = new Vector3();
const _axis = new Vector3();
const _up = new Vector3();
const _side = new Vector3();
const _base = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _tmp = new Vector3();
const Z = new Vector3(0, 0, 1);

function pickVariant(rng: Rng, mix: number[]) {
  let r = rng();
  for (let i = 0; i < mix.length; i++) {
    r -= mix[i];
    if (r <= 0) return i;
  }
  return mix.length - 1;
}

/**
 * How much snow a branch at this spot should carry: plenty on top-facing
 * surfaces and along the upper edge of each stroke, a little in random
 * patches elsewhere, none on the undersides.
 */
export function snowAmount(outline: GlyphOutline, p: Vector3, n: Vector3, seed: number): number {
  const patch = valueNoise2D(p.x * 7 + 3.1, p.y * 7 + p.z * 5, seed);
  let top = 0;
  if (isFront(n.z)) {
    if (!pointInGlyph(p.x, p.y + 0.05, outline)) top = 1;
    else if (!pointInGlyph(p.x, p.y + 0.1, outline)) top = 0.45;
  } else {
    top = Math.min(1, Math.max(0, (n.y - 0.25) / 0.6));
  }
  const scattered = patch > 0.8 ? (patch - 0.8) * 2 : 0;
  return Math.min(1, top * (0.3 + 0.8 * patch) + scattered);
}

/**
 * Covers one extruded letter in evergreen sprigs. Positions come from
 * area-weighted surface sampling of the letter body; each sprig is then laid
 * along the surface, lifted slightly off it, and steered so it doesn't hang
 * far past the letter's outline (keeps the word readable).
 */
export function distributeFoliage(outline: GlyphOutline, core: BufferGeometry, rng: Rng, seed: number): InstanceSet[] {
  const builders = FOLIAGE_VARIANTS.map(() => new InstanceSetBuilder());

  const front = sampleSurface(core, FRONT_DENSITY, rng, (_x, _y, nz) => (isFront(nz) ? 1 : 0));
  const sides = sampleSurface(core, SIDE_DENSITY, rng, (_x, _y, nz) => (isSide(nz) ? 1 : 0));

  const place = (positions: Float32Array, normals: Float32Array, count: number, onFront: boolean) => {
    for (let i = 0; i < count; i++) {
      _p.fromArray(positions, i * 3);
      _n.fromArray(normals, i * 3);
      const variant = pickVariant(rng, onFront ? FRONT_MIX : SIDE_MIX);
      const spec = FOLIAGE_VARIANTS[variant];
      let length = spec.worldLength * range(rng, 0.8, 1.2);
      const lift = range(rng, LIFT[variant][0], LIFT[variant][1]);

      if (onFront) {
        // Try a few directions; keep the first whose tip stays on the letter.
        let ok = false;
        for (let attempt = 0; attempt < 6 && !ok; attempt++) {
          const theta = rng() * Math.PI * 2;
          _d.set(Math.cos(theta), Math.sin(theta) * 0.85 - 0.22, 0).normalize();
          const reach = length * Math.cos(lift) * 0.75;
          ok = pointInGlyph(_p.x + _d.x * reach, _p.y + _d.y * reach, outline);
        }
        if (!ok) length *= 0.6;
      } else {
        // Along the side wall: mostly towards the front edge, curling over it.
        const tangentSign = rng() < 0.5 ? -1 : 1;
        _tmp.set(-_n.y * tangentSign, _n.x * tangentSign, 0);
        const beta = range(rng, -0.35, 1.35);
        _d.copy(_tmp).multiplyScalar(Math.cos(beta)).addScaledVector(Z, Math.sin(beta)).normalize();
      }

      _axis.copy(_d).multiplyScalar(Math.cos(lift)).addScaledVector(_n, Math.sin(lift)).normalize();
      _up.copy(_n).addScaledVector(_axis, -_n.dot(_axis)).normalize();
      // Random roll around the twig axis.
      const roll = gaussianish(rng) * 0.4;
      _side.crossVectors(_axis, _up);
      _up.multiplyScalar(Math.cos(roll)).addScaledVector(_side, Math.sin(roll)).normalize();
      _side.crossVectors(_axis, _up).normalize();

      _base.copy(_p).addScaledVector(_axis, -length * 0.22).addScaledVector(_n, -0.006);

      const thickness = range(rng, 0.85, 1.1);
      _x.copy(_side).multiplyScalar(length * range(rng, 0.85, 1.15));
      _y.copy(_axis).multiplyScalar(length);
      _z.copy(_up).multiplyScalar(length * thickness);

      const shade = range(rng, 0.78, 1.1) * (variant === 2 ? 0.82 : 1) * (onFront ? 1 : 0.92);
      const tint: [number, number, number] = [
        shade * range(rng, 0.94, 1.06),
        shade,
        shade * range(rng, 0.9, 1.04),
      ];
      const snow = snowAmount(outline, _p, _n, seed);
      const delay = range(rng, 0, 0.12) + (onFront ? 0.03 : 0);
      builders[variant].push(_x, _y, _z, _base, tint, snow, delay);
    }
  };

  place(sides.positions, sides.normals, sides.count, false);
  place(front.positions, front.normals, front.count, true);

  return builders.map((b) => b.build(rng));
}
