import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import { createRng, gaussianish, range, type Rng } from "@/lib/utils/seededRandom";
import { appendNeedle, MeshBuilder } from "./createPineNeedle";

/**
 * Reusable evergreen sprig geometries. Each sprig is built once in a unit
 * frame (+Y = growth direction, length 1; +Z = away from the surface it grows
 * from) and then instanced thousands of times across the letters.
 */
export interface SprigSpec {
  name: string;
  seed: number;
  needles: number;
  needleLength: number;
  /** Angle between needle and twig at the base / at the tip (radians). */
  baseAngle: number;
  tipAngle: number;
  sideTwigs: number;
  /** 0 = old dark growth, 1 = bright new growth at the tip. */
  freshness: number;
  /** Arch of the twig — positive lifts, then droops. */
  droop: number;
  /** World-space length (em) of the sprig before per-instance variation. */
  worldLength: number;
}

export const FOLIAGE_VARIANTS: SprigSpec[] = [
  {
    name: "branch",
    seed: 11,
    needles: 30,
    needleLength: 0.26,
    baseAngle: 1.0,
    tipAngle: 0.45,
    sideTwigs: 2,
    freshness: 0.55,
    droop: 1,
    worldLength: 0.17,
  },
  {
    name: "tip",
    seed: 23,
    needles: 24,
    needleLength: 0.27,
    baseAngle: 0.95,
    tipAngle: 0.4,
    sideTwigs: 0,
    freshness: 1,
    droop: 0.6,
    worldLength: 0.12,
  },
  {
    name: "tuft",
    seed: 37,
    needles: 20,
    needleLength: 0.36,
    baseAngle: 1.25,
    tipAngle: 0.7,
    sideTwigs: 0,
    freshness: 0.2,
    droop: 0.3,
    worldLength: 0.095,
  },
];

const PALETTE = {
  old: new Color("#0f3320"),
  mature: new Color("#1b4a2c"),
  fresh: new Color("#4f7f3e"),
  waxy: new Color("#9db7a8"),
  bark: new Color("#4a3a26"),
  barkGreen: new Color("#33452a"),
};

const _p = new Vector3();
const _q = new Vector3();
const _t = new Vector3();
const _radial = new Vector3();
const _dir = new Vector3();
const _x = new Vector3();
const _tipColor = new Color();
const _baseColor = new Color();
const _underColor = new Color();

interface TwigFrame {
  origin: Vector3;
  forward: Vector3;
  side: Vector3;
  up: Vector3;
}

function twigPoint(f: TwigFrame, length: number, droop: number, t: number, out: Vector3) {
  return out
    .copy(f.origin)
    .addScaledVector(f.forward, length * t)
    .addScaledVector(f.up, length * droop * (0.14 * t - 0.24 * t * t));
}

function appendStem(b: MeshBuilder, f: TwigFrame, length: number, droop: number, r0: number, r1: number) {
  const segments = 4;
  const ring = (t: number, out: Vector3[]) => {
    twigPoint(f, length, droop, t, _p);
    const r = r0 + (r1 - r0) * t;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      out[k].copy(_p).addScaledVector(f.side, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r);
    }
  };
  const a = [new Vector3(), new Vector3(), new Vector3()];
  const c = [new Vector3(), new Vector3(), new Vector3()];
  ring(0, a);
  for (let s = 1; s <= segments; s++) {
    const t = s / segments;
    ring(t, c);
    const col = PALETTE.bark.clone().lerp(PALETTE.barkGreen, t);
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3;
      b.triangle(a[k], c[k], a[k2], col, col, col);
      b.triangle(a[k2], c[k], c[k2], col, col, col);
    }
    for (let k = 0; k < 3; k++) a[k].copy(c[k]);
  }
}

function appendTwig(
  b: MeshBuilder,
  rng: Rng,
  spec: SprigSpec,
  f: TwigFrame,
  length: number,
  needleCount: number,
  freshness: number,
) {
  appendStem(b, f, length, spec.droop, 0.014 * length + 0.004, 0.003);
  const golden = 2.399963;
  for (let i = 0; i < needleCount; i++) {
    const t = Math.min(1, 0.04 + 0.96 * ((i + rng() * 0.6) / needleCount));
    twigPoint(f, length, spec.droop, t, _p);
    twigPoint(f, length, spec.droop, Math.min(1, t + 0.01), _q);
    _t.subVectors(_q, _p).normalize();

    // Fir needles spread mostly sideways and upwards (a flattened spray),
    // only a few point down into the letter.
    const theta = i * golden + rng() * 0.5;
    const s = Math.sin(theta);
    _radial
      .copy(f.side)
      .multiplyScalar(Math.cos(theta))
      .addScaledVector(f.up, s > 0 ? s * 0.95 : s * 0.4)
      .normalize();
    const angle = spec.baseAngle + (spec.tipAngle - spec.baseAngle) * t * t + gaussianish(rng) * 0.12;
    _dir.copy(_t).multiplyScalar(Math.cos(angle)).addScaledVector(_radial, Math.sin(angle)).normalize();

    const envelope = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05));
    const len = spec.needleLength * length * envelope * range(rng, 0.85, 1.15);

    const grow = Math.min(1, freshness * Math.pow(t, 2.2) + rng() * 0.12);
    _tipColor.copy(PALETTE.old).lerp(PALETTE.mature, range(rng, 0.2, 0.9)).lerp(PALETTE.fresh, grow);
    _tipColor.multiplyScalar(range(rng, 0.85, 1.12) * (s < 0 ? 0.72 : 1));
    // Darker towards the stem: cheap baked ambient occlusion.
    _baseColor.copy(_tipColor).multiplyScalar(0.32 + 0.25 * t);
    _underColor.copy(_tipColor).lerp(PALETTE.waxy, 0.3).multiplyScalar(0.8);

    appendNeedle(b, {
      base: _p,
      direction: _dir,
      up: f.up,
      length: len,
      width: len * 0.15,
      baseColor: _baseColor,
      tipColor: _tipColor,
      undersideColor: _underColor,
    });
  }
}

export function createFoliageCluster(spec: SprigSpec): BufferGeometry {
  const rng = createRng(spec.seed);
  const b = new MeshBuilder();
  const main: TwigFrame = {
    origin: new Vector3(0, 0, 0),
    forward: new Vector3(0, 1, 0),
    side: new Vector3(1, 0, 0),
    up: new Vector3(0, 0, 1),
  };
  const sideNeedles = Math.round(spec.needles * 0.38);
  appendTwig(b, rng, spec, main, 1, spec.needles, spec.freshness);

  // Small side twigs fork off the main twig — the branching that makes it read
  // as a real fir sprig instead of a bottle brush.
  for (let i = 0; i < spec.sideTwigs; i++) {
    const t = 0.28 + (i / Math.max(1, spec.sideTwigs)) * 0.32;
    const sign = i % 2 === 0 ? 1 : -1;
    twigPoint(main, 1, spec.droop, t, _p);
    const angle = range(rng, 0.6, 0.8);
    _x.set(0, 1, 0).multiplyScalar(Math.cos(angle)).add(new Vector3(sign * Math.sin(angle), 0, 0.08)).normalize();
    const frame: TwigFrame = {
      origin: _p.clone(),
      forward: _x.clone(),
      side: new Vector3().crossVectors(_x, main.up).normalize(),
      up: main.up.clone(),
    };
    appendTwig(b, rng, spec, frame, range(rng, 0.42, 0.52), sideNeedles, spec.freshness * 0.8);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(b.positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(b.normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(b.colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
