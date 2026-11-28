import { describe, expect, it } from 'vitest';
import { cityTerrain } from '@/features/site/domain/site-city-terrain.utils';
import type { CityFrame } from '@/features/site/domain/site-city-frame.utils';
import type { ObjModel } from '@/features/site/domain/site-city-obj.utils';

/** One Vectiler terrain tile of 2 x 2 quads over [-1, 1]: node (x, r) sits at (x - 1, 1 - r), its height is `heightOf(u)`. */
function tile(heightOf: (u: number) => number): ObjModel {
  const pos: number[] = [];
  for (let r = 0; r < 3; r++) for (let x = 0; x < 3; x++) pos.push(x - 1, 1 - r, heightOf(x - 1));
  const tris: number[] = [];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const a = j * 3 + i;
      tris.push(a, a + 1, a + 4, a, a + 4, a + 3);
    }
  return {
    pos: Float32Array.from(pos),
    tris: Uint32Array.from(tris),
    meshes: [{ name: 'terrain', start: 0, end: tris.length }],
  };
}

const frame: CityFrame = { ox: 0, oy: 0, kx: 50, ky: 50, kz: 1 };

describe('cityTerrain', () => {
  it('is undefined without terrain meshes', () => {
    const model = tile(() => 0);
    expect(cityTerrain(model, [], frame, 60)).toBeUndefined();
  });

  it('is undefined when the mesh is not a square grid of quads', () => {
    const model = tile(() => 0);
    expect(cityTerrain(model, [{ name: 'x', start: 0, end: 18 }], frame, 60)).toBeUndefined();
  });

  it('makes a flat grid relative to the ground at the centre', () => {
    const model = tile(() => 7);
    const t = cityTerrain(model, model.meshes, frame, 30);
    expect(t).toMatchObject({ n: 5, step: 15, base: 7 });
    expect(t?.h.every((v) => v === 0)).toBe(true);
  });

  it('keeps a slope: higher to the east, equal along a row of the same column', () => {
    const model = tile((u) => 2 * u);
    const t = cityTerrain(model, model.meshes, frame, 30);
    if (!t) throw new Error('no terrain');
    const mid = 2 * t.n;
    expect(t.base).toBeCloseTo(0);
    expect(t.h[mid + 4]).toBeCloseTo(1.2); // 30 m east is 0.6 of the tile's half width
    expect(t.h[mid]).toBeCloseTo(-1.2);
    expect(t.h[4]).toBeCloseTo(t.h[mid + 4]);
  });
});
