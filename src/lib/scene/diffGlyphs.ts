import type { PlacedGlyph, TextLayoutResult } from "@/types/experience";
import { GROW_DURATION, moveProgress } from "./clock";

export interface DiffState {
  alive: PlacedGlyph[];
  dying: PlacedGlyph[];
  moveStart: number;
  nextId: number;
}

export const emptyDiffState = (): DiffState => ({ alive: [], dying: [], moveStart: -1000, nextId: 1 });

/** Where a glyph is drawn right now, accounting for an in-progress move. */
function visualPosition(g: PlacedGlyph, now: number, moveStart: number, moveDuration: number) {
  const m = moveProgress(now, moveStart, moveDuration);
  return { x: g.fromX + (g.x - g.fromX) * m, y: g.fromY + (g.y - g.fromY) * m };
}

/**
 * Re-arranges the tree for new text. Every letter already on screen is
 * matched to the nearest slot in the new tree that needs the same character,
 * and flies there — so an edit visibly reshuffles the existing branches
 * instead of regrowing the tree. Only surplus letters wither and only missing
 * ones sprout (top row first, so the tree grows downwards).
 */
export function diffGlyphs(
  prev: DiffState,
  layout: TextLayoutResult,
  now: number,
  moveDuration: number,
  stagger: number,
): DiffState {
  const pool = new Map<string, { glyph: PlacedGlyph; x: number; y: number }[]>();
  for (const g of prev.alive) {
    const p = visualPosition(g, now, prev.moveStart, moveDuration);
    const list = pool.get(g.char);
    const entry = { glyph: g, x: p.x, y: p.y };
    if (list) list.push(entry);
    else pool.set(g.char, [entry]);
  }

  let nextId = prev.nextId;
  const seen = new Map<string, number>();
  const alive: PlacedGlyph[] = [];

  for (const lg of layout.glyphs) {
    const occurrence = seen.get(lg.char) ?? 0;
    seen.set(lg.char, occurrence + 1);

    const candidates = pool.get(lg.char);
    if (candidates && candidates.length > 0) {
      let best = 0;
      let bestDist = Infinity;
      candidates.forEach((c, i) => {
        const d = (c.x - lg.x) ** 2 + (c.y - lg.y) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      const [match] = candidates.splice(best, 1);
      alive.push({ ...match.glyph, trunk: lg.trunk, scale: lg.scale, x: lg.x, y: lg.y, fromX: match.x, fromY: match.y });
    } else {
      alive.push({
        id: nextId++,
        char: lg.char,
        variation: occurrence % 2,
        trunk: lg.trunk,
        scale: lg.scale,
        x: lg.x,
        y: lg.y,
        fromX: lg.x,
        fromY: lg.y,
        birth: now + lg.row * stagger,
        death: Infinity,
      });
    }
  }

  const dying = prev.dying.filter((g) => now - g.death < GROW_DURATION);
  for (const list of pool.values()) {
    for (const { glyph, x, y } of list) dying.push({ ...glyph, x, y, fromX: x, fromY: y, death: now });
  }

  return { alive, dying, moveStart: now, nextId };
}

export function allGlyphs(state: DiffState): PlacedGlyph[] {
  return [...state.alive, ...state.dying];
}
