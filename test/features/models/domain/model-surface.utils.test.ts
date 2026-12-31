import { describe, expect, it } from 'vitest';
import {
  cleanLevel,
  cleanSurface,
  surfaceFor,
  withItemSurfaces,
  withSurfaceAll,
  withSurfaceMaterial,
} from '@/features/models/domain/model-surface.utils';
import { MAX_TINT_KEY, MAX_TINT_MATERIALS } from '@/features/models/domain/model-tint.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

describe('cleanLevel', () => {
  it('clamps to 0..1 and rounds to steps of 0.05', () => {
    expect(cleanLevel(0.33)).toBe(0.35);
    expect(cleanLevel(-4)).toBe(0);
    expect(cleanLevel(9)).toBe(1);
    expect(cleanLevel(0.5)).toBe(0.5);
  });

  it('refuses anything that is not a finite number', () => {
    for (const bad of [Number.NaN, Infinity, '0.5', null, undefined, {}])
      expect(cleanLevel(bad)).toBeUndefined();
  });
});

describe('cleanSurface', () => {
  it('keeps valid fields, rounds them and drops bad ones', () => {
    expect(cleanSurface({ rough: 0.33, metal: 'x', extra: 1 })).toEqual({ rough: 0.35 });
    expect(cleanSurface({ materials: { A: { metal: 3 } } })).toEqual({
      materials: { A: { metal: 1 } },
    });
  });

  it('is undefined when nothing is left', () => {
    for (const bad of [null, 5, 'x', [], {}, { rough: 'x' }, { materials: { A: {} } }])
      expect(cleanSurface(bad)).toBeUndefined();
  });

  it('drops empty, over long, control and __proto__ keys', () => {
    const materials = JSON.parse(
      `{"": {"rough": 1}, "${'k'.repeat(MAX_TINT_KEY + 1)}": {"rough": 1}, "a\\u0001b": {"rough": 1}, "__proto__": {"rough": 1}, "ok": {"rough": 1}}`,
    );
    const out = cleanSurface({ materials });
    expect(Object.keys(out?.materials ?? {})).toEqual(['ok']);
    expect(Object.getPrototypeOf(out?.materials)).toBe(Object.prototype);
  });

  it('keeps at most 32 materials', () => {
    const materials = Object.fromEntries(
      Array.from({ length: MAX_TINT_MATERIALS + 10 }, (_, i) => [`m${i}`, { metal: 1 }]),
    );
    expect(Object.keys(cleanSurface({ materials })?.materials ?? {})).toHaveLength(32);
  });
});

describe('surfaceFor', () => {
  const surface = {
    rough: 0.8,
    materials: { Wood: { rough: 0.2, metal: 1 }, Metal: { metal: 0.5 } },
  };

  it('prefers the material, field by field, then the whole piece', () => {
    expect(surfaceFor(surface, 'Wood')).toEqual({ rough: 0.2, metal: 1 });
    expect(surfaceFor(surface, 'Metal')).toEqual({ rough: 0.8, metal: 0.5 });
    expect(surfaceFor(surface, 'Other')).toEqual({ rough: 0.8 });
  });

  it('is undefined when the owner changed neither field', () => {
    expect(surfaceFor(undefined, 'Wood')).toBeUndefined();
    expect(surfaceFor({ materials: { Wood: { metal: 1 } } }, 'Other')).toBeUndefined();
  });

  it('does not read inherited keys', () => {
    expect(surfaceFor({ materials: { A: { metal: 1 } } }, 'toString')).toBeUndefined();
  });
});

describe('withSurfaceAll and withSurfaceMaterial', () => {
  it('sets, replaces and clears fields', () => {
    const a = withSurfaceAll(undefined, { rough: 0.4 });
    expect(a).toEqual({ rough: 0.4 });
    const b = withSurfaceAll(a, { metal: 0.7 });
    expect(b).toEqual({ rough: 0.4, metal: 0.7 });
    expect(withSurfaceAll(b, { rough: null })).toEqual({ metal: 0.7 });
    expect(withSurfaceAll({ rough: 0.4 }, { rough: null })).toBeUndefined();
  });

  it('changes one material and keeps the rest', () => {
    const a = withSurfaceMaterial({ rough: 0.4 }, 'Wood', { metal: 1 });
    expect(a).toEqual({ rough: 0.4, materials: { Wood: { metal: 1 } } });
    const b = withSurfaceMaterial(a, 'Metal', { rough: 0 });
    expect(b?.materials).toEqual({ Wood: { metal: 1 }, Metal: { rough: 0 } });
    expect(withSurfaceMaterial(b, 'Wood', { metal: null })?.materials).toEqual({
      Metal: { rough: 0 },
    });
    expect(
      withSurfaceMaterial({ materials: { Wood: { metal: 1 } } }, 'Wood', { metal: null }),
    ).toBeUndefined();
  });

  it('refuses a key that is not allowed', () => {
    expect(withSurfaceMaterial(undefined, '__proto__', { rough: 1 })).toBeUndefined();
  });
});

describe('withItemSurfaces', () => {
  it('returns the same plan when every surface is clean or absent', () => {
    const clean = makePlan({
      items: [makeItem({ id: 'a', surface: { rough: 0.5, materials: { M: { metal: 1 } } } })],
    });
    expect(withItemSurfaces(clean)).toBe(clean);
    const none = makePlan({ items: [makeItem({ id: 'b' })] });
    expect(withItemSurfaces(none)).toBe(none);
  });

  it('repairs a damaged surface and removes a hopeless one', () => {
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', surface: { rough: 0.33 } }),
        makeItem({ id: 'b', surface: { rough: 'x' } as never }),
      ],
    });
    const next = withItemSurfaces(plan);
    expect(next).not.toBe(plan);
    expect(next.items[0].surface).toEqual({ rough: 0.35 });
    expect('surface' in next.items[1]).toBe(false);
  });
});
