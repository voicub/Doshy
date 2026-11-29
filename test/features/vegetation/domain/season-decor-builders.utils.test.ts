import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { findAnchors } from '@/features/vegetation/domain/season-anchors.utils';
import {
  buildHolidayAt,
  type DecorCtx,
} from '@/features/vegetation/domain/season-decor-builders.utils';
import type { Batch } from '@/features/vegetation/domain/season-decor-batch.utils';
import { HOLIDAY_IDS } from '@/features/vegetation/domain/season.utils';
import { makeHousePlan } from './season-house.fixture';
import golden from './season-decor.golden.json';

const anchors = findAnchors(makeHousePlan());
const ctx = (garden: boolean, snowing = false): DecorCtx => ({ a: anchors, garden, snowing });
const COMBOS = HOLIDAY_IDS.flatMap((id) =>
  [false, true].flatMap((garden) => [false, true].map((snowing) => ({ id, garden, snowing }))),
);
const digest = (b: Batch) =>
  createHash('sha1')
    .update(JSON.stringify(b, (_key, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v)))
    .digest('hex');
const pieceCount = (b: Batch) =>
  b.boxes.length +
  b.cones.length +
  b.spheres.length +
  b.tori.length +
  b.bulbs.length +
  b.glowBoxes.length +
  b.pools.length;

describe('buildHolidayAt', () => {
  it('has a pinned digest for every holiday and no stale entries', () => {
    const keys = COMBOS.map((c) => `${c.id}:${c.garden}:${c.snowing}`);
    expect(
      Object.keys(golden)
        .filter((k) => k !== 'layout' && k !== 'layoutEmpty')
        .sort(),
    ).toEqual(keys.sort());
  });

  // pure and seeded: the same pieces as before the layering move, for each holiday with and without the lawn and the snow
  it.each(COMBOS)(
    'draws $id the same way (garden $garden, snowing $snowing)',
    ({ id, garden, snowing }) => {
      const key = `${id}:${garden}:${snowing}` as keyof typeof golden;
      expect(digest(buildHolidayAt(id, ctx(garden, snowing), garden ? 0.2 : 0))).toBe(golden[key]);
    },
  );

  it.each(HOLIDAY_IDS)('gives %s something to show with finite coordinates', (id) => {
    const b = buildHolidayAt(id, ctx(true), 0);
    expect(pieceCount(b) + b.wire.length).toBeGreaterThan(0);
    const points = [
      ...b.wire,
      ...[b.boxes, b.cones, b.spheres, b.tori, b.bulbs, b.glowBoxes, b.pools].flatMap((g) =>
        g.flatMap((p) => [p.p, p.s]),
      ),
    ];
    for (const p of points) for (const v of p) expect(Number.isFinite(v)).toBe(true);
  });

  it('adds the lawn pieces only when the garden is shown', () => {
    const lawn = buildHolidayAt('CHRISTMAS', ctx(true), 0);
    const flat = buildHolidayAt('CHRISTMAS', ctx(false), 0);
    expect(pieceCount(lawn)).toBeGreaterThan(pieceCount(flat));
  });

  it('lowers the lawn pieces by the raise of the flat and leaves the balcony ones where they are', () => {
    const level = buildHolidayAt('CHRISTMAS', ctx(true), 0);
    const raised = buildHolidayAt('CHRISTMAS', ctx(true), 0.2);
    const flat = buildHolidayAt('CHRISTMAS', ctx(false), 0);
    const kept = flat.spheres.length;
    expect(raised.spheres.slice(0, kept)).toEqual(level.spheres.slice(0, kept));
    expect(raised.spheres.length).toBeGreaterThan(kept);
    raised.spheres.slice(kept).forEach((p, i) => {
      expect(p.p[1]).toBeCloseTo(level.spheres[kept + i].p[1] - 0.2, 9);
    });
  });
});
