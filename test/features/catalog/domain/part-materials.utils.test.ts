import { describe, expect, it } from 'vitest';
import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { partMaterial } from '@/features/catalog/domain/part-materials.utils';
import { hintOf } from '@/features/polyhaven/domain/material-presets.utils';

const flat = (pbr: 'basic' | 'standard' | 'full') => ({
  pbr,
  textures: 0 as const,
  textureSize: 256 as const,
});
const lacquer: Part = { p: [0, 0, 0], s: [1, 1, 1], c: '#f2f1ee', tex: 'paint', rough: 0.3 };
const steel: Part = {
  p: [0, 0, 0],
  s: [1, 1, 1],
  c: '#b8bcc2',
  tex: 'metal',
  metal: 1,
  rough: 0.38,
};
const fabric: Part = { p: [0, 0, 0], s: [1, 1, 1], c: '#8a8f99', tex: 'fabric', rough: 0.95 };

describe('partMaterial per pbr level', () => {
  it('draws a plain standard material at basic and standard, with the metal only from standard', () => {
    const eco = partMaterial(steel, steel.c, false, flat('basic'));
    expect(eco).toBeInstanceOf(MeshStandardMaterial);
    expect(eco).not.toBeInstanceOf(MeshPhysicalMaterial);
    expect((eco as MeshStandardMaterial).metalness).toBe(0);
    const std = partMaterial(steel, steel.c, false, flat('standard')) as MeshStandardMaterial;
    expect(std.metalness).toBe(1);
    expect(std).not.toBeInstanceOf(MeshPhysicalMaterial);
  });
  it('coats lacquer and gives fabric sheen at full, as a physical material', () => {
    const coat = partMaterial(lacquer, lacquer.c, false, flat('full')) as MeshPhysicalMaterial;
    expect(coat).toBeInstanceOf(MeshPhysicalMaterial);
    expect(coat.clearcoat).toBeGreaterThan(0.9);
    const cloth = partMaterial(fabric, fabric.c, false, flat('full')) as MeshPhysicalMaterial;
    expect(cloth.sheen).toBeGreaterThan(0);
    expect(partMaterial(lacquer, lacquer.c, false, flat('standard'))).not.toBeInstanceOf(
      MeshPhysicalMaterial,
    );
  });
  it('shares one material between parts that look the same and splits on the finish', () => {
    const a = partMaterial(lacquer, lacquer.c, false, flat('full'));
    expect(partMaterial({ ...lacquer }, lacquer.c, false, flat('full'))).toBe(a);
    expect(partMaterial(lacquer, '#000000', false, flat('full'))).not.toBe(a);
    expect(partMaterial(lacquer, lacquer.c, false, flat('standard'))).not.toBe(a);
  });
  it('uses the piece hint for varnish and the owner surface for everything', () => {
    const wood: Part = { p: [0, 0, 0], s: [1, 1, 1], c: '#c9a26b', tex: 'wood', rough: 0.55 };
    const desk = partMaterial(wood, wood.c, false, flat('full'), {
      hint: hintOf('Desk', 'Office'),
    });
    expect(desk).toBeInstanceOf(MeshPhysicalMaterial);
    expect(partMaterial(wood, wood.c, false, flat('full'))).not.toBeInstanceOf(
      MeshPhysicalMaterial,
    );
    const glossy = partMaterial(wood, wood.c, false, flat('standard'), { surface: { rough: 0.2 } });
    expect((glossy as MeshStandardMaterial).roughness).toBeCloseTo(0.2, 5);
  });
  it('keeps the owner sliders from growing the cache: values in the same 0.05 step share a material', () => {
    const a = partMaterial(steel, steel.c, false, flat('standard'), { surface: { rough: 0.31 } });
    expect(
      partMaterial(steel, steel.c, false, flat('standard'), { surface: { rough: 0.32 } }),
    ).toBe(a);
  });
  it('leaves glass as it always was at every level', () => {
    const glass: Part = { ...lacquer, glass: true };
    for (const l of ['basic', 'standard', 'full'] as const) {
      const m = partMaterial(glass, glass.c, false, flat(l)) as MeshStandardMaterial;
      expect(m.transparent).toBe(true);
      expect(m.roughness).toBe(0.05);
      expect(m).not.toBeInstanceOf(MeshPhysicalMaterial);
    }
  });
});
