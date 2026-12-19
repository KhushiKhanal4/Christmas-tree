import type { BufferGeometry } from "three";
import type { Rng } from "@/lib/utils/seededRandom";

export interface SurfaceSamples {
  count: number;
  positions: Float32Array; // xyz
  normals: Float32Array; // xyz, face normals
}

/**
 * Area-weighted random sampling of a triangle mesh, with an optional weight
 * per face normal (e.g. 0 for back faces nobody will see). Candidates are then
 * thinned with a minimum spacing so branches spread evenly instead of
 * clumping — even coverage matters more than pure randomness here.
 */
export function sampleSurface(
  geometry: BufferGeometry,
  /** Samples per square em. */
  density: number,
  rng: Rng,
  weightForNormal: (nx: number, ny: number, nz: number) => number,
): SurfaceSamples {
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;

  const tris = new Float32Array(triCount * 9);
  const normals = new Float32Array(triCount * 3);
  const cdf = new Float64Array(triCount);
  let total = 0;

  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = index ? index.getX(t * 3 + k) : t * 3 + k;
      tris[t * 9 + k * 3] = pos.getX(vi);
      tris[t * 9 + k * 3 + 1] = pos.getY(vi);
      tris[t * 9 + k * 3 + 2] = pos.getZ(vi);
    }
    const o = t * 9;
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    const area = len / 2;
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }
    normals[t * 3] = nx;
    normals[t * 3 + 1] = ny;
    normals[t * 3 + 2] = nz;
    total += area * Math.max(0, weightForNormal(nx, ny, nz));
    cdf[t] = total;
  }

  const targetCount = Math.round(total * density);
  if (total <= 0 || targetCount <= 0) {
    return { count: 0, positions: new Float32Array(0), normals: new Float32Array(0) };
  }

  // Minimum spacing derived from the expected area per sample.
  const minDist = Math.sqrt(total / targetCount) * 0.55;
  const cell = minDist;
  const grid = new Map<string, number[]>();
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;

  const outPos: number[] = [];
  const outNrm: number[] = [];
  const maxAttempts = targetCount * 4;

  for (let attempt = 0; attempt < maxAttempts && outPos.length / 3 < targetCount; attempt++) {
    const r = rng() * total;
    let lo = 0, hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const t = lo;
    let a = rng(), b = rng();
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    const o = t * 9;
    const x = tris[o] + a * (tris[o + 3] - tris[o]) + b * (tris[o + 6] - tris[o]);
    const y = tris[o + 1] + a * (tris[o + 4] - tris[o + 1]) + b * (tris[o + 7] - tris[o + 1]);
    const z = tris[o + 2] + a * (tris[o + 5] - tris[o + 2]) + b * (tris[o + 8] - tris[o + 2]);

    // Reject if too close to an accepted sample (3×3×3 neighbourhood).
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let tooClose = false;
    for (let dx = -1; dx <= 1 && !tooClose; dx++)
      for (let dy = -1; dy <= 1 && !tooClose; dy++)
        for (let dz = -1; dz <= 1 && !tooClose; dz++) {
          const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (const i of bucket) {
            const ddx = outPos[i * 3] - x, ddy = outPos[i * 3 + 1] - y, ddz = outPos[i * 3 + 2] - z;
            if (ddx * ddx + ddy * ddy + ddz * ddz < minDist * minDist) {
              tooClose = true;
              break;
            }
          }
        }
    if (tooClose) continue;

    const idx = outPos.length / 3;
    outPos.push(x, y, z);
    outNrm.push(normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2]);
    const key = keyOf(x, y, z);
    const bucket = grid.get(key);
    if (bucket) bucket.push(idx);
    else grid.set(key, [idx]);
  }

  return {
    count: outPos.length / 3,
    positions: new Float32Array(outPos),
    normals: new Float32Array(outNrm),
  };
}
