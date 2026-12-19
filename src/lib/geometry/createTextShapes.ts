import { Path, Shape, ShapeUtils, Vector2 } from "three";
import type { Font, Glyph } from "opentype.js";
import type { GlyphOutline, Polygon } from "@/types/geometry";

const CURVE_DIVISIONS = 8;

interface Contour {
  path: Path;
  points: Vector2[];
  area: number;
}

/**
 * Converts an OpenType glyph into Three.js shapes (1 unit = 1 em, y up).
 *
 * Winding conventions differ between TrueType and CFF fonts, so instead of
 * trusting a direction we treat the largest contour's winding as "outer" and
 * attach every opposite-wound contour as a hole of the smallest outer contour
 * that contains it. This keeps counters in a, e, o, B, 8 … open.
 */
export function createGlyphOutline(font: Font, glyph: Glyph, char: string): GlyphOutline {
  const scale = 1 / font.unitsPerEm;
  const commands = glyph.getPath(0, 0, 1).commands;
  const contours: Contour[] = [];
  let current: Path | null = null;

  const close = () => {
    if (!current) return;
    const points = current.getPoints(CURVE_DIVISIONS);
    if (points.length > 2) {
      contours.push({ path: current, points, area: ShapeUtils.area(points) });
    }
    current = null;
  };

  // opentype returns y-down coordinates already scaled to fontSize = 1.
  for (const cmd of commands) {
    switch (cmd.type) {
      case "M":
        close();
        current = new Path();
        current.moveTo(cmd.x, -cmd.y);
        break;
      case "L":
        current?.lineTo(cmd.x, -cmd.y);
        break;
      case "Q":
        current?.quadraticCurveTo(cmd.x1, -cmd.y1, cmd.x, -cmd.y);
        break;
      case "C":
        current?.bezierCurveTo(cmd.x1, -cmd.y1, cmd.x2, -cmd.y2, cmd.x, -cmd.y);
        break;
      case "Z":
        close();
        break;
    }
  }
  close();

  const advance = (glyph.advanceWidth ?? 0) * scale;
  const flat: Polygon[] = contours.map((c) => toPolygon(c.points));

  if (contours.length === 0) {
    return { char, shapes: [], contours: [], advance, bounds: { minX: 0, minY: 0, maxX: advance, maxY: 0 } };
  }

  const dominant = contours.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a));
  const outerSign = Math.sign(dominant.area);
  const outers = contours.filter((c) => Math.sign(c.area) === outerSign);
  const holes = contours.filter((c) => Math.sign(c.area) !== outerSign);

  const shapes = new Map<Contour, Shape>();
  for (const outer of outers) {
    const shape = new Shape();
    shape.curves = outer.path.curves;
    shape.currentPoint.copy(outer.path.currentPoint);
    shapes.set(outer, shape);
  }

  for (const hole of holes) {
    const probe = hole.points[0];
    const parent = outers
      .filter((o) => pointInPolygon(probe.x, probe.y, toPolygon(o.points)))
      .sort((a, b) => Math.abs(a.area) - Math.abs(b.area))[0];
    if (parent) shapes.get(parent)!.holes.push(hole.path);
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) {
    for (const p of c.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }

  return { char, shapes: [...shapes.values()], contours: flat, advance, bounds: { minX, minY, maxX, maxY } };
}

function toPolygon(points: Vector2[]): Polygon {
  const out = new Float32Array(points.length * 2);
  points.forEach((p, i) => {
    out[i * 2] = p.x;
    out[i * 2 + 1] = p.y;
  });
  return out;
}

export function pointInPolygon(x: number, y: number, poly: Polygon): boolean {
  let inside = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2], yi = poly[i * 2 + 1];
    const xj = poly[j * 2], yj = poly[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Even-odd inside test against every contour of a glyph. */
export function pointInGlyph(x: number, y: number, outline: GlyphOutline): boolean {
  let crossings = 0;
  for (const c of outline.contours) if (pointInPolygon(x, y, c)) crossings++;
  return crossings % 2 === 1;
}
