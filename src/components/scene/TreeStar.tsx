"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
} from "three";
import type { SceneFrame } from "@/types/experience";
import { STAR_RADIUS } from "@/lib/geometry/createTreeLayout";

/**
 * A classic faceted 3D star: ten outline points around a raised centre on
 * both faces, flat-shaded so every facet catches light as it turns.
 */
function createStarGeometry() {
  const points = 5;
  const depth = STAR_RADIUS * 0.34;
  const outline: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? STAR_RADIUS : STAR_RADIUS * 0.44;
    const a = Math.PI / 2 + (i / (points * 2)) * Math.PI * 2;
    outline.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[(i + 1) % outline.length];
    pos.push(0, 0, depth, ax, ay, 0, bx, by, 0); // front facets
    pos.push(0, 0, -depth, bx, by, 0, ax, ay, 0); // back facets
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals(); // non-indexed → crisp facets
  return geometry;
}

/** Shared, so the frame loop can pulse the glow without touching React state. */
const haloUniforms = { uIntensity: { value: 1 } };

function createHaloMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    // Premultiplied output: on the transparent canvas, straight-alpha additive
    // glow leaves dark semi-opaque pixels (a faint grey square).
    premultipliedAlpha: true,
    uniforms: haloUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uIntensity;
      void main() {
        float d = length(vUv);
        float glow = (exp(-d * d * 9.0) * 0.75 + exp(-d * d * 2.5) * 0.25) * uIntensity * smoothstep(1.0, 0.75, d);
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.36) * glow, glow);
      }
    `,
  });
}

/**
 * A gold star crowning the tree. It turns slowly on its own axis, glows from
 * within (emissive, so no facet ever goes dark), and casts a warm light onto
 * the branches just below it.
 */
export function TreeStar({ frame, reducedMotion }: { frame: SceneFrame | null; reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  const star = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const resources = useMemo(
    () => ({
      geometry: createStarGeometry(),
      material: new MeshStandardMaterial({
        color: new Color("#e8b03c"),
        metalness: 0.35,
        roughness: 0.28,
        emissive: new Color("#ffa22e"),
        emissiveIntensity: 0.7,
        flatShading: true,
      }),
      haloGeometry: new PlaneGeometry(STAR_RADIUS * 6, STAR_RADIUS * 6),
      haloMaterial: createHaloMaterial(),
    }),
    [],
  );
  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
      resources.haloGeometry.dispose();
      resources.haloMaterial.dispose();
    },
    [resources],
  );

  const state = useRef({ scale: 0, init: false, spin: 0 });

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g) return;
    const target = frame?.star;
    const dt = Math.min(delta, 0.1);
    const s = state.current;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    if (target) {
      if (!s.init) {
        g.position.set(target.x, target.y, 0.06);
        s.init = true;
      }
      g.position.x += (target.x - g.position.x) * k;
      g.position.y += (target.y - g.position.y) * k;
    }
    s.scale += ((target ? 1 : 0) - s.scale) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 5));
    g.scale.setScalar(Math.max(1e-4, s.scale));
    g.visible = s.scale > 0.01;
    if (star.current && !reducedMotion) {
      s.spin += dt * 0.9;
      star.current.rotation.y = s.spin;
      star.current.rotation.z = Math.sin(clock.elapsedTime * 0.6) * 0.06;
    }
    const pulse = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(clock.elapsedTime * 1.6);
    haloUniforms.uIntensity.value = pulse;
    if (light.current) light.current.intensity = 2.2 * pulse * s.scale;
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={resources.haloGeometry} material={resources.haloMaterial} position-z={-0.2} />
      <pointLight ref={light} color="#ffc46b" intensity={2.2} distance={STAR_RADIUS * 9} decay={1.6} position={[0, -0.1, 0.5]} />
      <group ref={star}>
        <mesh geometry={resources.geometry} material={resources.material} />
      </group>
    </group>
  );
}
