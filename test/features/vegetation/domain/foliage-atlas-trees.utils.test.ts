import { describe, expect, it } from 'vitest';
import { paintTreeTiles } from '@/features/vegetation/domain/foliage-atlas-trees.utils';
import { paintDigest } from './canvas-recorder.fixture';

describe('paintTreeTiles', () => {
  // the painters are seeded per tile: the same strokes in the same order as before the layering move
  it('draws the species sprigs the same way every time', () => {
    const run = paintDigest(paintTreeTiles);
    expect(run.calls).toBe(52051);
    expect(run.digest).toBe('7120da0ae88a50cf2c28cfc6103453945bee5fb8');
    expect(paintDigest(paintTreeTiles)).toEqual(run);
  });
});
