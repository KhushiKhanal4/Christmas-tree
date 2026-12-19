import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from "three";
import { createRng } from "@/lib/utils/seededRandom";

const SIZE = 256;
let texture: DataTexture | null = null;

/**
 * A tileable texture of densely overlapping fir needles, drawn procedurally
 * once: hundreds of short tapered strokes at varied angles over a deep green
 * ground, lighter at their tips. Sampling it costs two texture reads per pixel
 * instead of layered noise — the difference between smooth and stuttering
 * edits on modest GPUs.
 */
export function getNeedleTexture(): DataTexture {
  if (texture) return texture;
  const rng = createRng(1225);
  const data = new Uint8Array(SIZE * SIZE * 4);
  // Deep, slightly mottled ground.
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = rng() * 6;
    data[i * 4] = 14 + v;
    data[i * 4 + 1] = 48 + v * 2;
    data[i * 4 + 2] = 26 + v;
    data[i * 4 + 3] = 255;
  }

  const plot = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    const xi = ((Math.round(x) % SIZE) + SIZE) % SIZE;
    const yi = ((Math.round(y) % SIZE) + SIZE) % SIZE;
    const o = (yi * SIZE + xi) * 4;
    data[o] = data[o] + (r - data[o]) * a;
    data[o + 1] = data[o + 1] + (g - data[o + 1]) * a;
    data[o + 2] = data[o + 2] + (b - data[o + 2]) * a;
  };

  // Needles: later strokes sit on top, so shade them progressively lighter
  // for a sense of depth (inner needles dark, outer ones catching light).
  const count = 1400;
  for (let n = 0; n < count; n++) {
    const depth = n / count;
    const x0 = rng() * SIZE;
    const y0 = rng() * SIZE;
    const angle = rng() * Math.PI * 2;
    const length = 9 + rng() * 14;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const fresh = rng() < 0.18;
    const base = 0.35 + depth * 0.65;
    for (let s = 0; s <= length; s++) {
      const t = s / length;
      const shade = base * (0.55 + 0.45 * t); // darker at the base of each needle
      const r = (fresh ? 96 : 40) * shade;
      const g = (fresh ? 168 : 128) * shade;
      const b = (fresh ? 70 : 62) * shade;
      const x = x0 + dx * s;
      const y = y0 + dy * s;
      plot(x, y, r, g, b, 0.9);
      if (t < 0.7) plot(x - dy * 0.7, y + dx * 0.7, r * 0.8, g * 0.8, b * 0.8, 0.5);
    }
  }

  texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
