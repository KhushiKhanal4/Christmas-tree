import type { Vector3 } from "three";
import type { InstanceSet } from "@/types/geometry";
import { shuffleIndices, type Rng } from "@/lib/utils/seededRandom";

/**
 * Collects per-instance transforms for one cluster geometry. Instances are
 * shuffled on build so that taking the first N of a set is a uniform
 * subsample — that is how density is reduced for long texts or slow devices.
 */
export class InstanceSetBuilder {
  private m: number[] = [];
  private c: number[] = [];
  private s: number[] = [];
  private d: number[] = [];

  /** Axes must be mutually orthogonal (they may have different lengths). */
  push(x: Vector3, y: Vector3, z: Vector3, origin: Vector3, tint: [number, number, number], snow: number, delay: number) {
    this.m.push(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, origin.x, origin.y, origin.z, 1);
    this.c.push(tint[0], tint[1], tint[2]);
    this.s.push(snow);
    this.d.push(delay);
  }

  build(rng: Rng): InstanceSet {
    const count = this.s.length;
    const order = shuffleIndices(count, rng);
    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 3);
    const snow = new Float32Array(count);
    const delay = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const src = order[i];
      for (let k = 0; k < 16; k++) matrices[i * 16 + k] = this.m[src * 16 + k];
      for (let k = 0; k < 3; k++) colors[i * 3 + k] = this.c[src * 3 + k];
      snow[i] = this.s[src];
      delay[i] = this.d[src];
    }
    return { count, matrices, colors, snow, delay };
  }
}
