import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import { TIERS } from '@/core/lib/quality.store';
import {
  dropSharedMaterial,
  flatMaterial,
  sharedMaterial,
  surfaceMaterial,
  surfaceProps,
} from '@/features/scene3d/domain/shell-materials.utils';
import type { Surface } from '@/features/plans/domain/shell-look.utils';

const PLASTER: Surface = { kind: 'plaster', tile: 2 };
const flat = TIERS.eco; // textures 0: colours only, nothing to load

afterEach(() => {
  for (const key of ['k1', 'k2', 'drop-me']) dropSharedMaterial(key);
});

describe('surfaceProps', () => {
  it('gives the roughness alone while the tier draws no textures', () => {
    expect(surfaceProps(PLASTER, flat, 0.7)).toEqual({ roughness: 0.7 });
  });
});

describe('surfaceMaterial coat', () => {
  const full = { ...TIERS.eco, pbr: 'full' as const };
  it('is a physical material with a clearcoat only at the tiers that draw layers', () => {
    const glazed = surfaceMaterial(PLASTER, '#e8ecee', 0.3, full, false, 0.6);
    expect(glazed).toBeInstanceOf(MeshPhysicalMaterial);
    expect((glazed as MeshPhysicalMaterial).clearcoat).toBe(0.6);
    const eco = surfaceMaterial(PLASTER, '#e8ecee', 0.3, flat, false, 0.6);
    expect(eco).not.toBeInstanceOf(MeshPhysicalMaterial);
    expect(surfaceMaterial(PLASTER, '#e8ecee', 0.3, flat)).toBe(eco);
  });
  it('shares one material per coat step', () => {
    const a = surfaceMaterial(PLASTER, '#e8ecee', 0.3, full, false, 0.6);
    expect(surfaceMaterial(PLASTER, '#e8ecee', 0.3, full, false, 0.6)).toBe(a);
    expect(surfaceMaterial(PLASTER, '#e8ecee', 0.3, full, false, 0)).not.toBe(a);
  });
});

describe('sharedMaterial', () => {
  it('makes one material per key and hands the same one back', () => {
    const make = vi.fn(() => new MeshStandardMaterial());
    const a = sharedMaterial('k1', make);
    expect(sharedMaterial('k1', make)).toBe(a);
    expect(make).toHaveBeenCalledTimes(1);
    expect(sharedMaterial('k2', make)).not.toBe(a);
  });

  it('frees and forgets a dropped material, so the next ask builds a fresh one', () => {
    const a = sharedMaterial('drop-me', () => new MeshStandardMaterial());
    const freed = vi.spyOn(a, 'dispose');
    dropSharedMaterial('drop-me');
    expect(freed).toHaveBeenCalledTimes(1);
    expect(sharedMaterial('drop-me', () => new MeshStandardMaterial())).not.toBe(a);
  });

  it('forgetting a key nobody holds is harmless', () => {
    expect(() => dropSharedMaterial('never-made')).not.toThrow();
  });

  it('frees the oldest half when the cache is full', () => {
    const first = sharedMaterial('fill|0', () => new MeshStandardMaterial());
    const freed = vi.spyOn(first, 'dispose');
    for (let i = 1; i < 300; i++) sharedMaterial(`fill|${i}`, () => new MeshStandardMaterial());
    expect(freed).toHaveBeenCalled();
    expect(sharedMaterial('fill|0', () => new MeshStandardMaterial())).not.toBe(first);
  });
});

describe('flatMaterial', () => {
  it('is shared by colour, roughness and push-back', () => {
    expect(flatMaterial('#ffffff')).toBe(flatMaterial('#ffffff'));
    expect(flatMaterial('#ffffff')).not.toBe(flatMaterial('#ffffff', 0.9));
    expect(flatMaterial('#ffffff')).not.toBe(flatMaterial('#ffffff', 0.55, true));
  });

  it('pushes a buried face back in depth so corners never z-fight', () => {
    const m = flatMaterial('#abcdef', 0.55, true);
    expect(m.polygonOffset).toBe(true);
    expect(m.polygonOffsetFactor).toBe(2);
    expect(flatMaterial('#abcdef').polygonOffset).toBe(false);
  });
});

describe('surfaceMaterial', () => {
  it('shares one material per surface, tint, roughness, tier and end flag', () => {
    const a = surfaceMaterial(PLASTER, '#eeeeee', 0.8, flat);
    expect(surfaceMaterial(PLASTER, '#eeeeee', 0.8, flat)).toBe(a);
    expect(surfaceMaterial(PLASTER, '#dddddd', 0.8, flat)).not.toBe(a);
    expect(surfaceMaterial(PLASTER, '#eeeeee', 0.8, flat, true)).not.toBe(a);
    expect(surfaceMaterial({ ...PLASTER, bump: 2 }, '#eeeeee', 0.8, flat)).not.toBe(a);
  });

  it('tints the material and carries the roughness', () => {
    const m = surfaceMaterial(PLASTER, '#336699', 0.4, flat);
    expect(m.color.getHexString()).toBe('336699');
    expect(m.roughness).toBeCloseTo(0.4, 9);
  });
});
