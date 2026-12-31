import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, Texture } from 'three';
import { canBake } from '@/features/catalog/domain/part-merge.utils';

const painted = (tile?: { pbrWorld: number }) => {
  const m = new MeshStandardMaterial({ map: new Texture() });
  if (tile) Object.assign(m.userData, { pbrTile: 0.5, ...tile });
  return m;
};

describe('canBake', () => {
  it('bakes a plain, still, opaque material', () => {
    expect(canBake(new MeshStandardMaterial(), true)).toBe(true);
    expect(canBake(new MeshStandardMaterial(), false)).toBe(false);
    expect(canBake(new MeshStandardMaterial({ transparent: true }), true)).toBe(false);
    expect(canBake(null, true)).toBe(false);
  });

  it('bakes a part-space textured material only for a part that is not turned', () => {
    const m = painted({ pbrWorld: 0 });
    expect(canBake(m, true, false)).toBe(true);
    expect(canBake(m, true, true)).toBe(false);
    expect(canBake(m, true)).toBe(false); // a caller that does not say counts as turned
  });

  it('keeps a picture with some other mapping (or world space mapping) as its own mesh', () => {
    expect(canBake(painted(), true, false)).toBe(false);
    expect(canBake(painted({ pbrWorld: 1 }), true, false)).toBe(false);
  });
});
