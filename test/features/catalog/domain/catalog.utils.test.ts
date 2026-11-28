import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  CATEGORIES,
  FINISHES,
  KINDS,
  isPillar,
} from '@/features/catalog/domain/catalog.utils';

describe('the catalog registry', () => {
  it('lists every kind once, in the order the registry holds them', () => {
    expect(KINDS).toEqual(Object.keys(CATALOG));
    expect(new Set(KINDS).size).toBe(KINDS.length);
  });

  it('gives every kind a label, a known category, a positive footprint and at least one part', () => {
    const categories = new Set<string>(CATEGORIES);
    const bad = KINDS.filter((kind) => {
      const def = CATALOG[kind];
      const sized = def.w > 0 && def.d > 0 && def.h > 0;
      return !def.label || !categories.has(def.cat) || !sized || def.parts.length === 0;
    });
    expect(bad).toEqual([]);
  });

  it('keeps every part dimension positive and every part colour a hex string', () => {
    const bad = KINDS.filter((kind) =>
      CATALOG[kind].parts.some(
        (part) => part.s.some((n) => !(n > 0)) || !/^#[0-9a-f]{3,8}$/i.test(part.c),
      ),
    );
    expect(bad).toEqual([]);
  });

  it('knows a pillar by its flag and a missing kind as not a pillar', () => {
    const pillar = KINDS.find((kind) => CATALOG[kind].pillar);
    expect(pillar && isPillar(pillar)).toBe(true);
    expect(isPillar('no_such_kind')).toBe(false);
  });

  it('offers a finish list with unique names', () => {
    expect(new Set(FINISHES.map((finish) => finish.name)).size).toBe(FINISHES.length);
  });
});
