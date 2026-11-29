import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { findAnchors } from '@/features/vegetation/domain/season-anchors.utils';
import { gardenLayout } from '@/features/vegetation/domain/season-layout.utils';
import { isSpecies, speciesDef } from '@/features/vegetation/domain/vegetation.utils';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { makeHousePlan } from './season-house.fixture';
import golden from './season-decor.golden.json';

const digest = (v: unknown) =>
  createHash('sha1')
    .update(JSON.stringify(v, (_key, x) => (typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x)))
    .digest('hex');

describe('gardenLayout', () => {
  it('plants nothing for a plan without rooms or walls', () => {
    expect(gardenLayout(makePlan())).toBeNull();
    expect(gardenLayout(makePlan({ items: makeHousePlan().items }))).toBeNull();
  });

  // seeded from the building's footprint: the same garden as before the layering move
  it('plants the same garden around the same building', () => {
    expect(digest(gardenLayout(makeHousePlan()))).toBe(golden.layout);
    expect(digest(gardenLayout(makePlan()))).toBe(golden.layoutEmpty);
  });

  it('does not reshuffle when furniture moves', () => {
    const plan = makeHousePlan();
    const moved = makeHousePlan({ items: plan.items.map((i) => ({ ...i, x: i.x + 0.4 })) });
    expect(gardenLayout(moved)).toEqual(gardenLayout(plan));
  });

  it('gives every plant a known species, a variant, a finite size and a place outside the building', () => {
    const plan = makeHousePlan();
    const { bounds } = findAnchors(plan);
    const garden = gardenLayout(plan) ?? [];
    expect(garden.length).toBeGreaterThan(40);
    for (const p of garden) {
      expect(isSpecies(p.species)).toBe(true);
      expect(Number.isInteger(p.variant) && p.variant >= 0 && p.variant < 4).toBe(true);
      for (const n of [p.x, p.y, p.z, p.yaw, p.sx, p.sy, p.sz])
        expect(Number.isFinite(n)).toBe(true);
      const inside = p.x > bounds.x0 && p.x < bounds.x1 && p.z > bounds.y0 && p.z < bounds.y1;
      expect(inside).toBe(false);
    }
  });

  it('mixes trees, hedges and flower beds', () => {
    const garden = gardenLayout(makeHousePlan()) ?? [];
    expect(garden.filter((p) => speciesDef(p.species).tree).length).toBeGreaterThanOrEqual(10);
    expect(garden.some((p) => p.species === 'hedge_row')).toBe(true);
    expect(garden.some((p) => p.species.startsWith('flower_bed'))).toBe(true);
  });
});
