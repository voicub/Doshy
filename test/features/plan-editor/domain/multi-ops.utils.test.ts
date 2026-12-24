import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  centreOf,
  duplicateItems,
  liftItemsBy,
  moveItemsBy,
  putOnDesk,
  removeItems,
  selectionIds,
  setItemsElev,
  turnItemsBy,
} from '@/features/plan-editor/domain/multi-ops.utils';
import { ridersOf, setDeskHeightIn } from '@/features/standing-desk/domain/desk-carry.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const piece = (id: string, x: number, y: number, over = {}) =>
  makeItem({ id, x, y, w: 0.4, d: 0.4, h: 0.4, ...over });
const at = (plan: { items: { id: string; x: number; y: number }[] }, id: string) =>
  plan.items.find((i) => i.id === id)!;

describe('what is selected', () => {
  it('is the set when there are several, else the one piece, else nothing', () => {
    expect(selectionIds({ type: 'item', id: 'a' }, ['a', 'b'])).toEqual(['a', 'b']);
    expect(selectionIds({ type: 'item', id: 'a' }, [])).toEqual(['a']);
    expect(selectionIds({ type: 'room', id: 'r' }, [])).toEqual([]);
    expect(selectionIds(null, [])).toEqual([]);
  });
});

describe('moving several pieces', () => {
  it('slides all of them by the same distance and keeps the others', () => {
    const plan = makePlan({ items: [piece('a', 1, 1), piece('b', 3, 2), piece('c', 9, 9)] });
    const out = moveItemsBy(plan, ['a', 'b'], 0.5, -0.25);
    expect(at(out, 'a')).toMatchObject({ x: 1.5, y: 0.75 });
    expect(at(out, 'b')).toMatchObject({ x: 3.5, y: 1.75 });
    expect(at(out, 'c')).toMatchObject({ x: 9, y: 9 });
  });

  it('leaves a locked piece where it is', () => {
    const plan = makePlan({ items: [piece('a', 1, 1), piece('b', 3, 2, { locked: true })] });
    const out = moveItemsBy(plan, ['a', 'b'], 1, 0);
    expect(at(out, 'a').x).toBe(2);
    expect(at(out, 'b').x).toBe(3);
  });

  it('gives the same plan back when nothing moves', () => {
    const plan = makePlan({ items: [piece('a', 1, 1)] });
    expect(moveItemsBy(plan, ['a'], 0, 0)).toBe(plan);
    expect(moveItemsBy(plan, ['zzz'], 1, 1)).toBe(plan);
  });
});

describe('turning several pieces', () => {
  it('turns them about the middle of the selection and keeps their distances', () => {
    const plan = makePlan({ items: [piece('a', 0, 0), piece('b', 2, 0)] });
    expect(centreOf(plan.items)).toEqual({ x: 1, y: 0 });
    const out = turnItemsBy(plan, ['a', 'b'], 90); // clockwise on the plan: +x goes to +y
    expect(at(out, 'a').x).toBeCloseTo(1, 6);
    expect(at(out, 'a').y).toBeCloseTo(-1, 6);
    expect(at(out, 'b').x).toBeCloseTo(1, 6);
    expect(at(out, 'b').y).toBeCloseTo(1, 6);
    expect(out.items.map((i) => i.rot)).toEqual([90, 90]);
  });

  it('four quarter turns bring every piece back', () => {
    let plan = makePlan({ items: [piece('a', 0.3, 0.7), piece('b', 2.1, -1.2), piece('c', 5, 5)] });
    const first = plan;
    for (let i = 0; i < 4; i++) plan = turnItemsBy(plan, ['a', 'b', 'c'], 90);
    for (const id of ['a', 'b', 'c']) {
      expect(at(plan, id).x).toBeCloseTo(at(first, id).x, 2);
      expect(at(plan, id).y).toBeCloseTo(at(first, id).y, 2);
    }
    expect(plan.items.map((i) => i.rot)).toEqual([0, 0, 0]);
  });

  it('a locked piece neither moves nor turns', () => {
    const plan = makePlan({ items: [piece('a', 0, 0), piece('b', 2, 0, { locked: true })] });
    const out = turnItemsBy(plan, ['a', 'b'], 90);
    expect(at(out, 'b')).toMatchObject({ x: 2, y: 0, rot: 0 });
  });
});

describe('the height of several pieces', () => {
  it('shifts every piece and never goes below the floor', () => {
    const plan = makePlan({ items: [piece('a', 0, 0, { elev: 0.1 }), piece('b', 1, 0)] });
    const out = liftItemsBy(plan, ['a', 'b'], -0.05);
    expect(out.items.map((i) => i.elev)).toEqual([0.05, undefined]);
  });

  it('sets them all to one height, and the floor means no elevation', () => {
    const plan = makePlan({ items: [piece('a', 0, 0, { elev: 0.1 }), piece('b', 1, 0)] });
    const up = setItemsElev(plan, ['a', 'b'], 0.725);
    expect(up.items.map((i) => i.elev)).toEqual([0.725, 0.725]);
    expect(setItemsElev(up, ['a', 'b'], 0).items.map((i) => i.elev)).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('copying and deleting several pieces', () => {
  it('copies them aside with new ids, keeping their layout, and a copied group is a group of its own', () => {
    const plan = makePlan({
      items: [piece('a', 1, 1, { group: 'g' }), piece('b', 2, 1, { group: 'g' }), piece('c', 4, 4)],
    });
    const r = duplicateItems(plan, ['a', 'b', 'c'], 0.3, 0.3);
    expect(r.ids).toHaveLength(3);
    expect(r.plan.items).toHaveLength(6);
    const [a2, b2, c2] = r.ids.map((id) => at(r.plan, id));
    expect(b2.x - a2.x).toBeCloseTo(1, 6);
    expect(c2.x).toBeCloseTo(4.3, 6);
    const groups = r.ids.map((id) => r.plan.items.find((i) => i.id === id)?.group);
    expect(groups[0]).toBeDefined();
    expect(groups[0]).toBe(groups[1]);
    expect(groups[0]).not.toBe('g');
    expect(groups[2]).toBeUndefined();
  });

  it('a copy does not keep the lock or the Home Assistant link', () => {
    const plan = makePlan({
      items: [piece('a', 1, 1, { locked: true, entity: 'light.x' }), piece('b', 2, 2)],
    });
    const r = duplicateItems(plan, ['a', 'b'], 0.3, 0.3);
    const copy = at(r.plan, r.ids[0]) as { locked?: boolean; entity?: string };
    expect(copy.locked).toBeUndefined();
    expect(copy.entity).toBeUndefined();
  });

  it('removes the pieces and nothing else', () => {
    const plan = makePlan({ items: [piece('a', 1, 1), piece('b', 2, 1), piece('c', 4, 4)] });
    expect(removeItems(plan, ['a', 'b']).items.map((i) => i.id)).toEqual(['c']);
  });
});

describe('put on desk', () => {
  const KIND = 'sd_gen_160x80';
  const def = CATALOG[KIND];
  const desk = makeItem({ id: 'desk', kind: KIND, x: 2, y: 2, w: def.w, d: def.d, h: def.h });

  it('sets the others down on the top and groups them with the desk, so they ride with it', () => {
    const plan = makePlan({
      items: [
        desk,
        piece('monitor', 1.7, 2, { elev: 0.9 }), // left at an old, higher top
        piece('mug', 2.4, 2, { elev: 0.1 }),
        piece('far', 6, 6, { elev: 0.9 }),
      ],
    });
    const out = putOnDesk(plan, ['desk', 'monitor', 'mug', 'far'])!;
    const top = out.items.find((i) => i.id === 'monitor')!.elev!;
    expect(top).toBeCloseTo(0.72, 3);
    expect(out.items.find((i) => i.id === 'mug')!.elev).toBe(top);
    expect(out.items.find((i) => i.id === 'far')!.elev).toBe(0.9); // not over the desk: untouched
    expect(out.items.find((i) => i.id === 'far')!.group).toBeUndefined();
    const deskIn = out.items.find((i) => i.id === 'desk')!;
    expect(
      ridersOf(out, deskIn)
        .map((i) => i.id)
        .sort(),
    ).toEqual(['monitor', 'mug']);
    const lifted = setDeskHeightIn(out, 'desk', 1.1);
    expect(lifted.items.find((i) => i.id === 'monitor')!.elev).toBeGreaterThan(1);
  });

  it('is nothing without a desk in the selection or without anything over it', () => {
    const plan = makePlan({ items: [desk, piece('a', 6, 6), piece('b', 7, 7)] });
    expect(putOnDesk(plan, ['a', 'b'])).toBeNull();
    expect(putOnDesk(plan, ['desk', 'a'])).toBeNull();
  });
});
