import { BufferGeometry, ExtrudeGeometry } from "three";
import type { GlyphOutline } from "@/types/geometry";

/** Physical thickness of the letters, in em. */
export const LETTER_DEPTH = 0.2;

/**
 * Extrudes a glyph outline into the solid letter body. The front face sits at
 * z = 0 and the body extends back to z = -LETTER_DEPTH. A small rounded bevel
 * stops hard edges from peeking through the branches.
 */
export function createExtrudedGlyph(outline: GlyphOutline): BufferGeometry | null {
  if (outline.shapes.length === 0) return null;
  const bevel = 0.018;
  const geometry = new ExtrudeGeometry(outline.shapes, {
    depth: LETTER_DEPTH - bevel * 2,
    curveSegments: 3,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
  });
  // ExtrudeGeometry spans [-bevel, depth + bevel]; move the front face to z = 0.
  geometry.translate(0, 0, -(LETTER_DEPTH - bevel));
  geometry.deleteAttribute("uv");
  geometry.computeBoundingBox();
  return geometry;
}
