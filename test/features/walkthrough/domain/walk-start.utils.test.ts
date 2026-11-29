import { describe, expect, it } from 'vitest';
import {
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';
import { buildWalkWorld } from '@/features/walkthrough/domain/walk-collide.utils';
import { levelSpot, walkStart } from '@/features/walkthrough/domain/walk-start.utils';

/** A 6 x 4 m flat whose front door is in the south wall (plan y grows downward). */
const flat = () =>
  makePlan({
    rooms: [makeRoom({ id: 'hall', name: 'Hall', x: 0, y: 0, w: 6, h: 4 })],
    walls: [
      makeWall({ id: 'n', a: { x: 0, y: 0 }, b: { x: 6, y: 0 } }),
      makeWall({ id: 'e', a: { x: 6, y: 0 }, b: { x: 6, y: 4 } }),
      makeWall({ id: 's', a: { x: 6, y: 4 }, b: { x: 0, y: 4 } }),
      makeWall({ id: 'w', a: { x: 0, y: 4 }, b: { x: 0, y: 0 } }),
    ],
    openings: [
      makeOpening({ id: 'front', wallId: 's', t: 0.5, width: 0.9, type: 'door', sill: 0 }),
    ],
  });

describe('where a walk begins', () => {
  it('starts just inside the front door, about 0.9 m in, looking into the home', () => {
    const plan = flat();

    const start = walkStart(plan, buildWalkWorld(plan));

    expect(start?.walker.x).toBeCloseTo(3, 1);
    expect(start?.walker.y).toBeGreaterThan(2.9);
    expect(start?.walker.y).toBeLessThan(3.4);
    expect(start?.walker.level).toBeTruthy();
    expect(Math.cos(start?.yaw ?? 0)).toBeGreaterThan(0.9); // the door is on the south wall: the walker faces north (up the plan)
  });

  it('starts in the middle of a chosen room', () => {
    const plan = flat();

    const start = walkStart(plan, buildWalkWorld(plan), 'hall');

    expect(start?.walker.x).toBeCloseTo(3, 0);
    expect(start?.walker.y).toBeCloseTo(2, 0);
  });

  it('falls back to a room when there is no front door', () => {
    const plan = { ...flat(), openings: [] };

    const start = walkStart(plan, buildWalkWorld(plan));

    expect(start).not.toBeNull();
    expect(start?.walker.x).toBeCloseTo(3, 0);
  });

  it('has nowhere to start in a plan without floor', () => {
    const plan = makePlan({ rooms: [], walls: [], openings: [] });

    expect(walkStart(plan, buildWalkWorld(plan))).toBeNull();
  });
});

describe('where the floor button puts the walker', () => {
  it('stands on the free floor nearest to where they are', () => {
    const plan = flat();
    const world = buildWalkWorld(plan);
    const first = walkStart(plan, world);
    const level = first?.walker.level ?? '';

    const spot = levelSpot(plan, world, level, 2, 2);

    expect(spot).toMatchObject({ level });
    expect(spot?.x).toBeCloseTo(2, 0);
    expect(spot?.y).toBeCloseTo(2, 0);
  });

  it('has no spot on a storey that does not exist', () => {
    const plan = flat();

    expect(levelSpot(plan, buildWalkWorld(plan), 'nope', 2, 2)).toBeNull();
  });
});
