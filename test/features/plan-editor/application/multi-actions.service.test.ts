import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmDeleteSelection,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  liftSelection,
  lockSelection,
  turnSelection,
  ungroupSelection,
} from '@/features/plan-editor/application/multi-actions.service';
import {
  selectedIds,
  setSelection,
  useMultiSel,
} from '@/features/plan-editor/application/multi-select.store';
import { nudgeSelection, ARROW_DIRS, NUDGE } from '@/features/plan-editor/application/nudge.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { setCameraYaw } from '@/features/scene3d/domain/camera-yaw.utils';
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
const piece = (id: string, x: number, over = {}) =>
  makeItem({ id, kind: 'ektorp', x, y: 5, w: 0.4, d: 0.4, h: 0.4, ...over });
const item = (id: string) => get().plan.items.find((i) => i.id === id);

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useMultiSel.setState({ ids: [], adding: false, marquee: null, asking: false });
  setCameraYaw(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  load(makePlan({ items: [piece('a', 1), piece('b', 2), piece('c', 3)] }));
});

describe('grouping the selection', () => {
  it('Group makes one undo step, and undo takes it back', () => {
    setSelection(['a', 'b']);
    const before = get().past.length;
    expect(groupSelection()).toBe(true);
    expect(get().past.length).toBe(before + 1);
    expect(item('a')?.group).toBeDefined();
    expect(item('a')?.group).toBe(item('b')?.group);
    expect(item('c')?.group).toBeUndefined();
    get().undo();
    expect(item('a')?.group).toBeUndefined();
  });

  it('Ungroup dissolves the group but keeps the selection', () => {
    setSelection(['a', 'b']);
    groupSelection();
    expect(ungroupSelection()).toBe(true);
    expect(item('a')?.group).toBeUndefined();
    expect(selectedIds()).toEqual(['a', 'b']);
  });

  it('one piece cannot be grouped', () => {
    setSelection(['a']);
    expect(groupSelection()).toBe(false);
  });
});

describe('moving, turning and lifting the selection', () => {
  it('the nudge pad moves every selected piece by the same step in one undo step', () => {
    setSelection(['a', 'b']);
    const before = get().past.length;
    expect(nudgeSelection(ARROW_DIRS.ArrowRight, NUDGE)).toBe(true);
    expect(item('a')?.x).toBeCloseTo(1.05, 6);
    expect(item('b')?.x).toBeCloseTo(2.05, 6);
    expect(item('c')?.x).toBe(3);
    expect(get().past.length).toBe(before + 1);
  });

  it('the pad has nothing to move when every selected piece is locked', () => {
    load(makePlan({ items: [piece('a', 1, { locked: true }), piece('b', 2, { locked: true })] }));
    setSelection(['a', 'b']);
    expect(nudgeSelection(ARROW_DIRS.ArrowRight, NUDGE)).toBe(false);
  });

  it('Turn turns them about their middle, once', () => {
    setSelection(['a', 'c']);
    const before = get().past.length;
    turnSelection(90);
    expect(item('a')?.rot).toBe(90);
    expect(item('c')?.rot).toBe(90);
    expect(item('a')?.x).toBeCloseTo(2, 6);
    expect(item('a')?.y).toBeCloseTo(4, 6);
    expect(item('c')?.y).toBeCloseTo(6, 6);
    expect(get().past.length).toBe(before + 1);
  });

  it('Raise and Lower move all of them by 5 cm, 1 cm with Shift', () => {
    setSelection(['a', 'b']);
    liftSelection(1, false);
    liftSelection(1, true);
    expect(item('a')?.elev).toBeCloseTo(0.06, 6);
    expect(item('b')?.elev).toBeCloseTo(0.06, 6);
    liftSelection(-1, false);
    expect(item('a')?.elev).toBeCloseTo(0.01, 6);
  });

  it('Lock locks them all, then unlocks them all', () => {
    setSelection(['a', 'b']);
    lockSelection();
    expect(item('a')?.locked).toBe(true);
    expect(item('b')?.locked).toBe(true);
    lockSelection();
    expect(item('a')?.locked).toBeUndefined();
  });
});

describe('copying and deleting the selection', () => {
  it('Duplicate copies all of them in one step and selects the copies', () => {
    setSelection(['a', 'b']);
    const before = get().past.length;
    duplicateSelection();
    expect(get().plan.items).toHaveLength(5);
    expect(get().past.length).toBe(before + 1);
    const ids = selectedIds();
    expect(ids).toHaveLength(2);
    expect(ids.every((id) => !['a', 'b', 'c'].includes(id))).toBe(true);
  });

  it('Delete asks first for several pieces and removes them in one undo step when confirmed', () => {
    setSelection(['a', 'b']);
    deleteSelection();
    expect(useMultiSel.getState().asking).toBe(true);
    expect(get().plan.items).toHaveLength(3); // nothing is gone before the answer
    const before = get().past.length;
    confirmDeleteSelection();
    expect(get().plan.items.map((i) => i.id)).toEqual(['c']);
    expect(get().past.length).toBe(before + 1);
    expect(get().sel).toBeNull();
    get().undo();
    expect(get().plan.items).toHaveLength(3);
  });

  it('Delete of one piece does not ask', () => {
    setSelection(['a']);
    deleteSelection();
    expect(useMultiSel.getState().asking).toBe(false);
    expect(get().plan.items.map((i) => i.id)).toEqual(['b', 'c']);
  });
});
