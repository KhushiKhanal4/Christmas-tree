import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GlyphOutline, InstanceSet } from "@/types/geometry";
import { pointInGlyph } from "@/lib/geometry/createTextShapes";
import { sampleSurface } from "@/lib/geometry/sampleSurface";
import { createRng, range, valueNoise2D, type Rng } from "@/lib/utils/seededRandom";
import { InstanceSetBuilder } from "./instanceSet";

/**
 * A soft, irregular snow deposit: a few overlapping lumps, flattened and
 * spread along local X. Unit size; scaled per instance. Local +Y is "up".
 */
export function createSnowClumpGeometry(): BufferGeometry {
  const rng = createRng(4242);
  const parts: BufferGeometry[] = [];
  const lumps = [
    { x: 0, z: 0, s: 1 },
    { x: 0.55, z: 0.12, s: 0.7 },
    { x: -0.5, z: -0.1, s: 0.75 },
  ];
  for (const lump of lumps) {
    let g: BufferGeometry = new IcosahedronGeometry(0.5 * lump.s, 1);
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    g = mergeVertices(g);
    const pos = g.getAttribute("position");
    const v = new Vector3();
    const seed = Math.floor(rng() * 1000);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dir = v.clone().normalize();
      const n = valueNoise2D(dir.x * 2.3 + dir.z * 1.7 + 5, dir.y * 2.3 + 2, seed);
      v.multiplyScalar(0.75 + 0.5 * n);
      // Flat underside, rounded top — snow settles, it doesn't float.
      v.y = v.y > 0 ? v.y * 0.8 : v.y * 0.25;
      v.x += lump.x;
      v.z += lump.z;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    parts.push(g);
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();

  const top = new Color("#f7f8f3");
  const under = new Color("#c9d3d6");
  const pos = merged.getAttribute("position");
  const nrm = merged.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, nrm.getY(i) * 0.6 + 0.5));
    c.copy(under).lerp(top, t);
    c.toArray(colors, i * 3);
  }
  merged.setAttribute("color", new Float32BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

const UP = new Vector3(0, 1, 0);
const _p = new Vector3();
const _n = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _o = new Vector3();

/**
 * Places snow deposits on a letter: resting on top-facing surfaces, caught
 * along the upper edge of strokes on the face, and a few small pieces lodged
 * between branches. Density follows a low-frequency noise so it collects in
 * uneven drifts rather than as evenly spread dots.
 */
export function distributeSnow(outline: GlyphOutline, core: BufferGeometry, rng: Rng, seed: number): InstanceSet {
  const builder = new InstanceSetBuilder();
  const white: [number, number, number] = [1, 1, 1];
  const drift = (p: Vector3) => valueNoise2D(p.x * 5 + 11, p.y * 5 + p.z * 3, seed + 7);

  const push = (pos: Vector3, up: Vector3, along: Vector3, sx: number, sy: number, sz: number, delay: number) => {
    _y.copy(up).normalize();
    _x.copy(along).addScaledVector(_y, -along.dot(_y)).normalize();
    _z.crossVectors(_x, _y).normalize();
    _x.multiplyScalar(sx);
    _y.multiplyScalar(sy);
    _z.multiplyScalar(sz);
    builder.push(_x, _y, _z, pos, white, 1, delay);
  };

  // 1. Top-facing walls of strokes (tops of E, T, the arch of n …).
  const tops = sampleSurface(core, 520, rng, (nx, ny, nz) => (Math.abs(nz) < 0.6 ? Math.max(0, (ny - 0.3) / 0.6) : 0));
  for (let i = 0; i < tops.count; i++) {
    _p.fromArray(tops.positions, i * 3);
    _n.fromArray(tops.normals, i * 3);
    const d = drift(_p);
    if (rng() > 0.4 + d * 0.7) continue;
    _o.copy(_p).addScaledVector(_n, range(rng, 0.018, 0.034));
    const along = new Vector3(-_n.y, _n.x, 0);
    const up = _n.clone().lerp(UP, 0.6);
    const size = range(rng, 0.8, 1.3) * (0.7 + d * 0.6);
    push(_o, up, along, 0.065 * size, 0.034 * size, 0.045 * size, range(rng, 0.2, 0.35));
  }

  // 2. Along the upper edge of each stroke on the letter's face.
  const face = sampleSurface(core, 260, rng, (_nx, _ny, nz) => (nz > 0.6 ? 1 : 0));
  for (let i = 0; i < face.count; i++) {
    _p.fromArray(face.positions, i * 3);
    const d = drift(_p);
    const nearTop = !pointInGlyph(_p.x, _p.y + 0.045, outline);
    if (nearTop) {
      if (rng() > 0.5 + d * 0.5) continue;
      _o.set(_p.x, _p.y + 0.006, range(rng, 0.025, 0.05));
      const along = new Vector3(1, 0, range(rng, -0.4, 0.4));
      const size = range(rng, 0.55, 1.05) * (0.6 + d * 0.5);
      push(_o, UP, along, 0.055 * size, 0.03 * size, 0.04 * size, range(rng, 0.22, 0.38));
    } else if (d > 0.68 && rng() < 0.22) {
      // 3. Small pieces caught between branches.
      _o.set(_p.x, _p.y, range(rng, 0.035, 0.055));
      const along = new Vector3(Math.cos(rng() * 6.28), 0, Math.sin(rng() * 6.28));
      const size = range(rng, 0.35, 0.6);
      push(_o, UP, along, 0.04 * size, 0.022 * size, 0.035 * size, range(rng, 0.25, 0.4));
    }
  }

  return builder.build(rng);
}
