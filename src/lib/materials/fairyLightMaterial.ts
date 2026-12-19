import { AdditiveBlending, ShaderMaterial } from "three";
import { growthUniforms } from "./growthShader";

/**
 * Camera-facing glowing bulbs: a bright core with a soft warm halo, drawn
 * additively. Each bulb twinkles on its own slow rhythm. Sprouting and
 * gliding use the same per-instance attributes and timing as the foliage.
 */
export function createFairyLightMaterial() {
  return new ShaderMaterial({
    uniforms: { ...growthUniforms, uSize: { value: 0.42 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader: /* glsl */ `
      attribute vec2 aLife;
      attribute vec3 aDelta;
      attribute float aSnow; // twinkle phase
      uniform float uTime;
      uniform float uMoveStart;
      uniform float uGrowDur;
      uniform float uMoveDur;
      uniform float uSway;
      uniform float uSize;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vIntensity;
      void main() {
        float gIn = clamp((uTime - aLife.x) / uGrowDur, 0.0, 1.0);
        float gOut = 1.0 - clamp((uTime - aLife.y) / (uGrowDur * 0.6), 0.0, 1.0);
        float t = clamp((uTime - uMoveStart) / max(uMoveDur, 1e-4), 0.0, 1.0);
        float m = t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
        vec4 center = instanceMatrix * vec4(aDelta * (1.0 - m), 1.0);
        vec4 mv = modelViewMatrix * center;
        float g = gIn * gOut;
        mv.xy += position.xy * uSize * g;
        gl_Position = projectionMatrix * mv;
        vUv = position.xy * 2.0;
        vColor = instanceColor;
        float phase = aSnow * 6.2831;
        float twinkle = 0.62 + 0.38 * sin(uTime * (0.9 + aSnow * 1.4) + phase) * mix(1.0, 0.0, 1.0 - uSway);
        vIntensity = g * twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vIntensity;
      void main() {
        float d = length(vUv);
        if (d > 1.0) discard;
        float core = smoothstep(0.16, 0.0, d);
        float halo = exp(-d * d * 9.0) * 0.85;
        vec3 color = vColor * halo + vec3(1.0, 0.95, 0.85) * core;
        float a = clamp(core + halo, 0.0, 1.0) * vIntensity;
        gl_FragColor = vec4(color * vIntensity, a);
      }
    `,
  });
}
