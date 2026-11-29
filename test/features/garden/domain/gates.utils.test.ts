import { describe, expect, it } from 'vitest';
import { GATE_KINDS, gateFor } from '@/features/garden/domain/gates.utils';
import { makeOpening, makeWall } from '@test/features/plans/domain/plan.fixture';

const fence = (len: number) =>
  makeWall({ id: 'f', b: { x: len, y: 0 }, style: 'fence_picket', height: 1 });

describe('gateFor', () => {
  it('centres a garden gate on a free fence and sits it on the ground', () => {
    const gate = gateFor(fence(6), [], 'garden');

    expect(gate).toMatchObject({ wallId: 'f', t: 0.5, width: GATE_KINDS.garden.width, sill: 0 });
  });

  it('makes a driveway gate wider than a garden gate', () => {
    expect(GATE_KINDS.driveway.width).toBeGreaterThan(GATE_KINDS.garden.width);
    expect(gateFor(fence(8), [], 'driveway')?.width).toBe(GATE_KINDS.driveway.width);
  });

  it('never makes a gate taller than the fence', () => {
    const low = makeWall({ id: 'f', b: { x: 6, y: 0 }, style: 'fence_picket', height: 0.6 });

    expect(gateFor(low, [], 'driveway')?.height).toBe(0.6);
  });

  it('picks the free stretch nearest the middle when something already hangs there', () => {
    const taken = makeOpening({ id: 'o', wallId: 'f', t: 0.5, width: 1 });

    const gate = gateFor(fence(6), [taken], 'garden');

    expect(gate).not.toBeNull();
    expect(Math.abs((gate?.t ?? 0) * 6 - 3)).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it('ignores openings of other walls and refuses when no stretch is wide enough', () => {
    const elsewhere = makeOpening({ id: 'o', wallId: 'other', t: 0.5, width: 1 });
    expect(gateFor(fence(6), [elsewhere], 'garden')?.t).toBe(0.5);

    expect(gateFor(fence(2), [], 'driveway')).toBeNull();
  });
});
