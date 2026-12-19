"use client";

import { useEffect, useState } from "react";
import type { QualityTier } from "@/types/experience";

export interface ResponsiveScene {
  quality: QualityTier;
  /** Max foliage sprigs drawn at once. */
  budget: number;
  dpr: [number, number];
  reducedMotion: boolean;
  /** Portion of the canvas the text block may fill. */
  fill: number;
}

function evaluate(): ResponsiveScene {
  if (typeof window === "undefined") {
    return { quality: "high", budget: 5200, dpr: [1, 1.25], reducedMotion: false, fill: 0.86 };
  }
  const small = window.innerWidth < 768;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const weakCpu = (navigator.hardwareConcurrency ?? 8) <= 4;
  const low = small || coarse || weakCpu;
  return {
    quality: low ? "low" : "high",
    budget: low ? 2600 : 5200,
    dpr: [1, 1.25],
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    fill: small ? 0.92 : 0.86,
  };
}

/** Device-dependent quality and framing settings; updates on resize. */
export function useResponsiveScene(): ResponsiveScene {
  const [state, setState] = useState<ResponsiveScene>(evaluate);

  useEffect(() => {
    const update = () =>
      setState((prev) => {
        const next = evaluate();
        return prev.quality === next.quality && prev.reducedMotion === next.reducedMotion && prev.fill === next.fill
          ? prev
          : next;
      });
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    window.addEventListener("resize", update);
    motion.addEventListener("change", update);
    return () => {
      window.removeEventListener("resize", update);
      motion.removeEventListener("change", update);
    };
  }, []);

  return state;
}
