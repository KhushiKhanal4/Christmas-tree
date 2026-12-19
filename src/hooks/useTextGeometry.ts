"use client";

import { useEffect, useRef, useState } from "react";
import type { Font } from "opentype.js";
import type { SceneFrame } from "@/types/experience";
import { loadDisplayFont } from "@/lib/geometry/loadFont";
import { sanitizeText } from "@/lib/geometry/sanitizeText";
import { createTreeLayout } from "@/lib/geometry/createTreeLayout";
import { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { allGlyphs, diffGlyphs, emptyDiffState, type DiffState } from "@/lib/scene/diffGlyphs";
import { MOVE_DURATION, sceneTime } from "@/lib/scene/clock";
import { useExperienceStore } from "@/store/experienceStore";

const WARM_UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?.,'&";

/** Delay between tree rows when new letters sprout, top row first. */
const ROW_STAGGER = 0.035;

/**
 * Turns the current text into a SceneFrame: the text flowed into a Christmas
 * tree, with each letter sprouting, flying to a new slot, or withering. Heavy per-letter work is cached
 * in a GlyphLibrary, so a keystroke usually costs only a re-layout. A short
 * debounce applies only when an uncached letter has to be generated.
 */
export function useTextGeometry(text: string, reducedMotion: boolean) {
  const [font, setFont] = useState<Font | null>(null);
  const [library, setLibrary] = useState<GlyphLibrary | null>(null);
  const [frame, setFrame] = useState<SceneFrame | null>(null);
  const diffRef = useRef<DiffState>(emptyDiffState());
  const versionRef = useRef(0);
  const setStatus = useExperienceStore((s) => s.setStatus);
  const setHasUnsupported = useExperienceStore((s) => s.setHasUnsupported);

  // Load the font once and own the glyph cache for the lifetime of the scene.
  useEffect(() => {
    let cancelled = false;
    let lib: GlyphLibrary | null = null;
    loadDisplayFont()
      .then((f) => {
        if (cancelled) return;
        lib = new GlyphLibrary(f);
        setFont(f);
        setLibrary(lib);
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
      lib?.dispose();
    };
  }, [setStatus]);

  // Generate common letters while the browser is idle so typing stays instant.
  useEffect(() => {
    if (!library || !font) return;
    const chars = [...WARM_UP];
    let handle = 0;
    const idle =
      window.requestIdleCallback ?? ((cb: IdleRequestCallback) => window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 8 } as IdleDeadline), 120));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    let i = 0;
    const step: IdleRequestCallback = (deadline) => {
      while (i < chars.length * 2 && deadline.timeRemaining() > 6) {
        const ch = chars[i % chars.length];
        if (font.charToGlyph(ch).index !== 0) library.get(ch, Math.floor(i / chars.length));
        i++;
      }
      if (i < chars.length * 2) handle = idle(step);
    };
    handle = idle(step);
    return () => cancel(handle);
  }, [library, font]);

  useEffect(() => {
    if (!font || !library) return;
    const { text: clean, hadUnsupported } = sanitizeText(font, text);
    setHasUnsupported(hadUnsupported);
    const moveDuration = reducedMotion ? 0 : MOVE_DURATION;

    const allCached = [...clean].every((c) => c === " " || library.has(c, 0));
    // Withered letters are already scaled to nothing in the shader; they are
    // dropped on the next edit rather than with an extra GPU re-upload.
    const build = () => {
      const layout = createTreeLayout(font, clean);
      const now = sceneTime();
      const next = diffGlyphs(diffRef.current, layout, now, moveDuration, reducedMotion ? 0 : ROW_STAGGER);
      diffRef.current = next;
      setFrame({
        glyphs: allGlyphs(next),
        bounds: layout.bounds,
        star: layout.star,
        trunk: layout.trunk,
        version: ++versionRef.current,
        moveStart: next.moveStart,
      });
      setStatus("ready");
    };

    const timer = window.setTimeout(build, allCached ? 0 : 40);
    return () => window.clearTimeout(timer);
  }, [font, library, text, reducedMotion, setHasUnsupported, setStatus]);

  return { frame, library };
}
