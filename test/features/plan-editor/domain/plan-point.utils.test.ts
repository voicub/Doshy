import { describe, expect, it } from 'vitest';
import {
  OPENING_SNAP_DIST,
  gsnap,
  openingAt,
  planGrid,
  type Ptr,
} from '@/features/plan-editor/domain/plan-point.utils';
import { makeWall } from '@test/features/plans/domain/plan.fixture';

const plain = { shiftKey: false, altKey: false };
const at = (x: number, y: number, mods = plain): Ptr => ({ x, y, ...mods });
const SIZE = { width: 0.9, height: 2.05, sill: 0 };
const wall = makeWall(); // 4 m along x, from (0,0) to (4,0)

describe('planGrid', () => {
  it('snaps to 5 cm, to 25 cm with Shift, and not at all with Alt', () => {
    expect(planGrid(plain)).toBe(0.05);
    expect(planGrid({ shiftKey: true, altKey: false })).toBe(0.25);
    expect(planGrid({ shiftKey: false, altKey: true })).toBe(0);
  });

  it('lets Alt win over Shift', () => {
    expect(planGrid({ shiftKey: true, altKey: true })).toBe(0);
  });
});

describe('gsnap', () => {
  it('rounds to the nearest grid line without float noise', () => {
    expect(gsnap(1.23, 0.05)).toBe(1.25);
    expect(gsnap(0.3, 0.05)).toBe(0.3);
    expect(gsnap(1.13, 0.25)).toBe(1.25);
  });

  it('returns the value untouched when the grid is off', () => {
    expect(gsnap(1.2345678, 0)).toBe(1.2345678);
  });
});

describe('openingAt', () => {
  it('finds nothing when no wall is within reach', () => {
    expect(openingAt('window', at(2, OPENING_SNAP_DIST + 0.1), [wall], SIZE)).toBeNull();
    expect(openingAt('window', at(2, 0.3), [wall], SIZE, 0.2)).toBeNull();
  });

  it('ignores walls that are a point', () => {
    const dot = makeWall({ id: 'dot', a: { x: 1, y: 1 }, b: { x: 1, y: 1 } });
    expect(openingAt('window', at(1, 1), [dot], SIZE)).toBeNull();
  });

  it('centres on the snapped spot along the nearest wall with the tool size', () => {
    const far = makeWall({ id: 'far', a: { x: 0, y: 1 }, b: { x: 4, y: 1 } });
    const o = openingAt('window', at(2.02, 0.2), [far, wall], SIZE);
    expect(o).toMatchObject({ wallId: 'w1', type: 'window', t: 0.5, width: 0.9, height: 2.05 });
  });

  it('keeps the exact spot with Alt held', () => {
    const o = openingAt('window', at(2.02, 0.1, { shiftKey: false, altKey: true }), [wall], SIZE);
    expect(o?.t).toBeCloseTo(0.505, 5);
  });

  it('snaps to quarter metres with Shift held', () => {
    const o = openingAt('window', at(2.2, 0.1, { shiftKey: true, altKey: false }), [wall], SIZE);
    expect(o?.t).toBeCloseTo(2.25 / 4, 5);
  });

  it('keeps the opening inside the wall near an end', () => {
    const o = openingAt('window', at(0, 0.1), [wall], SIZE);
    expect(o?.t).toBeCloseTo(0.45 / 4, 5); // half the 0.9 m width from the end
  });

  it('gives windows no swing', () => {
    const o = openingAt('window', at(2, 0.2), [wall], SIZE);
    expect(o).not.toHaveProperty('hinge');
    expect(o).not.toHaveProperty('swing');
  });

  it('opens a door toward the pointer side, hinged at the nearer end', () => {
    expect(openingAt('door', at(2.32, 0.2), [wall], SIZE)).toMatchObject({
      swing: 'right',
      hinge: 'end',
    });
    expect(openingAt('door', at(1.68, -0.2), [wall], SIZE)).toMatchObject({
      swing: 'left',
      hinge: 'start',
    });
  });

  it('flips the hinge with Shift', () => {
    const o = openingAt('door', at(2.32, 0.2, { shiftKey: true, altKey: false }), [wall], SIZE);
    expect(o).toMatchObject({ swing: 'right', hinge: 'start' });
  });

  it('takes the wall height from the wall when it has its own', () => {
    const low = makeWall({ height: 1 });
    const o = openingAt('door', at(2, 0.1), [low], SIZE);
    expect(o!.sill + o!.height).toBeLessThanOrEqual(1);
  });
});
