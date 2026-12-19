"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { TextLayoutResult } from "@/types/experience";

interface CameraControllerProps {
  bounds: TextLayoutResult["bounds"] | null;
  fill: number;
  reducedMotion: boolean;
}

/** Foliage sticks out past the glyph outlines; keep it inside the frame. */
const FOLIAGE_MARGIN = 0.32;
const ELEVATION = 0.17; // radians — a slightly raised, front-facing view

const _desired = new Vector3();

/**
 * Frames the text automatically for any length and viewport, easing between
 * framings so edits never jolt the view. The pointer adds a few degrees of
 * parallax — enough to reveal the depth of the letters, not enough to
 * disturb reading.
 */
export function CameraController({ bounds, fill, reducedMotion }: CameraControllerProps) {
  const pointer = useRef({ x: 0, y: 0 });
  const smooth = useRef<{ target: Vector3; dist: number; px: number; py: number } | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      pointer.current = { x: 0, y: 0 };
      return;
    }
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onLeave = () => (pointer.current = { x: 0, y: 0 });
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [reducedMotion]);

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const size = state.size;
    const b = bounds ?? { minX: -1, maxX: 1, minY: -0.4, maxY: 0.4 };
    const w = Math.max(1.2, b.maxX - b.minX) + FOLIAGE_MARGIN;
    const h = Math.max(0.6, b.maxY - b.minY) + FOLIAGE_MARGIN;
    const tanV = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const aspect = size.width / Math.max(1, size.height);
    const dist = Math.max(h / 2 / tanV, w / 2 / (tanV * aspect)) / fill + 0.4;
    const target = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, -0.12);

    if (!smooth.current) {
      // Begin slightly further away and settle in.
      smooth.current = { target: target.clone(), dist: dist * (reducedMotion ? 1 : 1.18), px: 0, py: 0 };
    }
    const s = smooth.current;
    const dt = Math.min(delta, 0.1);
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
    s.target.lerp(target, k);
    s.dist += (dist - s.dist) * k;
    const kp = reducedMotion ? 1 : 1 - Math.exp(-dt * 2);
    s.px += (pointer.current.x - s.px) * kp;
    s.py += (pointer.current.y - s.py) * kp;

    const yaw = s.px * 0.06;
    const pitch = ELEVATION - s.py * 0.025;
    _desired.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.copy(s.target).addScaledVector(_desired, s.dist);
    camera.lookAt(s.target);
    camera.near = Math.max(0.05, s.dist * 0.05);
    camera.far = s.dist * 6 + 20;
    camera.updateProjectionMatrix();
  });

  return null;
}
