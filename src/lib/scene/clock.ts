/**
 * Single time base shared by the CPU (diffing, reflow) and the shaders
 * (growth, withering, sway), so both always agree on animation progress.
 */
const epoch = typeof performance !== "undefined" ? performance.now() : 0;

export const sceneTime = () => (performance.now() - epoch) / 1000;

/** Sentinel times: "grown long ago" and "never dies". */
export const LONG_AGO = -1000;
export const NEVER = 1e6;

export const GROW_DURATION = 0.45;
export const MOVE_DURATION = 0.5;

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Mirror of the shader's reflow easing — used to find where a glyph is mid-move. */
export function moveProgress(now: number, moveStart: number, duration: number) {
  if (duration <= 0) return 1;
  return easeInOutCubic(Math.min(1, Math.max(0, (now - moveStart) / duration)));
}
