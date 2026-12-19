import { DynamicDrawUsage, InstancedBufferAttribute } from "three";

export const dynamicAttribute = (count: number, itemSize: number) =>
  new InstancedBufferAttribute(new Float32Array(count * itemSize), itemSize).setUsage(DynamicDrawUsage);

/**
 * A small ring of identical per-instance attribute sets. Each edit writes
 * into the next set and swaps it in, so the GPU never has to synchronise on a
 * buffer it is still drawing from. On ANGLE/Direct3D (Chrome and Edge on
 * Windows) updating an in-use buffer stalls the whole GPU process — that was
 * the source of the stutter while typing.
 */
export class BufferRing<T extends Record<string, InstancedBufferAttribute>> {
  private sets: T[];
  private index = 0;

  constructor(create: () => T, size = 4) {
    this.sets = Array.from({ length: size }, create);
  }

  get current(): T {
    return this.sets[this.index];
  }

  /** Advances to the set least recently used by the GPU and returns it. */
  next(): T {
    this.index = (this.index + 1) % this.sets.length;
    return this.sets[this.index];
  }

  all(): readonly T[] {
    return this.sets;
  }
}

/** Marks the first `count` instances of each attribute for upload. */
export function flagForUpload(attributes: InstancedBufferAttribute[], count: number) {
  for (const attr of attributes) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
}
