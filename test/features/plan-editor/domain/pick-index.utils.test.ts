import { describe, expect, it } from 'vitest';
import { entriesOf, pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const pillarKind = Object.keys(CATALOG).find((k) => CATALOG[k].pillar);
const upstairs = { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 };
const ground = { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 };

describe('pick index', () => {
  it('starts empty: the proxies write it, the pointer logic reads it', () => {
    expect(pickIndex.entries).toEqual([]);
  });

  it('keeps plan order and skips unknown kinds and pillars (edited in Plan mode)', () => {
    const items = [
      makeItem({ id: 'a', kind: 'ektorp' }),
      makeItem({ id: 'ghost', kind: 'no-such-kind' }),
      ...(pillarKind ? [makeItem({ id: 'p', kind: pillarKind })] : []),
      makeItem({ id: 'b', kind: 'ektorp' }),
    ];
    const out = entriesOf(makePlan({ items }), undefined, true);
    expect(out.map((e) => e.id)).toEqual(['a', 'b']);
    expect(out.map((e) => e.order)).toEqual([0, items.length - 1]);
  });

  it('shows only the active level unless all levels are asked for', () => {
    const plan = makePlan({
      levels: [ground, upstairs],
      items: [makeItem({ id: 'down', level: 'L0' }), makeItem({ id: 'up', level: 'L1' })],
    });
    expect(entriesOf(plan, 'L1', false).map((e) => e.id)).toEqual(['up']);
    expect(entriesOf(plan, 'L0', false).map((e) => e.id)).toEqual(['down']);
    expect(entriesOf(plan, 'L1', true).map((e) => e.id)).toEqual(['down', 'up']);
  });

  it('puts an item on the floor of its level', () => {
    const plan = makePlan({
      levels: [ground, upstairs],
      items: [makeItem({ id: 'up', level: 'L1' })],
    });
    expect(entriesOf(plan, 'L1', false)[0].y).toBe(2.78);
  });

  it('rebuilds only the entry of an item that changed', () => {
    const a = makeItem({ id: 'a' });
    const b = makeItem({ id: 'b', x: 3 });
    const first = entriesOf(makePlan({ items: [a, b] }), undefined, true);
    const moved = { ...b, x: 5 };
    const second = entriesOf(makePlan({ items: [a, moved] }), undefined, true);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).not.toBe(first[1]);
    expect(second[1].x).toBe(5);
  });

  it('rebuilds an entry when the item moved in the list (its pick order changed)', () => {
    const a = makeItem({ id: 'a' });
    const b = makeItem({ id: 'b' });
    const first = entriesOf(makePlan({ items: [a, b] }), undefined, true);
    const second = entriesOf(makePlan({ items: [b, a] }), undefined, true);
    expect(second.map((e) => e.id)).toEqual(['b', 'a']);
    expect(second[0]).not.toBe(first[1]);
  });
});
