import { describe, expect, it } from 'vitest';
import {
  dissolveSmallGroups,
  expandGroups,
  groupItems,
  regroupCopies,
  ungroupAll,
  ungroupItems,
} from '@/features/plans/domain/item-groups.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { commitPlan } from '@/features/plans/domain/plan-history.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import { makeItem, makePlan } from './plan.fixture';

const piece = (id: string, over = {}) => makeItem({ id, ...over });
const groupOf = (plan: { items: { id: string; group?: string }[] }, id: string) =>
  plan.items.find((i) => i.id === id)?.group;
const levels = [
  { id: 'L0', name: 'Ground', elevation: 0, height: 2.8 },
  { id: 'L1', name: 'Up', elevation: 2.8, height: 2.8 },
];

describe('grouping pieces', () => {
  it('puts the chosen pieces in one group and leaves the others alone', () => {
    const plan = makePlan({ items: [piece('a'), piece('b'), piece('c')] });
    const out = groupItems(plan, ['a', 'b'], 'g1');
    expect(groupOf(out!, 'a')).toBe('g1');
    expect(groupOf(out!, 'b')).toBe('g1');
    expect(groupOf(out!, 'c')).toBeUndefined();
  });

  it('refuses one piece, rack equipment and pieces on two levels', () => {
    const plan = makePlan({
      levels,
      items: [
        piece('a'),
        piece('b', { level: 'L1' }),
        piece('gear', { mount: { rack: 'r', u: 1, face: 'front' } as never }),
      ],
    });
    expect(groupItems(plan, ['a'], 'g')).toBeNull();
    expect(groupItems(plan, ['a', 'b'], 'g')).toBeNull();
    expect(groupItems(plan, ['a', 'gear'], 'g')).toBeNull();
  });

  it('a group that loses a member down to one dissolves', () => {
    const plan = makePlan({ items: [piece('a'), piece('b'), piece('c')] });
    const grouped = groupItems(plan, ['a', 'b', 'c'], 'g')!;
    const out = ungroupItems(grouped, ['a']);
    expect(groupOf(out, 'a')).toBeUndefined();
    expect(groupOf(out, 'b')).toBe('g');
    const last = ungroupItems(out, ['b']);
    expect(groupOf(last, 'c')).toBeUndefined();
  });

  it('a group of two shrinks to nothing when one member is deleted', () => {
    const plan = groupItems(makePlan({ items: [piece('a'), piece('b')] }), ['a', 'b'], 'g')!;
    const state = { plan, past: [], future: [], gesture: false };
    const next = commitPlan(state, { ...plan, items: plan.items.filter((i) => i.id !== 'a') });
    expect(next.plan?.items).toHaveLength(1);
    expect(groupOf(next.plan!, 'b')).toBeUndefined();
  });

  it('ungroup takes the whole group apart, not just the picked piece', () => {
    const plan = groupItems(
      makePlan({ items: [piece('a'), piece('b'), piece('c')] }),
      ['a', 'b', 'c'],
      'g',
    )!;
    const out = ungroupAll(plan, ['a']);
    expect(out.items.every((i) => i.group === undefined)).toBe(true);
  });

  it('a click on one member takes the whole group', () => {
    const plan = groupItems(
      makePlan({ items: [piece('a'), piece('b'), piece('c')] }),
      ['a', 'b'],
      'g',
    )!;
    expect(expandGroups(plan, ['a']).sort()).toEqual(['a', 'b']);
    expect(expandGroups(plan, ['c'])).toEqual(['c']);
  });

  it('copies of a group form a group of their own', () => {
    const copies = regroupCopies([
      piece('a', { group: 'g' }),
      piece('b', { group: 'g' }),
      piece('c'),
    ]);
    expect(copies[0].group).toBeDefined();
    expect(copies[0].group).toBe(copies[1].group);
    expect(copies[0].group).not.toBe('g');
    expect(copies[2].group).toBeUndefined();
  });
});

describe('loading a plan with groups', () => {
  it('drops a group of one, an empty id and a group on rack equipment', () => {
    const plan = makePlan({
      items: [
        piece('a', { group: 'solo' }),
        piece('b', { group: '' }),
        piece('c', { group: 'pair' }),
        piece('d', { group: 'pair' }),
        piece('gear', { group: 'pair', mount: { rack: 'r', u: 1, face: 'front' } as never }),
      ],
    });
    const out = dissolveSmallGroups(plan);
    expect(out.items.map((i) => i.group)).toEqual([
      undefined,
      undefined,
      'pair',
      'pair',
      undefined,
    ]);
  });

  it('keeps a group whose members stand on two levels only while each level holds two', () => {
    const plan = makePlan({
      levels,
      items: [piece('a', { group: 'g' }), piece('b', { group: 'g', level: 'L1' })],
    });
    expect(dissolveSmallGroups(plan).items.every((i) => i.group === undefined)).toBe(true);
  });

  it('returns the same plan when every group is fine', () => {
    const plan = makePlan({
      items: [piece('a', { group: 'g' }), piece('b', { group: 'g' }), piece('c')],
    });
    expect(dissolveSmallGroups(plan)).toBe(plan);
  });

  it('a saved plan keeps its groups through the load migration and loses a broken one', () => {
    const saved = makePlan({
      items: [
        piece('a', { group: 'g' }),
        piece('b', { group: 'g' }),
        piece('c', { group: 'lonely' }),
      ],
    });
    const next = migratePlanState({ plan: saved }, STARTER_VERSION);
    expect(groupOf(next.plan!, 'a')).toBe('g');
    expect(groupOf(next.plan!, 'b')).toBe('g');
    expect(groupOf(next.plan!, 'c')).toBeUndefined();
  });
});
