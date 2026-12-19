"use client";

import { useEffect, useMemo } from "react";
import { PlaneGeometry } from "three";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { createFairyLightMaterial } from "@/lib/materials/fairyLightMaterial";
import { InstancedLayer } from "./InstancedLayer";

const LIGHT_CAPACITY = 1200;
const FULL = { fraction: 1, scale: 1 };
const pickLights = (asset: GlyphAsset) => asset.lights;

/** Warm twinkling fairy lights woven through the tree. */
export function FairyLights({ frame, library }: { frame: SceneFrame | null; library: GlyphLibrary | null }) {
  const resources = useMemo(() => ({ geometry: new PlaneGeometry(1, 1), material: createFairyLightMaterial() }), []);
  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );
  return (
    <InstancedLayer
      geometry={resources.geometry}
      material={resources.material}
      capacity={LIGHT_CAPACITY}
      shadows={false}
      frame={frame}
      library={library}
      density={FULL}
      pick={pickLights}
    />
  );
}
