import type { Font } from "opentype.js";

export const MAX_TEXT_LENGTH = 32;

export interface SanitizedText {
  text: string;
  hadUnsupported: boolean;
}

/**
 * Removes characters the display font cannot draw, collapses whitespace and
 * clamps length. Everything downstream can assume every char has a glyph.
 */
export function sanitizeText(font: Font, raw: string): SanitizedText {
  let hadUnsupported = false;
  let out = "";
  for (const ch of Array.from(raw.replace(/\s+/g, " "))) {
    if (ch === " ") {
      if (out.length > 0 && !out.endsWith(" ")) out += " ";
      continue;
    }
    const glyph = font.charToGlyph(ch);
    if (!glyph || glyph.index === 0 || ch.length > 1) {
      hadUnsupported = true;
      continue;
    }
    out += ch;
  }
  return { text: out.trim().slice(0, MAX_TEXT_LENGTH), hadUnsupported };
}
