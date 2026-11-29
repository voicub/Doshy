import { describe, expect, it } from 'vitest';
import {
  RAIL_TOP,
  decorSpots,
  decorZone,
  findAnchors,
} from '@/features/vegetation/domain/season-anchors.utils';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { makeHousePlan } from './season-house.fixture';

describe('findAnchors', () => {
  it('finds the balcony by its name and bounds the building with its slab', () => {
    const a = findAnchors(makeHousePlan());
    expect(a.balcony?.id).toBe('balcony');
    expect(a.bounds).toEqual({ x0: 0, y0: 0, x1: 8, y1: 4 });
  });

  it('turns every railing item into a module along its rotation', () => {
    const { rails } = findAnchors(makeHousePlan());
    expect(rails).toHaveLength(2);
    expect(rails[0]).toMatchObject({ x: 8, y: 1, len: 2 });
    expect(rails[0].dx).toBeCloseTo(0, 9);
    expect(rails[0].dy).toBeCloseTo(1, 9);
    expect(rails[1]).toMatchObject({ x: 7, y: 2, dx: 1, dy: 0 });
  });

  it('hangs the entrance on the outside face of the door and the window outside its wall', () => {
    const a = findAnchors(makeHousePlan());
    expect(a.entrance).toMatchObject({ x: 3, y: 4, w: 0.9 });
    expect(a.entrance?.nx).toBeCloseTo(0, 9);
    expect(a.entrance?.ny).toBeCloseTo(1, 9); // the street side, away from the room
    expect(a.windows).toHaveLength(1);
    expect(a.windows[0]).toMatchObject({ x: 1.5, y: 0, w: 1.4, sill: 0.9, h: 1.2 });
    expect(a.windows[0].ny).toBeCloseTo(-1, 9);
  });

  it('ignores openings between two rooms and openings in a wall that does not exist', () => {
    const plan = makeHousePlan();
    plan.openings.push({ ...plan.openings[0], id: 'ghost', wallId: 'missing' });
    const a = findAnchors(plan);
    expect(a.entrance?.x).toBe(3); // the inner door never became the entrance
    expect(a.windows).toHaveLength(1);
  });

  it('falls back to a default footprint without walls and keeps a lone room inside its bounds', () => {
    expect(findAnchors(makePlan()).bounds).toEqual({ x0: 4, y0: 4, x1: 16, y1: 12 });
    const lone = findAnchors(makePlan({ rooms: [makeRoom({ x: 20, y: 20, w: 3, h: 2 })] }));
    expect(lone.bounds.x1).toBeGreaterThanOrEqual(23);
    expect(lone.balcony).toBeNull();
    expect(lone.entrance).toBeNull();
  });

  it('keeps the railing lights above the slab', () => {
    expect(RAIL_TOP).toBeGreaterThan(1);
  });
});

describe('decorZone and decorSpots', () => {
  const bounds = { x0: 0, y0: 0, x1: 8, y1: 4 };

  it('keeps a lawn west of the building', () => {
    const z = decorZone(bounds);
    expect(z.x1).toBeLessThan(bounds.x0);
    expect(z.x0).toBeLessThan(z.x1);
    expect(z.y0).toBeLessThan(z.y1);
  });

  it('puts every centrepiece on that lawn', () => {
    const z = decorZone(bounds);
    const s = decorSpots(bounds);
    const spots = [s.tree, s.snowman, s.bunny, ...s.pumpkins];
    for (const p of spots) {
      expect(p.x).toBeGreaterThan(z.x0);
      expect(p.x).toBeLessThan(z.x1);
      expect(p.y).toBeGreaterThan(z.y0);
      expect(p.y).toBeLessThan(z.y1);
    }
  });
});
