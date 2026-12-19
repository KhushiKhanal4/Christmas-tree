"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, InstancedMesh, type InstancedBufferAttribute, type Material } from "three";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset, InstanceSet } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { writeInstances, type Density } from "@/lib/scene/composeInstances";
import { BufferRing, dynamicAttribute, flagForUpload } from "@/lib/utils/bufferRing";

interface InstancedLayerProps {
  /** Shared cluster geometry (sprig or snow clump). Not owned by this layer. */
  geometry: BufferGeometry;
  material: Material;
  depthMaterial?: Material;
  capacity: number;
  /** Cast and receive shadows (off for glowing lights). */
  shadows?: boolean;
  frame: SceneFrame | null;
  library: GlyphLibrary | null;
  density: Density;
  pick: (asset: GlyphAsset) => InstanceSet;
}

type LayerBuffers = {
  matrix: InstancedBufferAttribute;
  color: InstancedBufferAttribute;
  life: InstancedBufferAttribute;
  delta: InstancedBufferAttribute;
  snow: InstancedBufferAttribute;
};

interface Layer {
  mesh: InstancedMesh;
  ring: BufferRing<LayerBuffers>;
}

function attachBuffers(mesh: InstancedMesh, buffers: LayerBuffers) {
  mesh.instanceMatrix = buffers.matrix;
  mesh.instanceColor = buffers.color;
  mesh.geometry.setAttribute("aLife", buffers.life);
  mesh.geometry.setAttribute("aDelta", buffers.delta);
  mesh.geometry.setAttribute("aSnow", buffers.snow);
}

function createLayer(geometry: BufferGeometry, material: Material, depthMaterial: Material | undefined, capacity: number, shadows: boolean): Layer {
  const ring = new BufferRing<LayerBuffers>(() => ({
    matrix: dynamicAttribute(capacity, 16),
    color: dynamicAttribute(capacity, 3),
    life: dynamicAttribute(capacity, 2),
    delta: dynamicAttribute(capacity, 3),
    snow: dynamicAttribute(capacity, 1),
  }));
  // A light wrapper so per-instance attributes can be attached without
  // touching the shared cluster geometry.
  const geo = new BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) geo.setAttribute(name, geometry.getAttribute(name));
  geo.setIndex(geometry.getIndex()); // indexed sources (snow clumps, light quads) need it
  const mesh = new InstancedMesh(geo, material, capacity);
  attachBuffers(mesh, ring.current);
  if (depthMaterial) mesh.customDepthMaterial = depthMaterial;
  mesh.frustumCulled = false; // instances move in the shader; bounds would be stale
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  mesh.count = 0;
  return { mesh, ring };
}

function disposeLayer({ mesh, ring }: Layer) {
  // Free the GPU buffers of every set in the ring, not just the active one.
  for (const buffers of ring.all()) {
    attachBuffers(mesh, buffers);
    mesh.geometry.dispose();
    mesh.dispose();
  }
}

function warmRing({ mesh, ring }: Layer, warmed: { current: number }) {
  if (warmed.current >= ring.all().length || mesh.count > 0) return;
  attachBuffers(mesh, ring.next());
  warmed.current++;
}

/** Writes a new scene frame into the next buffer set and swaps it in. */
function uploadFrame(
  { mesh, ring }: Layer,
  capacity: number,
  frame: SceneFrame | null,
  library: GlyphLibrary | null,
  pick: InstancedLayerProps["pick"],
  density: Density,
) {
  if (!frame || !library) {
    mesh.count = 0;
    return;
  }
  const buffers = ring.next();
  const count = writeInstances(
    {
      capacity,
      matrix: buffers.matrix.array as Float32Array,
      color: buffers.color.array as Float32Array,
      life: buffers.life.array as Float32Array,
      delta: buffers.delta.array as Float32Array,
      snow: buffers.snow.array as Float32Array,
    },
    frame.glyphs,
    library,
    pick,
    density,
  );
  flagForUpload(Object.values(buffers), count);
  attachBuffers(mesh, buffers);
  mesh.count = count;
}

/**
 * One InstancedMesh with a fixed capacity. Text edits rewrite its buffers in
 * place and change `count` — no meshes are created or destroyed per keystroke,
 * which keeps updates flicker-free.
 */
export function InstancedLayer({
  geometry,
  material,
  depthMaterial,
  capacity,
  shadows = true,
  frame,
  library,
  density,
  pick,
}: InstancedLayerProps) {
  const layer = useMemo(
    () => createLayer(geometry, material, depthMaterial, capacity, shadows),
    [geometry, material, depthMaterial, capacity, shadows],
  );

  // Shared cluster attributes are re-uploaded on demand if another layer still uses them.
  useEffect(() => () => disposeLayer(layer), [layer]);

  useLayoutEffect(
    () => uploadFrame(layer, capacity, frame, library, pick, density),
    [layer, frame, library, density, pick, capacity],
  );

  // While the layer is still empty (font loading), cycle through every buffer
  // set once per frame so each gets its GPU buffer up front — allocating one
  // for the first time in the middle of typing stalls the GPU too.
  const warmed = useRef(0);
  useFrame(() => warmRing(layer, warmed));

  return <primitive object={layer.mesh} />;
}
