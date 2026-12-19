"use client";

import { LETTER_DEPTH } from "@/lib/geometry/createExtrudedText";

/**
 * An invisible wall just behind the letters that only shows the shadows
 * falling on it. The typography reads as a dimensional piece mounted in front
 * of the off-white page — and it works for any number of lines, with no
 * floor for descenders to sink into.
 */
export function ShadowGround() {
  return (
    <mesh position={[0, 0, -LETTER_DEPTH - 0.16]} receiveShadow>
      <planeGeometry args={[120, 120]} />
      <shadowMaterial color="#16301f" opacity={0.07} transparent depthWrite={false} />
    </mesh>
  );
}
