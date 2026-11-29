import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePlan, makeRoom, makeWall } from '@test/features/plans/domain/plan.fixture';
import type { cutsAt as cutsAtType } from '@/features/scene3d/application/facing-state.store';
import { wallCuts } from '@/features/scene3d/domain/wall-facing.utils';

// the store reads the plan and the walker: a plain stand-in for each
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create(() => ({ plan: {}, cutaway: false })) };
});
vi.mock('@/features/walkthrough/application/walk.store', () => ({ useWalking: () => false }));

const square = makePlan({
  rooms: [makeRoom({ id: 'A', x: 0, y: 0, w: 4, h: 4 })],
  walls: [
    makeWall({ id: 'n', a: { x: -0.06, y: -0.06 }, b: { x: 4.06, y: -0.06 } }),
    makeWall({ id: 'e', a: { x: 4.06, y: -0.06 }, b: { x: 4.06, y: 4.06 } }),
    makeWall({ id: 's', a: { x: 4.06, y: 4.06 }, b: { x: -0.06, y: 4.06 } }),
    makeWall({ id: 'w', a: { x: -0.06, y: 4.06 }, b: { x: -0.06, y: -0.06 } }),
  ],
});

type CutsAt = typeof cutsAtType;

async function load() {
  vi.resetModules();
  return import('@/features/scene3d/application/facing-state.store');
}

describe('publishFacing', () => {
  it('starts at the default isometric azimuth', async () => {
    const { facingAzimuth } = await load();
    expect(facingAzimuth()).toBe(45);
  });

  it('publishes only when the camera has turned two degrees or more', async () => {
    const { facingAzimuth, publishFacing } = await load();
    publishFacing(46.9);
    expect(facingAzimuth()).toBe(45);
    publishFacing(47);
    expect(facingAzimuth()).toBe(47);
    publishFacing(46);
    expect(facingAzimuth()).toBe(47);
  });

  it('measures the turn the short way round the circle', async () => {
    const { facingAzimuth, publishFacing } = await load();
    publishFacing(359);
    expect(facingAzimuth()).toBe(359);
    publishFacing(1); // 2 degrees on from 359
    expect(facingAzimuth()).toBe(1);
    publishFacing(0); // 1 degree: not yet
    expect(facingAzimuth()).toBe(1);
  });
});

describe('cutsAt', () => {
  let cutsAt: CutsAt;
  beforeEach(async () => {
    ({ cutsAt } = await load());
  });

  it('is the rule of the walls for that plan, storey and azimuth', () => {
    expect(cutsAt(square, 'L0', 45)).toEqual(wallCuts(square, 'L0', 45));
  });

  it('answers the very same map while nothing changed, so it can be a dependency', () => {
    const first = cutsAt(square, 'L0', 45);
    expect(cutsAt(square, 'L0', 45)).toBe(first);
  });

  it('works again for another azimuth, storey or plan', () => {
    const first = cutsAt(square, 'L0', 45);
    const turned = cutsAt(square, 'L0', 135);
    expect(turned).not.toBe(first);
    expect(turned.get('s')).toBe('tall');
    expect(cutsAt({ ...square }, 'L0', 135)).not.toBe(turned);
  });

  it('remembers the last answer for the same plan so a wall on the threshold does not flip', () => {
    // 10 degrees: the east wall faces the camera by 0.17, over the plain 0.15 but not the 0.2 a standing wall needs
    expect(cutsAt(square, 'L0', 0).get('e')).toBe('tall');
    expect(cutsAt(square, 'L0', 10).get('e')).toBe('tall');
    expect(cutsAt(makePlan({ ...square }), 'L0', 10).get('e')).toBe('cut'); // a new plan starts from scratch
  });
});
