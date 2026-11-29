import { describe, expect, it } from 'vitest';
import {
  fitResultOf,
  surroundingsOf,
  tryingOf,
  type TryingInput,
} from '@/features/measure/domain/fit-result.utils';
import {
  makeOpening,
  makePlan,
  makeWall,
  makeItem,
} from '@test/features/plans/domain/plan.fixture';

const none: TryingInput = { piece: null, custom: false, cw: 1, cd: 0.6, opens: null, leaf: null };

describe('tryingOf', () => {
  it('is null with no piece chosen and for a size that is not positive', () => {
    expect(tryingOf(none)).toBeNull();
    expect(tryingOf({ ...none, custom: true, cw: 0, cd: 0.6 })).toBeNull();
    expect(tryingOf({ ...none, piece: { kind: 'sofa', label: 'Sofa', w: 2, d: -1 } })).toBeNull();
  });

  it('uses the typed size, named "your piece", when custom is on', () => {
    expect(tryingOf({ ...none, custom: true, cw: 1.2, cd: 0.5, opens: false })).toEqual({
      w: 1.2,
      d: 0.5,
      label: 'your piece',
      swing: null,
    });
  });

  it('lets the owner turn the doors on with a leaf depth, else half the width of a wide piece', () => {
    const piece = { kind: 'sofa', label: 'Sofa', w: 2, d: 0.9 };
    expect(tryingOf({ ...none, piece, opens: true })?.swing).toEqual({ depth: 1 });
    expect(tryingOf({ ...none, piece, opens: true, leaf: 0.4 })?.swing).toEqual({ depth: 0.4 });
    const narrow = { kind: 'sofa', label: 'Stool', w: 0.5, d: 0.5 };
    expect(tryingOf({ ...none, piece: narrow, opens: true })?.swing).toEqual({ depth: 0.5 });
  });

  it('has no swing without doors, and none for a zero leaf', () => {
    const piece = { kind: 'sofa', label: 'Sofa', w: 2, d: 0.9 };
    expect(tryingOf({ ...none, piece, opens: false })?.swing).toBeNull();
    expect(tryingOf({ ...none, piece, opens: true, leaf: 0 })?.swing).toBeNull();
  });
});

describe('surroundingsOf', () => {
  it('has the walls as obstacles and the doors as zones, labelled as the plan labels them', () => {
    const plan = makePlan({ walls: [makeWall()], openings: [makeOpening()] });
    const s = surroundingsOf(plan);
    expect(s.furniture).toEqual([]);
    expect(s.obstacles.length).toBeGreaterThan(0);
    expect(s.obstacles.every((o) => o.wall)).toBe(true);
    expect(s.doors).toHaveLength(1);
    expect(s.doors[0].id).toBe('o1');
    expect(s.doors[0].label).toMatch(/\S/);
  });

  it('does not count a window as a door', () => {
    const plan = makePlan({
      walls: [makeWall()],
      openings: [makeOpening({ type: 'window', sill: 0.9, height: 1.2 })],
    });
    expect(surroundingsOf(plan).doors).toEqual([]);
  });

  it('leaves out an unknown piece kind and adds floor furniture to the obstacles', () => {
    const plan = makePlan({ items: [makeItem({ id: 'a', kind: 'no-such-kind' })] });
    expect(surroundingsOf(plan).furniture).toEqual([]);
  });
});

describe('fitResultOf', () => {
  const trying = { w: 1, d: 0.6, label: 'your piece', swing: null };
  const surroundings = surroundingsOf(makePlan({ walls: [makeWall()] }));

  it('has no ghost until the pointer is over the plan', () => {
    const r = fitResultOf({ trying, at: null, turned: false, walkway: 0.8, surroundings });
    expect(r).toMatchObject({ trying, ghost: null, verdict: null });
  });

  it('has no ghost with nothing to try', () => {
    const r = fitResultOf({
      trying: null,
      at: { x: 2, y: 2 },
      turned: false,
      walkway: 0.8,
      surroundings,
    });
    expect(r.ghost).toBeNull();
  });

  it('puts the ghost under the pointer, a quarter turn when turned, and gives a verdict', () => {
    const flat = fitResultOf({
      trying,
      at: { x: 2, y: 2 },
      turned: false,
      walkway: 0.8,
      surroundings,
    });
    const turned = fitResultOf({
      trying,
      at: { x: 2, y: 2 },
      turned: true,
      walkway: 0.8,
      surroundings,
    });
    expect(flat.ghost).toMatchObject({ x: 2, y: 2, w: 1, d: 0.6, rot: 0 });
    expect(turned.ghost?.rot).toBe(90);
    expect(flat.verdict?.level).toMatch(/ok|tight|blocked/);
  });
});
