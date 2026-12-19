"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { computeDensity } from "@/lib/scene/composeInstances";
import { createFoliageCluster, FOLIAGE_VARIANTS } from "@/lib/foliage/createFoliageCluster";
import {
  createCoreDepthMaterial,
  createCoreMaterial,
  createEvergreenDepthMaterial,
  createEvergreenMaterial,
} from "@/lib/materials/evergreenMaterial";
import { growthUniforms } from "@/lib/materials/growthShader";
import { GROW_DURATION, MOVE_DURATION, sceneTime } from "@/lib/scene/clock";
import { InstancedLayer } from "./InstancedLayer";
import { SnowLayer } from "./SnowLayer";
import { CoreLayer } from "./CoreLayer";
import { FairyLights } from "./FairyLights";
import { Baubles } from "./Baubles";

interface EvergreenTextProps {
  frame: SceneFrame | null;
  library: GlyphLibrary | null;
  budget: number;
  reducedMotion: boolean;
}

const FULL = { fraction: 1, scale: 1 };
const pickers = FOLIAGE_VARIANTS.map((_, i) => (asset: GlyphAsset) => asset.foliage[i]);

/**
 * The typography itself: dark letter bodies, three layers of instanced
 * evergreen sprigs, and snow. Geometry and materials are created once and
 * reused for every text the visitor types.
 */
export function EvergreenText({ frame, library, budget, reducedMotion }: EvergreenTextProps) {
  const resources = useMemo(
    () => ({
      clusters: FOLIAGE_VARIANTS.map(createFoliageCluster),
      foliage: createEvergreenMaterial(),
      foliageDepth: createEvergreenDepthMaterial(),
      core: createCoreMaterial(),
      coreDepth: createCoreDepthMaterial(),
    }),
    [],
  );

  useEffect(
    () => () => {
      resources.clusters.forEach((g) => g.dispose());
      resources.foliage.dispose();
      resources.foliageDepth.dispose();
      resources.core.dispose();
      resources.coreDepth.dispose();
    },
    [resources],
  );

  const settled = useRef(false);

  const density = useMemo(
    () => (frame && library ? computeDensity(frame.glyphs, library, budget) : FULL),
    [frame, library, budget],
  );

  // Snow thins with the foliage but keeps its own size — big clumps read as cotton.
  const snowDensity = useMemo(() => ({ fraction: Math.min(1, density.fraction * 1.3), scale: 1 }), [density]);


  // Start the reflow clock in the same commit that uploads the new buffers,
  // so no frame ever renders new offsets with an old start time.
  useLayoutEffect(() => {
    if (!frame) return;
    growthUniforms.uMoveStart.value = frame.moveStart;
    growthUniforms.uTime.value = sceneTime();
  }, [frame]);

  useEffect(() => {
    growthUniforms.uSway.value = reducedMotion ? 0 : 1;
    growthUniforms.uGrowDur.value = reducedMotion ? 0.001 : GROW_DURATION;
    growthUniforms.uMoveDur.value = reducedMotion ? 0 : MOVE_DURATION;
  }, [reducedMotion]);

  // Shadows only change while letters grow, wither or move. Re-rendering the
  // shadow map every frame just for the gentle sway roughly doubles the cost
  // of the scene, so it is refreshed only during (and just after) animation.
  useFrame((state) => {
    const now = sceneTime();
    growthUniforms.uTime.value = now;
    state.gl.shadowMap.autoUpdate = false;
    const settleAt = (frame?.moveStart ?? 0) + Math.max(GROW_DURATION + 0.6, MOVE_DURATION) + 0.3;
    // Shadows are soft and faint, so they are rendered once the tree has
    // settled rather than during animation: a shadow pass over a whole tree
    // (plus the letters withering away) was the main cost while typing.
    const animating = now < settleAt;
    if (animating) settled.current = false;
    else if (!settled.current) {
      state.gl.shadowMap.needsUpdate = true;
      settled.current = true;
    }
  });

  const capacity = Math.ceil(budget * 1.6);

  return (
    <group>
      <CoreLayer frame={frame} library={library} material={resources.core} depthMaterial={resources.coreDepth} />
      {resources.clusters.map((geometry, i) => (
        <InstancedLayer
          key={FOLIAGE_VARIANTS[i].name}
          geometry={geometry}
          material={resources.foliage}
          depthMaterial={resources.foliageDepth}
          capacity={capacity}
          frame={frame}
          library={library}
          density={density}
          pick={pickers[i]}
        />
      ))}
      <SnowLayer frame={frame} library={library} density={snowDensity} />
      <Baubles frame={frame} library={library} />
      <FairyLights frame={frame} library={library} />
    </group>
  );
}
