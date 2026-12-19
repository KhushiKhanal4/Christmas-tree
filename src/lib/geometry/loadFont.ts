import { parse, type Font } from "opentype.js";

/** Archivo Black — SIL Open Font License 1.1 (see public/fonts/OFL-ArchivoBlack.txt). */
export const DISPLAY_FONT_URL = "/fonts/ArchivoBlack-Regular.ttf";

let fontPromise: Promise<Font> | null = null;

export function loadDisplayFont(): Promise<Font> {
  if (!fontPromise) {
    fontPromise = fetch(DISPLAY_FONT_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Font request failed: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buffer) => parse(buffer))
      .catch((error) => {
        fontPromise = null; // allow a retry on next mount
        throw error;
      });
  }
  return fontPromise;
}
