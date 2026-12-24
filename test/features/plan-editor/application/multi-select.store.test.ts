import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  selectedIds,
  selectMany,
  selectWithGroup,
  setAdding,
  setSelection,
  toggleInSelection,
  useMultiSel,
} from '@/features/plan-editor/application/multi-select.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/core/services/db/db-storage.utils', () => ({
  dbStorage: () => ({
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    bind: () => undefined,
  }),
}));

const get = () => useStore.getState();
const multi = () => useMultiSel.getState();
const piece = (id: string, x: number, over = {}) =>
  makeItem({ id, kind: 'ektorp', x, y: 1, w: 0.4, d: 0.4, h: 0.4, ...over });

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useMultiSel.setState({ ids: [], adding: false, marquee: null, asking: false });
}

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  load(makePlan({ items: [piece('a', 1), piece('b', 2), piece('c', 3), piece('d', 4)] }));
});

describe('selecting several pieces', () => {
  it('two or more pieces are a multi selection and the last one is the plan selection', () => {
    setSelection(['a', 'b']);
    expect(multi().ids).toEqual(['a', 'b']);
    expect(get().sel).toEqual({ type: 'item', id: 'b' });
    expect(selectedIds()).toEqual(['a', 'b']);
  });

  it('one piece is the plain selection, none clears it', () => {
    setSelection(['a']);
    expect(multi().ids).toEqual([]);
    expect(selectedIds()).toEqual(['a']);
    setSelection([]);
    expect(get().sel).toBeNull();
    expect(selectedIds()).toEqual([]);
  });

  it('Shift click adds a piece and a second one takes it out again', () => {
    setSelection(['a']);
    toggleInSelection('b');
    toggleInSelection('c');
    expect(selectedIds()).toEqual(['a', 'b', 'c']);
    toggleInSelection('b');
    expect(selectedIds()).toEqual(['a', 'c']);
    toggleInSelection('a');
    expect(selectedIds()).toEqual(['c']);
    expect(multi().ids).toEqual([]);
  });

  it('a click on one member of a group selects the whole group; Shift click adds or removes it whole', () => {
    load(
      makePlan({
        items: [piece('a', 1, { group: 'g' }), piece('b', 2, { group: 'g' }), piece('c', 3)],
      }),
    );
    selectWithGroup('a');
    expect([...selectedIds()].sort()).toEqual(['a', 'b']);
    toggleInSelection('c');
    expect([...selectedIds()].sort()).toEqual(['a', 'b', 'c']);
    toggleInSelection('b'); // out: the whole group goes
    expect(selectedIds()).toEqual(['c']);
  });

  it('a rectangle adds to what is selected and takes the groups of what it catches', () => {
    load(
      makePlan({
        items: [
          piece('a', 1, { group: 'g' }),
          piece('b', 2, { group: 'g' }),
          piece('c', 3),
          piece('d', 4),
        ],
      }),
    );
    setSelection(['d']);
    selectMany(['a'], true);
    expect([...selectedIds()].sort()).toEqual(['a', 'b', 'd']);
    selectMany(['c'], false);
    expect(selectedIds()).toEqual(['c']);
  });

  it('any other change of the plan selection (Esc, Tab, a click on a panel list) collapses the set', () => {
    setSelection(['a', 'b', 'c']);
    get().select({ type: 'item', id: 'b' }); // b is in the set, but the choice came from elsewhere
    expect(multi().ids).toEqual([]);
    setSelection(['a', 'b']);
    get().select(null);
    expect(multi().ids).toEqual([]);
  });

  it('a piece that is deleted or undone away leaves the set, and the set dissolves below two', () => {
    setSelection(['a', 'b', 'c']);
    get().editPlan((p) => ({ ...p, items: p.items.filter((i) => i.id !== 'a') }));
    expect(multi().ids).toEqual(['b', 'c']);
    get().editPlan((p) => ({ ...p, items: p.items.filter((i) => i.id !== 'b') }));
    expect(multi().ids).toEqual([]);
  });

  it('leaving the Furniture view clears the set and Select several', () => {
    setSelection(['a', 'b']);
    setAdding(true);
    get().setView('plan');
    expect(multi().ids).toEqual([]);
    expect(multi().adding).toBe(false);
  });

  it('cannot select a piece that is not there', () => {
    setSelection(['a', 'nope']);
    expect(selectedIds()).toEqual(['a']);
  });
});
