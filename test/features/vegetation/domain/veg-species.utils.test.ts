import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  SPECIES_IDS,
  VARIANTS,
  buildVegetation,
  type Species,
} from '@/features/vegetation/domain/vegetation.utils';
import { BUILDERS } from '@/features/vegetation/domain/veg-species.utils';
import golden from './veg-species.golden.json';

const ATTRIBUTES = ['position', 'normal', 'uv', 'color', 'aPart', 'aCenter'] as const;

/** Math.sin, pow and the like differ in the last bits between V8 builds and CPUs (Node 24 on x64 against Node 26 on arm64), so floats are pinned on a 1e-4 grid: far coarser than that noise, far finer than a plant shows. */
const GRID = 1e4;
const quantised = (array: Float32Array) =>
  Float64Array.from(array, (v) => Math.round(v * GRID) / GRID + 0);

/** One digest for every geometry a species can produce (variants, both distances, every foliage level). */
function digestOf(species: Species): string {
  const hash = createHash('sha1');
  for (let variant = 0; variant < VARIANTS; variant++)
    for (const lod of [0, 1] as const)
      for (const level of LEVELS) {
        const geometry = buildVegetation(species, variant, lod, level);
        for (const name of ATTRIBUTES) {
          const values = quantised(geometry.getAttribute(name).array as Float32Array);
          hash.update(Buffer.from(values.buffer));
        }
        const index = geometry.index!.array as Uint32Array;
        hash.update(Buffer.from(index.buffer, index.byteOffset, index.byteLength));
      }
  return hash.digest('hex');
}

describe('species generators', () => {
  it('exposes one builder per kind of plant', () => {
    expect(Object.keys(BUILDERS).sort()).toEqual(
      [
        'bamboo',
        'bed',
        'blades',
        'broadleaf',
        'clover',
        'column',
        'fern',
        'flowerPlant',
        'groundcover',
        'hedge',
        'litter',
        'mushroom',
        'palm',
        'patch',
        'rock',
        'shrub',
        'spruce',
        'tuft',
      ].sort(),
    );
  });

  it('has a pinned digest for every species and no stale entries', () => {
    expect(Object.keys(golden).sort()).toEqual([...SPECIES_IDS].sort());
  });

  // The generators are pure and seeded: the same species gives the same bytes as before the layering move.
  it.each([...SPECIES_IDS])('builds %s byte for byte as before', (species) => {
    expect(digestOf(species)).toBe((golden as Record<string, string>)[species]);
  });
});
