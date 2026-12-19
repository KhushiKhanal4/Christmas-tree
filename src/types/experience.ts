export type SceneStatus = "loading" | "ready" | "error";

export type QualityTier = "high" | "low";

/** A glyph as placed in the current layout. */
export interface PlacedGlyph {
  /** Stable identity across edits — lets unchanged letters keep their state. */
  id: number;
  char: string;
  /** Which seeded variation of this character to use (0 or 1). */
  variation: number;
  /** Part of the tree's trunk rather than its branches. */
  trunk: boolean;
  /** Size of the letter relative to 1 em (rows shrink towards the tip). */
  scale: number;
  x: number;
  y: number;
  /** Visual position at the moment of the last edit, for smooth reflow. */
  fromX: number;
  fromY: number;
  /** Seconds (scene clock) when the glyph started growing. */
  birth: number;
  /** Seconds when the glyph started withering, or Infinity while alive. */
  death: number;
}

export interface TextLayoutResult {
  glyphs: { char: string; textIndex: number; x: number; y: number; scale: number; row: number; trunk: boolean }[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  lines: number;
  /** Where the star sits, just above the tip of the tree. */
  star: { x: number; y: number } | null;
  /** Centre of the wooden trunk below the bottom row. */
  trunk: { x: number; y: number } | null;
}

export interface SceneFrame {
  glyphs: PlacedGlyph[];
  bounds: TextLayoutResult["bounds"];
  star: TextLayoutResult["star"];
  trunk: TextLayoutResult["trunk"];
  /** Increments for every rebuild; used to resync GPU buffers. */
  version: number;
  /** Scene clock time when glyphs began moving to their new positions. */
  moveStart: number;
}
