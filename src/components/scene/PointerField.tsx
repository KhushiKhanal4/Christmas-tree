"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { growthUniforms } from "@/lib/materials/growthShader";

const plane = new Plane(new Vector3(0, 0, 1), -0.04); // just in front of the letter faces
const raycaster = new Raycaster();
const hit = new Vector3();
const ndc = new Vector2();

/**
 * Projects the pointer onto the tree and feeds the foliage shader, so moving
 * the cursor (or a finger) across the letters brushes the branches aside.
 * Strength builds while the hand moves and fades when it rests, letting the
 * sprigs spring back.
 */
export function PointerField({ enabled }: { enabled: boolean }) {
  const last = useRef({ x: NaN, y: NaN, px: NaN, py: NaN, movedAt: -1, init: false });

  useFrame((state, delta) => {
    const u = growthUniforms;
    const dt = Math.max(1e-3, Math.min(delta, 0.1));
    const now = state.clock.elapsedTime;
    const l = last.current;

    if (enabled) {
      ndc.set(state.pointer.x, state.pointer.y);
      raycaster.setFromCamera(ndc, state.camera);
      if (raycaster.ray.intersectPlane(plane, hit)) {
        // Movement is judged from the cursor itself: the camera eases with
        // parallax, which shifts the projected point even when the hand rests.
        const handMoved = state.pointer.x !== l.px || state.pointer.y !== l.py;
        l.px = state.pointer.x;
        l.py = state.pointer.y;
        if (l.init && handMoved) {
          const vx = (hit.x - l.x) / dt;
          const vy = (hit.y - l.y) / dt;
          const kv = 1 - Math.exp(-dt * 14);
          u.uPointerVel.value.x += (vx - u.uPointerVel.value.x) * kv;
          u.uPointerVel.value.y += (vy - u.uPointerVel.value.y) * kv;
          l.movedAt = now;
        }
        u.uPointer.value.copy(hit);
        l.x = hit.x;
        l.y = hit.y;
        l.init = true;
      }
    }

    const moving = enabled && now - l.movedAt < 0.12;
    const target = moving ? 1 : 0;
    const rate = moving ? 10 : 2.2; // quick to respond, slow to settle back
    u.uPointerStrength.value += (target - u.uPointerStrength.value) * (1 - Math.exp(-dt * rate));
    if (!moving) u.uPointerVel.value.multiplyScalar(Math.exp(-dt * 3));
  });

  return null;
}
