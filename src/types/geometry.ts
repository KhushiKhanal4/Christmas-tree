import type { BufferGeometry, Shape } from "three";

/** A closed glyph contour flattened to a polygon, in em units (y up). */
export type Polygon = Float32Array; // [x0, y0, x1, y1, ...]

export interface GlyphOutline {
  char: string;
  /** Extrudable shapes with counters/holes resolved. */
  shapes: Shape[];
  /** All flattened contours — used for even-odd inside tests. */
  contours: Polygon[];
  advance: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Instance data for one foliage/snow variant, in glyph-local space. */
export interface InstanceSet {
  count: number;
  /** 16 floats per instance, column-major Matrix4. Columns 0-2 are orthogonal. */
  matrices: Float32Array;
  /** 3 floats per instance, linear RGB tint. */
  colors: Float32Array;
  /** 1 float per instance, snow amount 0..1. */
  snow: Float32Array;
  /** 1 float per instance, sprouting delay in seconds. */
  delay: Float32Array;
}

/** Everything needed to draw one letter. Cached per character + variation. */
export interface GlyphAsset {
  key: string;
  char: string;
  advance: number;
  bounds: GlyphOutline["bounds"];
  /** Dark extruded letter body that sits under the foliage. Null for whitespace. */
  core: BufferGeometry | null;
  /** One set per foliage cluster geometry (see FOLIAGE_VARIANTS). */
  foliage: InstanceSet[];
  snow: InstanceSet;
  /** Fairy lights resting on the branch tips. */
  lights: InstanceSet;
  /** Glossy baubles among the branches. */
  baubles: InstanceSet;
}
