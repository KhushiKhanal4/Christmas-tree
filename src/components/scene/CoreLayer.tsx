"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { Group, InstancedMesh, type BufferGeometry, type InstancedBufferAttribute, type Material } from "three";
import type { SceneFrame } from "@/types/experience";
import type { GlyphAsset } from "@/types/geometry";
import type { GlyphLibrary } from "@/lib/scene/glyphLibrary";
import { LETTER_DEPTH } from "@/lib/geometry/createExtrudedText";
import { NEVER } from "@/lib/scene/clock";
import { BufferRing, dynamicAttribute, flagForUpload } from "@/lib/utils/bufferRing";

type BatchBuffers = {
  matrix: InstancedBufferAttribute;
  life: InstancedBufferAttribute;
  delta: InstancedBufferAttribute;
};

interface CoreBatch {
  mesh: InstancedMesh;
  capacity: number;
  ring: BufferRing<BatchBuffers>;
}

function attachBuffers(mesh: InstancedMesh, buffers: BatchBuffers) {
  mesh.instanceMatrix = buffers.matrix;
  mesh.geometry.setAttribute("aLife", buffers.life);
  mesh.geometry.setAttribute("aDelta", buffers.delta);
}

/** Letter body re-centred on its middle, so the shader can grow it in place. */
function centredGeometry(asset: GlyphAsset): BufferGeometry {
  const g = asset.core!.clone();
  g.translate(-(asset.bounds.minX + asset.bounds.maxX) / 2, -(asset.bounds.minY + asset.bounds.maxY) / 2, LETTER_DEPTH / 2);
  return g;
}

function createBatch(asset: GlyphAsset, capacity: number, material: Material, depthMaterial: Material): CoreBatch {
  const ring = new BufferRing<BatchBuffers>(() => ({
    matrix: dynamicAttribute(capacity, 16),
    life: dynamicAttribute(capacity, 2),
    delta: dynamicAttribute(capacity, 3),
  }));
  const mesh = new InstancedMesh(centredGeometry(asset), material, capacity);
  attachBuffers(mesh, ring.current);
  mesh.customDepthMaterial = depthMaterial;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  return { mesh, capacity, ring };
}

function disposeBatch({ mesh, ring }: CoreBatch) {
  for (const buffers of ring.all()) {
    attachBuffers(mesh, buffers);
    mesh.geometry.dispose();
    mesh.dispose();
  }
}

function syncBatches(
  group: Group,
  batches: Map<string, CoreBatch>,
  frame: SceneFrame | null,
  library: GlyphLibrary | null,
  material: Material,
  depthMaterial: Material,
) {
  const byKey = new Map<string, { asset: GlyphAsset; glyphs: SceneFrame["glyphs"] }>();
  if (frame && library) {
    for (const g of frame.glyphs) {
      const asset = library.get(g.char, g.variation);
      if (!asset.core) continue;
      const entry = byKey.get(asset.key);
      if (entry) entry.glyphs.push(g);
      else byKey.set(asset.key, { asset, glyphs: [g] });
    }
  }

  for (const [key, batch] of batches) {
    if (!byKey.has(key)) batch.mesh.count = 0;
  }

  for (const [key, { asset, glyphs }] of byKey) {
    let batch = batches.get(key);
    if (!batch || batch.capacity < glyphs.length) {
      if (batch) {
        group.remove(batch.mesh);
        disposeBatch(batch);
      }
      // Generous capacity: re-creating a batch allocates new GPU buffers mid-edit.
      batch = createBatch(asset, Math.max(96, glyphs.length * 2), material, depthMaterial);
      batches.set(key, batch);
      group.add(batch.mesh);
    }

    // Write into the next buffer set rather than the one the GPU is drawing.
    const { mesh } = batch;
    const buffers = batch.ring.next();
    const matrix = buffers.matrix.array as Float32Array;
    const life = buffers.life;
    const delta = buffers.delta;
    const cx = (asset.bounds.minX + asset.bounds.maxX) / 2;
    const cy = (asset.bounds.minY + asset.bounds.maxY) / 2;

    glyphs.forEach((g, i) => {
      const m = i * 16;
      matrix.fill(0, m, m + 16);
      const sc = g.scale;
      matrix[m] = matrix[m + 5] = matrix[m + 10] = sc;
      matrix[m + 15] = 1;
      matrix[m + 12] = g.x + cx * sc;
      matrix[m + 13] = g.y + cy * sc;
      matrix[m + 14] = (-LETTER_DEPTH / 2) * sc;
      life.array[i * 2] = g.birth;
      life.array[i * 2 + 1] = Number.isFinite(g.death) ? g.death : NEVER;
      // The shader applies the offset before the instance scale.
      delta.array[i * 3] = (g.fromX - g.x) / sc;
      delta.array[i * 3 + 1] = (g.fromY - g.y) / sc;
      delta.array[i * 3 + 2] = 0;
    });
    flagForUpload(Object.values(buffers), glyphs.length);
    attachBuffers(mesh, buffers);
    mesh.count = glyphs.length;
  }
}

/**
 * The dark letter bodies beneath the branches: one InstancedMesh per distinct
 * character, so a whole tree costs a handful of draw calls. Instances grow,
 * wither and glide in the shader with the same timing as the foliage, and
 * edits write into a spare buffer set that is then swapped in.
 */
export function CoreLayer({
  frame,
  library,
  material,
  depthMaterial,
}: {
  frame: SceneFrame | null;
  library: GlyphLibrary | null;
  material: Material;
  depthMaterial: Material;
}) {
  const group = useMemo(() => new Group(), []);
  const batches = useMemo(() => new Map<string, CoreBatch>(), []);

  useLayoutEffect(
    () => syncBatches(group, batches, frame, library, material, depthMaterial),
    [group, batches, frame, library, material, depthMaterial],
  );

  useEffect(
    () => () => {
      for (const batch of batches.values()) {
        group.remove(batch.mesh);
        disposeBatch(batch);
      }
      batches.clear();
    },
    [group, batches],
  );

  return <primitive object={group} />;
}
