import type { PlacedGlyph } from "@/types/experience";
import type { GlyphAsset, InstanceSet } from "@/types/geometry";
import type { GlyphLibrary } from "./glyphLibrary";
import { NEVER } from "./clock";

/** CPU-side views of one InstancedMesh's per-instance buffers. */
export interface InstanceBuffers {
  capacity: number;
  matrix: Float32Array; // 16 / instance
  color: Float32Array; // 3 / instance
  life: Float32Array; // 2 / instance
  delta: Float32Array; // 3 / instance
  snow: Float32Array; // 1 / instance
}

export interface Density {
  /** Fraction of each glyph's sprigs to draw (instances are pre-shuffled). */
  fraction: number;
  /** Size boost that compensates for thinning so coverage stays dense. */
  scale: number;
}

/** Trunk letters are drawn as darker, bark-toned growth. */
const TRUNK_TINT = [1.15, 0.62, 0.42];
const NO_TINT = [1, 1, 1];

/** Chooses how much foliage to draw so the total stays within budget. */
export function computeDensity(glyphs: PlacedGlyph[], library: GlyphLibrary, budget: number): Density {
  let total = 0;
  for (const g of glyphs) {
    for (const set of library.get(g.char, g.variation).foliage) total += set.count;
  }
  if (total <= budget) return { fraction: 1, scale: 1 };
  const fraction = budget / total;
  // Fewer, larger sprigs keep the same coverage — a cheap level of detail
  // that suits the smaller letters of a full tree.
  return { fraction, scale: Math.min(1.9, Math.pow(fraction, -0.45)) };
}

/**
 * Writes the instances of every placed glyph into one mesh's buffers.
 * Glyph-local transforms are offset to the glyph's layout position; the reflow
 * offset is converted into each instance's local frame so the shader can glide
 * it from its old spot without touching the instance matrix.
 */
export function writeInstances(
  target: InstanceBuffers,
  glyphs: PlacedGlyph[],
  library: GlyphLibrary,
  pick: (asset: GlyphAsset) => InstanceSet,
  density: Density,
): number {
  let n = 0;
  const { matrix, color, life, delta, snow } = target;
  for (const g of glyphs) {
    const asset = library.get(g.char, g.variation);
    const set = pick(asset);
    const isFoliage = asset.foliage.includes(set);
    const isDecoration = set === asset.lights || set === asset.baubles;
    const take = Math.min(set.count, Math.ceil(set.count * density.fraction));
    const dx = g.fromX - g.x;
    const dy = g.fromY - g.y;
    for (let i = 0; i < take && n < target.capacity; i++, n++) {
      const src = i * 16;
      const dst = n * 16;
      // Decorations keep their size; foliage and snow scale with the letter
      // (plus the density boost for foliage).
      const axisScale = (isFoliage ? density.scale : 1) * (isDecoration ? 1 : g.scale);
      for (let k = 0; k < 12; k++) matrix[dst + k] = set.matrices[src + k] * axisScale;
      matrix[dst + 12] = set.matrices[src + 12] * g.scale + g.x;
      matrix[dst + 13] = set.matrices[src + 13] * g.scale + g.y;
      matrix[dst + 14] = set.matrices[src + 14] * g.scale;
      matrix[dst + 15] = 1;

      const tint = g.trunk && isFoliage ? TRUNK_TINT : NO_TINT;
      color[n * 3] = set.colors[i * 3] * tint[0];
      color[n * 3 + 1] = set.colors[i * 3 + 1] * tint[1];
      color[n * 3 + 2] = set.colors[i * 3 + 2] * tint[2];
      snow[n] = set.snow[i];
      life[n * 2] = g.birth + set.delay[i];
      life[n * 2 + 1] = Number.isFinite(g.death) ? g.death : NEVER;

      // Columns are orthogonal, so the inverse is a per-axis projection.
      for (let k = 0; k < 3; k++) {
        const cx = matrix[dst + k * 4], cy = matrix[dst + k * 4 + 1], cz = matrix[dst + k * 4 + 2];
        const lenSq = cx * cx + cy * cy + cz * cz;
        delta[n * 3 + k] = lenSq > 0 ? (cx * dx + cy * dy) / lenSq : 0;
      }
    }
  }
  return n;
}
