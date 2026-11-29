import { describe, expect, it } from 'vitest';
import { paintPlantTiles } from '@/features/vegetation/domain/foliage-atlas-plants.utils';
import { paintDigest } from './canvas-recorder.fixture';

describe('paintPlantTiles', () => {
  // houseplant tiles and the fine tiles of the second painter file: the same strokes in the same order as before the layering move
  it('draws the houseplant tiles the same way every time', () => {
    const run = paintDigest(paintPlantTiles);
    expect(run.calls).toBe(38737);
    expect(run.digest).toBe('28335f2abe04fb8196397d979ae3b14e0948c833');
    expect(paintDigest(paintPlantTiles)).toEqual(run);
  });
});
