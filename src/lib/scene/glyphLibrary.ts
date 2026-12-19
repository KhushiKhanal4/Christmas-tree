import type { Font } from "opentype.js";
import type { GlyphAsset, InstanceSet } from "@/types/geometry";
import { createGlyphOutline } from "@/lib/geometry/createTextShapes";
import { createExtrudedGlyph } from "@/lib/geometry/createExtrudedText";
import { distributeFoliage } from "@/lib/foliage/distributeFoliage";
import { distributeSnow } from "@/lib/foliage/createSnow";
import { distributeDecorations } from "@/lib/foliage/distributeLights";
import { FOLIAGE_VARIANTS } from "@/lib/foliage/createFoliageCluster";
import { createRng, hashString } from "@/lib/utils/seededRandom";

const emptySet = (): InstanceSet => ({
  count: 0,
  matrices: new Float32Array(0),
  colors: new Float32Array(0),
  snow: new Float32Array(0),
  delay: new Float32Array(0),
});

/**
 * Builds and caches the expensive per-letter data (extruded body, sampled
 * foliage, snow). Each character has two seeded variations so repeated
 * letters ("ee", "ll") don't look stamped. Typing a character a second time
 * costs nothing.
 */
export class GlyphLibrary {
  private cache = new Map<string, GlyphAsset>();

  constructor(private font: Font) {}

  has(char: string, variation: number) {
    return this.cache.has(`${char}:${variation}`);
  }

  get(char: string, variation: number): GlyphAsset {
    const key = `${char}:${variation}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const glyph = this.font.charToGlyph(char);
    const outline = createGlyphOutline(this.font, glyph, char);
    const core = createExtrudedGlyph(outline);
    const seed = hashString(key);
    const rng = createRng(seed);

    const decorations = core ? distributeDecorations(core, rng) : { lights: emptySet(), baubles: emptySet() };
    const asset: GlyphAsset = {
      key,
      char,
      advance: outline.advance,
      bounds: outline.bounds,
      core,
      foliage: core ? distributeFoliage(outline, core, rng, seed) : FOLIAGE_VARIANTS.map(emptySet),
      snow: core ? distributeSnow(outline, core, rng, seed) : emptySet(),
      ...decorations,
    };
    this.cache.set(key, asset);
    return asset;
  }

  dispose() {
    for (const asset of this.cache.values()) asset.core?.dispose();
    this.cache.clear();
  }
}
