"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { DirectionalLight, Object3D, PMREMGenerator, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { TextLayoutResult } from "@/types/experience";

const KEY_DIRECTION = new Vector3(-0.42, 0.72, 0.56).normalize();

/**
 * Soft studio lighting: a large warm key from upper left that casts the
 * needle-level shadows, a cool fill, a rim light that outlines the branches,
 * and a neutral room environment for gentle highlights on the needles.
 */
export function Lighting({ bounds, quality }: { bounds: TextLayoutResult["bounds"] | null; quality: "high" | "low" }) {
  const get = useThree((s) => s.get);
  const key = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);

  useEffect(() => {
    const { gl, scene } = get();
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [get]);

  // Fit the shadow camera tightly around the text for crisp needle shadows.
  useLayoutEffect(() => {
    const light = key.current;
    if (!light) return;
    const b = bounds ?? { minX: -1, maxX: 1, minY: -0.5, maxY: 0.5 };
    const center = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0);
    const radius = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + 0.8;
    target.position.copy(center);
    target.updateMatrixWorld();
    light.position.copy(center).addScaledVector(KEY_DIRECTION, radius + 6);
    const cam = light.shadow.camera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = 0.5;
    cam.far = radius * 2 + 10;
    cam.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  }, [bounds, target]);

  const mapSize = quality === "high" ? 1024 : 512;

  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={["#fbfaf2", "#46553f", 1.35]} />
      <directionalLight
        ref={key}
        target={target}
        color="#fff3e0"
        intensity={2.9}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.006}
        shadow-radius={8}
      />
      <directionalLight position={[6, 1.5, 5]} color="#dde8ff" intensity={0.5} />
      <directionalLight position={[1, 5, -7]} color="#ffffff" intensity={1.1} />
    </>
  );
}
