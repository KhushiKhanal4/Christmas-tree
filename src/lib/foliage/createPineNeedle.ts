import { Color, Vector3 } from "three";

/** Growable vertex buffers shared by needle, stem and snow builders. */
export class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];

  vertex(p: Vector3, n: Vector3, c: Color) {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(c.r, c.g, c.b);
  }

  /** Flat-shaded triangle whose normal is softened towards `soften`. */
  triangle(a: Vector3, b: Vector3, c: Vector3, ca: Color, cb: Color, cc: Color, soften?: Vector3, amount = 0) {
    const n = _n.subVectors(b, a).cross(_m.subVectors(c, a)).normalize();
    if (soften && amount > 0) n.lerp(soften, amount).normalize();
    this.vertex(a, n, ca);
    this.vertex(b, n, cb);
    this.vertex(c, n, cc);
  }
}

const _n = new Vector3();
const _m = new Vector3();
const _side = new Vector3();
const _up = new Vector3();
const _tip = new Vector3();
const _mid = new Vector3();
const _l = new Vector3();
const _r = new Vector3();
const _top = new Vector3();
const _base = new Color();
const _tipC = new Color();
const _under = new Color();
const _midC = new Color();

export interface NeedleOptions {
  base: Vector3;
  /** Unit direction the needle points in. */
  direction: Vector3;
  /** Rough "sky" direction of the twig — the flat needle face turns towards it. */
  up: Vector3;
  length: number;
  width: number;
  baseColor: Color;
  tipColor: Color;
  /** Pale, waxy underside colour (fir needles have silver stomata bands). */
  undersideColor: Color;
}

/**
 * A single fir needle: a flat blade with a raised mid-rib, 6 triangles.
 * The blade's upper face catches light, the underside is paler — at a
 * distance that contrast is what makes foliage read as real fir.
 */
export function appendNeedle(builder: MeshBuilder, o: NeedleOptions) {
  const { base, direction, length, width } = o;

  // Blade plane: side axis perpendicular to direction and to up.
  _side.crossVectors(direction, o.up);
  if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0).cross(direction);
  _side.normalize();
  _up.crossVectors(_side, direction).normalize();

  _tip.copy(base).addScaledVector(direction, length);
  _mid.copy(base).addScaledVector(direction, length * 0.42);
  _l.copy(_mid).addScaledVector(_side, width * 0.5);
  _r.copy(_mid).addScaledVector(_side, -width * 0.5);
  _top.copy(_mid).addScaledVector(_up, width * 0.28);

  _base.copy(o.baseColor);
  _tipC.copy(o.tipColor);
  _midC.copy(o.baseColor).lerp(o.tipColor, 0.55);
  _under.copy(o.undersideColor);

  // Upper face — two triangles meeting at the raised rib.
  builder.triangle(base, _l, _top, _base, _midC, _midC, _up, 0.35);
  builder.triangle(_top, _l, _tip, _midC, _midC, _tipC, _up, 0.35);
  builder.triangle(base, _top, _r, _base, _midC, _midC, _up, 0.35);
  builder.triangle(_top, _tip, _r, _midC, _tipC, _midC, _up, 0.35);
  // Underside — flat and paler.
  builder.triangle(base, _tip, _l, _base, _tipC, _under);
  builder.triangle(base, _r, _tip, _base, _under, _tipC);
}
