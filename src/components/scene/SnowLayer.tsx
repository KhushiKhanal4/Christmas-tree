"use client";

import { useEffect, useMemo } from "react";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { createSnowClumpGeometry } from "@/lib/foliage/createSnow";
import { createSnowDepthMaterial, createSnowMaterial } from "@/lib/materials/snowMaterial";
import { InstancedLayer } from "./InstancedLayer";
import type { Density } from "@/lib/scene/composeInstances";

const SNOW_CAPACITY = 1600;
const pickSnow = (asset: GlyphAsset) => asset.snow;

/** Snow deposits resting on the branches. */
export function SnowLayer({ frame, library, density }: { frame: SceneFrame | null; library: GlyphLibrary | null; density: Density }) {
  const resources = useMemo(
    () => ({ geometry: createSnowClumpGeometry(), material: createSnowMaterial(), depth: createSnowDepthMaterial() }),
    [],
  );

  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
      resources.depth.dispose();
    },
    [resources],
  );

  return (
    <InstancedLayer
      geometry={resources.geometry}
      material={resources.material}
      depthMaterial={resources.depth}
      capacity={SNOW_CAPACITY}
      frame={frame}
      library={library}
      density={density}
      pick={pickSnow}
    />
  );
}
