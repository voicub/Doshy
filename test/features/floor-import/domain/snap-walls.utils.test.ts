import { describe, expect, it } from 'vitest';
import { snapWallsTo } from '@/features/floor-import/domain/snap-walls.utils';
import type { Room, Wall } from '@/features/plans/domain/plan.model';
import { box, seg } from '@test/features/floor-import/domain/floor-import.fixture';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall => ({
  id,
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
  style: 'plaster',
});
const room: Room = { id: 'r', name: 'Room', x: 0, y: 0, w: 4, h: 3, color: '#fff', floor: 'wood' };

// the plan's walls are a few centimetres off the measured rectangle 4.1 x 3.1
const planWalls = [
  wall('n', 0, 0, 4, 0),
  wall('e', 4, 0, 4, 3),
  wall('s', 4, 3, 0, 3),
  wall('w', 0, 3, 0, 0),
];

describe('snapWallsTo', () => {
  it('moves each wall onto the measured line and the corners to where the lines cross', () => {
    const r = snapWallsTo(planWalls, [room], box(0.05, 0.02, 4.1, 3.1), 0.3);
    expect(r.moves.map((m) => m.id).sort()).toEqual(['e', 'n', 's', 'w']);
    const e = r.walls.find((w) => w.id === 'e');
    expect(e?.a.x).toBeCloseTo(4.15, 6);
    expect(e?.b.x).toBeCloseTo(4.15, 6);
    expect(e?.a.y).toBeCloseTo(0.02, 6);
    expect(e?.b.y).toBeCloseTo(3.12, 6);
    // the walls still meet
    const n = r.walls.find((w) => w.id === 'n');
    expect(n?.b).toEqual(e?.a);
  });

  it('moves the room edges with the walls they lay along', () => {
    const r = snapWallsTo(planWalls, [room], box(0.05, 0.02, 4.1, 3.1), 0.3);
    expect(r.rooms[0].x).toBeCloseTo(0.05, 6);
    expect(r.rooms[0].w).toBeCloseTo(4.1, 6);
    expect(r.rooms[0].h).toBeCloseTo(3.1, 6);
  });

  it('leaves walls that are too far, slanted differently, or short of overlap alone', () => {
    const far = snapWallsTo([wall('a', 0, 0, 4, 0)], [], [seg(0, 1, 4, 1)], 0.3);
    expect(far.moves).toEqual([]);
    const slanted = snapWallsTo([wall('a', 0, 0, 4, 0)], [], [seg(0, 0, 4, 1)], 0.3);
    expect(slanted.moves).toEqual([]);
    const overlap = snapWallsTo([wall('a', 0, 0, 4, 0)], [], [seg(3.5, 0.05, 9, 0.05)], 0.3);
    expect(overlap.moves).toEqual([]);
  });

  it('reports measured stretches no wall covers, and nothing when all are covered', () => {
    const target = [seg(0, 0, 4, 0), seg(0, 3, 4, 3)];
    const r = snapWallsTo([wall('a', 0, 0, 4, 0)], [], target, 0.3);
    expect(r.missing).toHaveLength(1);
    expect(r.missing[0].a.y).toBe(3);
    expect(snapWallsTo(planWalls, [], box(0, 0, 4, 3), 0.3).missing).toEqual([]);
  });

  it('lists nothing and changes nothing when the walls already sit on the lines', () => {
    const r = snapWallsTo(planWalls, [room], box(0, 0, 4, 3), 0.3);
    expect(r.moves).toEqual([]);
    expect(r.walls).toEqual(planWalls);
  });
});
