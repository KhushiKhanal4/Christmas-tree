import type { Font, Glyph } from "opentype.js";
import type { TextLayoutResult } from "@/types/experience";

const TRACKING = 0.06;
/** Extra air between words so each one reads as a whole. */
const WORD_GAP_EXTRA = 0.22;
/** Letter size grows steadily from tip to base, like a tree seen in perspective. */
const TIP_SCALE = 0.7;
const BASE_SCALE = 1.0;
/** How far a row may be resized to land exactly on the tree's outline. */
const FIT_RANGE = 0.14;
/** Each tier starts at this fraction of its own bottom width, then flares out. */
const TIER_TOP = 0.5;
/** Keeps the tree affordable: fewer rows for long words. */
const MAX_GLYPHS = 220;
/** Height : width of the foliage, like a real fir. */
const TREE_ASPECT = 1.1;
/** Average vertical step between rows, in em. */
const AVG_ROW_STEP = 0.8;
export const STAR_RADIUS = 0.5;
const STAR_GAP = 0.14;
export const TRUNK_HEIGHT = 0.95;
export const TRUNK_RADIUS = 0.38;

interface Word {
  chars: { char: string; glyph: Glyph; offset: number }[];
  width: number;
}

interface Row {
  words: Word[];
  /** Laid-out width at scale 1, including justified word gaps. */
  width: number;
  /** Space between words at scale 1 — widened to justify the row. */
  gap: number;
  scale: number;
}

function measureWord(font: Font, token: string, scale: number): Word {
  const chars: Word["chars"] = [];
  let x = 0;
  let prev: Glyph | null = null;
  for (const ch of token) {
    const glyph = font.charToGlyph(ch);
    if (prev) x += font.getKerningValue(prev, glyph) * scale;
    chars.push({ char: ch, glyph, offset: x });
    x += (glyph.advanceWidth ?? 0) * scale + TRACKING;
    prev = glyph;
  }
  return { chars, width: x - TRACKING };
}

/**
 * Plans a fir silhouette in whole words. Rows are grouped into stacked tiers;
 * within a tier the word count grows towards the tree's triangular envelope,
 * and each new tier starts at about half its bottom width — the stepped
 * outline that makes a Christmas tree recognisable. Each row is then scaled
 * a little (within a narrow range) so it lands on that outline exactly, on
 * top of a gentle size progression from tip to base.
 */
function buildRows(words: Word[], wordGap: number, baseWords: number, totalRows: number) {
  const tierCount = totalRows >= 10 ? 4 : 3;
  const unit = wordUnit(words, wordGap);

  // Spread the rows over the tiers; lower tiers take any extra rows.
  const perTier = Array.from({ length: tierCount }, (_, tier) =>
    Math.floor(totalRows / tierCount) + (tier >= tierCount - (totalRows % tierCount) ? 1 : 0),
  );

  const rows: Row[] = [];
  let pos = 0;
  let glyphCount = 0;
  let r = 0;
  for (let tier = 0; tier < tierCount; tier++) {
    const bottom = 1 + (baseWords - 1) * ((tier + 1) / tierCount); // in words
    const top = tier === 0 ? 0.9 : Math.max(1, bottom * TIER_TOP);
    const rowsPerTier = perTier[tier];
    for (let i = 0; i < rowsPerTier; i++, r++) {
      const u = rowsPerTier === 1 ? 1 : i / (rowsPerTier - 1);
      const targetWords = top + (bottom - top) * u;
      const n = r === 0 ? 1 : Math.max(1, Math.round(targetWords));
      const chosen: Word[] = [];
      let natural = 0;
      for (let k = 0; k < n; k++) {
        const word = words[(pos + k) % words.length];
        natural += (k ? wordGap : 0) + word.width;
        chosen.push(word);
      }
      const t = totalRows === 1 ? 1 : r / (totalRows - 1);
      const perspective = TIP_SCALE + (BASE_SCALE - TIP_SCALE) * t;
      const fit = Math.min(1 + FIT_RANGE, Math.max(1 - FIT_RANGE, (targetWords * unit - wordGap) / natural));
      rows.push({ words: chosen, width: natural, gap: wordGap, scale: perspective * fit });
      pos += n;
      glyphCount += chosen.reduce((sum, w) => sum + w.chars.length, 0);
    }
  }
  return { rows, glyphCount };
}

/** Width one average word occupies in a row, including its gap. */
function wordUnit(words: Word[], wordGap: number) {
  return words.reduce((s, w) => s + w.width, 0) / words.length + wordGap;
}

/**
 * Stacks the typed words — repeated as needed, never split — into a Christmas
 * tree: one small word at the tip, rows widening smoothly to the base, a
 * wooden trunk below and a star on top.
 */
export function createTreeLayout(font: Font, text: string): TextLayoutResult {
  const empty = { glyphs: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, lines: 0, star: null, trunk: null };
  const source = text.trim();
  if (!source) return empty;

  const unit = 1 / font.unitsPerEm;
  const wordGap = (font.charToGlyph(" ").advanceWidth ?? font.unitsPerEm * 0.25) * unit + WORD_GAP_EXTRA;
  const words = source.split(/\s+/).map((t) => measureWord(font, t, unit));

  // As many words across the base as the glyph budget allows: more words per
  // row means a smoother, more tree-like outline.
  // Of every base width / row count that fits the glyph budget, choose the
  // one closest to a fir's proportions (taller than wide); ties go to the
  // wider base, whose outline is smoother.
  const unitWidth = wordUnit(words, wordGap);
  let built: ReturnType<typeof buildRows> | null = null;
  let bestScore = Infinity;
  for (let baseWords = 5; baseWords >= 3; baseWords--) {
    for (let rowCount = 20; rowCount >= 10; rowCount -= 2) {
      const candidate = buildRows(words, wordGap, baseWords, rowCount);
      if (candidate.glyphCount > MAX_GLYPHS) continue;
      const aspect = (rowCount * AVG_ROW_STEP) / (baseWords * unitWidth);
      const score = Math.abs(Math.log(aspect / TREE_ASPECT)) - baseWords * 0.01;
      if (score < bestScore) {
        bestScore = score;
        built = candidate;
      }
    }
  }
  for (let rowCount = 16; !built; rowCount -= 2) {
    const candidate = buildRows(words, wordGap, 2, rowCount);
    if (candidate.glyphCount <= MAX_GLYPHS || rowCount <= 6) built = candidate;
  }
  const { rows } = built;

  const glyphs: TextLayoutResult["glyphs"] = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let index = 0;
  let baseline = 0;

  rows.forEach((row, r) => {
    // Room for the previous row's descenders plus this row's capitals.
    // Packed tightly — the branches of neighbouring rows interlock.
    if (r > 0) baseline -= 0.2 * rows[r - 1].scale + 0.72 * row.scale;
    const s = row.scale;
    let x = (-row.width * s) / 2;
    for (const word of row.words) {
      for (const c of word.chars) {
        const gx = x + c.offset * s;
        glyphs.push({ char: c.char, textIndex: index++, x: gx, y: baseline, scale: s, row: r, trunk: false });
        const bb = c.glyph.getBoundingBox();
        if (bb.x1 !== bb.x2) {
          minX = Math.min(minX, gx + bb.x1 * unit * s);
          maxX = Math.max(maxX, gx + bb.x2 * unit * s);
          minY = Math.min(minY, baseline + bb.y1 * unit * s);
          maxY = Math.max(maxY, baseline + bb.y2 * unit * s);
        }
      }
      x += (word.width + row.gap) * s;
    }
  });

  if (!Number.isFinite(minX)) return empty;

  // The star crowns the tip word.
  const tipScale = rows[0].scale;
  const tip = glyphs.filter((g) => g.row === 0);
  const tipTop = Math.max(...tip.map((g) => g.y + font.charToGlyph(g.char).getBoundingBox().y2 * unit * tipScale));
  const star = { x: 0, y: tipTop + STAR_GAP + STAR_RADIUS };
  maxY = Math.max(maxY, star.y + STAR_RADIUS);

  // The trunk stands just below the last row.
  const trunk = { x: 0, y: baseline - 0.14 - TRUNK_HEIGHT / 2 };
  minY = Math.min(minY, trunk.y - TRUNK_HEIGHT / 2);

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  for (const g of glyphs) {
    g.x -= cx;
    g.y -= cy;
  }
  return {
    glyphs,
    bounds: { minX: minX - cx, minY: minY - cy, maxX: maxX - cx, maxY: maxY - cy },
    lines: rows.length,
    star: { x: star.x - cx, y: star.y - cy },
    trunk: { x: trunk.x - cx, y: trunk.y - cy },
  };
}
