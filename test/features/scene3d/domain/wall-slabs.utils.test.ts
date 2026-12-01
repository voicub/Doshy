import { describe, expect, it } from 'vitest';
import { WALL_CUT_H, WALL_H, WALL_T } from '@/features/plans/domain/geometry.utils';
import { wallSlabs } from '@/features/scene3d/domain/wall-slabs.utils';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';

const ground = { L0: true };

describe('wallSlabs', () => {
  it('turns a wall into a slab along its direction at full height', () => {
    const plan = makePlan({ walls: [makeWall({ id: 'a', a: { x: 1, y: 2 }, b: { x: 1, y: 6 } })] });
    expect(wallSlabs(plan, false, undefined, 'L0', ground)).toEqual([
      { x: 1, z: 2, ux: 0, uz: 1, len: 4, r: WALL_T / 2, y0: 0, y1: WALL_H },
    ]);
  });

  it('uses the wall own thickness and height', () => {
    const plan = makePlan({ walls: [makeWall({ thickness: 0.3, height: 1.2 })] });
    const [slab] = wallSlabs(plan, false, undefined, 'L0', ground);
    expect(slab.r).toBeCloseTo(0.15, 9);
    expect(slab.y1).toBeCloseTo(1.2, 9);
  });

  it('lowers every wall of the active storey with Cut-away on, and no other storey', () => {
    const plan = makePlan({
      levels: [
        { id: 'L0', name: 'Ground', elevation: 0, height: 3 },
        { id: 'L1', name: 'Up', elevation: 3, height: 3 },
      ],
      walls: [makeWall({ id: 'g' }), makeWall({ id: 'u', level: 'L1' })],
    });
    const slabs = wallSlabs(plan, true, undefined, 'L1', { L0: true, L1: true });
    expect(slabs.map((s) => [s.y0, s.y1])).toEqual([
      [0, WALL_H],
      [3, 3 + WALL_CUT_H],
    ]);
  });

  it('with Cut-away off lowers only the walls the automatic facing cuts', () => {
    const plan = makePlan({
      walls: [
        makeWall({ id: 'cut' }),
        makeWall({ id: 'tall', a: { x: 0, y: 5 }, b: { x: 4, y: 5 } }),
      ],
    });
    const auto = new Map<string, 'cut' | 'tall'>([
      ['cut', 'cut'],
      ['tall', 'tall'],
    ]);
    const slabs = wallSlabs(plan, false, auto, 'L0', ground);
    expect(slabs.map((s) => s.y1)).toEqual([WALL_CUT_H, WALL_H]);
  });

  it('never lowers a wall that carries a device, with Cut-away All or the automatic cut', () => {
    const plan = makePlan({
      walls: [
        makeWall({ id: 'tv' }),
        makeWall({ id: 'plain', a: { x: 0, y: 5 }, b: { x: 4, y: 5 } }),
      ],
    });
    const held = new Set(['tv']);
    expect(wallSlabs(plan, true, undefined, 'L0', ground, held).map((s) => s.y1)).toEqual([
      WALL_H,
      WALL_CUT_H,
    ]);
    const auto = new Map<string, 'cut' | 'tall'>([
      ['tv', 'cut'],
      ['plain', 'cut'],
    ]);
    expect(wallSlabs(plan, false, auto, 'L0', ground, held).map((s) => s.y1)).toEqual([
      WALL_H,
      WALL_CUT_H,
    ]);
  });

  it('keeps the cut height under a wall that is shorter than it', () => {
    const plan = makePlan({ walls: [makeWall({ height: 0.5 })] });
    expect(wallSlabs(plan, true, undefined, 'L0', ground)[0].y1).toBe(0.5);
  });

  it('draws nothing for glass, see-through fences, hidden storeys and zero-length walls', () => {
    const plan = makePlan({
      levels: [
        { id: 'L0', name: 'Ground', elevation: 0, height: 3 },
        { id: 'L1', name: 'Up', elevation: 3, height: 3 },
      ],
      walls: [
        makeWall({ id: 'glass', style: 'glass' }),
        makeWall({ id: 'fence', style: 'fence_wire' }),
        makeWall({ id: 'point', a: { x: 1, y: 1 }, b: { x: 1, y: 1 } }),
        makeWall({ id: 'hidden', level: 'L1' }),
        makeWall({ id: 'plain' }),
      ],
    });
    const slabs = wallSlabs(plan, false, undefined, 'L0', { L0: true, L1: false });
    expect(slabs).toHaveLength(1);
    expect(slabs[0].y0).toBe(0);
  });
});
