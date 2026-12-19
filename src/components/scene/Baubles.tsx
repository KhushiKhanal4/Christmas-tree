"use client";

import { useEffect, useMemo } from "react";
import { IcosahedronGeometry, MeshStandardMaterial } from "three";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { applyGrowth } from "@/lib/materials/growthShader";
import { InstancedLayer } from "./InstancedLayer";

const BAUBLE_CAPACITY = 600;
const FULL = { fraction: 1, scale: 1 };
const pickBaubles = (asset: GlyphAsset) => asset.baubles;

/** A scattering of glossy baubles hung among the branches. */
export function Baubles({ frame, library }: { frame: SceneFrame | null; library: GlyphLibrary | null }) {
  const resources = useMemo(
    () => ({
      geometry: new IcosahedronGeometry(1, 2),
      material: applyGrowth(new MeshStandardMaterial({ roughness: 0.22, metalness: 0.55, envMapIntensity: 1.2 })),
    }),
    [],
  );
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
      capacity={BAUBLE_CAPACITY}
      shadows={false}
      frame={frame}
      library={library}
      density={FULL}
      pick={pickBaubles}
    />
  );
}
