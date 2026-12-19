"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, CylinderGeometry, Float32BufferAttribute, Group, MeshLambertMaterial } from "three";
import type { SceneFrame } from "@/types/experience";
import { TRUNK_HEIGHT, TRUNK_RADIUS } from "@/lib/geometry/createTreeLayout";
import { createRng, valueNoise2D } from "@/lib/utils/seededRandom";

/** A tapered trunk with bark-like vertical grain baked into vertex colours. */
function createTrunkGeometry() {
  const geometry = new CylinderGeometry(TRUNK_RADIUS * 0.82, TRUNK_RADIUS, TRUNK_HEIGHT, 48, 12, false);
  const pos = geometry.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const dark = new Color("#2f1f14");
  const light = new Color("#6b4a31");
  const c = new Color();
  const rng = createRng(7);
  const jitter = Array.from({ length: 64 }, () => rng());
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    // Long vertical furrows with a little waviness — reads as bark.
    const grain = valueNoise2D(angle * 7 + y * 1.5, y * 1.2, 3);
    const fine = jitter[Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 63)];
    const r = 1 + (grain - 0.5) * 0.12;
    pos.setXYZ(i, x * r, y, z * r);
    c.copy(dark).lerp(light, Math.min(1, grain * 0.85 + fine * 0.25));
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** The wooden trunk beneath the tree, gliding with the layout. */
export function TreeTrunk({ frame, reducedMotion }: { frame: SceneFrame | null; reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  const resources = useMemo(
    () => ({ geometry: createTrunkGeometry(), material: new MeshLambertMaterial({ vertexColors: true }) }),
    [],
  );
  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );
  const state = useRef({ scale: 0, init: false });

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const target = frame?.trunk;
    const dt = Math.min(delta, 0.1);
    const s = state.current;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    if (target) {
      if (!s.init) {
        g.position.set(target.x, target.y, -0.1);
        s.init = true;
      }
      g.position.x += (target.x - g.position.x) * k;
      g.position.y += (target.y - g.position.y) * k;
    }
    s.scale += ((target ? 1 : 0) - s.scale) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 5));
    g.scale.set(1, Math.max(1e-4, s.scale), 1);
    g.visible = s.scale > 0.01;
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={resources.geometry} material={resources.material} castShadow receiveShadow />
    </group>
  );
}
