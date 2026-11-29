import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import {
  makeItem,
  makePlan,
  makeTask,
} from '@test/features/maintenance/domain/maintenance.fixture';

type Call = { method: string; args: unknown[] };
const holder = vi.hoisted(() => ({ plan: undefined as unknown as Plan, calls: [] as Call[] }));

// The plans store is the shared plan the whole app edits; this test only looks at what maintenance asks of it.
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: Object.assign(() => undefined, {
    getState: () => ({
      get plan() {
        return holder.plan;
      },
      setActiveLevel: (...args: unknown[]) => holder.calls.push({ method: 'setActiveLevel', args }),
      setView: (...args: unknown[]) => holder.calls.push({ method: 'setView', args }),
      setFocusRoom: (...args: unknown[]) => holder.calls.push({ method: 'setFocusRoom', args }),
      select: (...args: unknown[]) => holder.calls.push({ method: 'select', args }),
      editPlan: (edit: (plan: Plan) => Plan) => {
        holder.plan = edit(holder.plan);
        holder.calls.push({ method: 'editPlan', args: [] });
      },
      undo: () => holder.calls.push({ method: 'undo', args: [] }),
      redo: () => holder.calls.push({ method: 'redo', args: [] }),
    }),
  }),
}));

import {
  editMaintenance,
  redoMaintenance,
  saveTaskDraft,
  showOnModel,
  undoMaintenance,
} from '@/features/maintenance/application/use-maintenance-plan';

const levels = [
  { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
  { id: 'L1', name: 'Up', elevation: 2.78, height: 2.78 },
];

beforeEach(() => {
  holder.calls = [];
  holder.plan = makePlan({ levels, items: [makeItem({ id: 'k', x: 1, y: 1, level: 'L1' })] });
});

const names = () => holder.calls.map((c) => c.method);

describe('showOnModel', () => {
  it('goes to the storey, the Live view, the room and selects the furniture', () => {
    showOnModel({ itemId: 'k' });
    expect(holder.calls).toEqual([
      { method: 'setActiveLevel', args: ['L1'] },
      { method: 'setView', args: ['live'] },
      { method: 'setFocusRoom', args: ['kit'] },
      { method: 'select', args: [{ type: 'item', id: 'k' }] },
    ]);
  });

  it('shows a room alone without selecting anything', () => {
    showOnModel({ roomId: 'hall' });
    expect(holder.calls).toEqual([
      { method: 'setActiveLevel', args: ['L0'] },
      { method: 'setView', args: ['live'] },
      { method: 'setFocusRoom', args: ['hall'] },
    ]);
  });

  it('keeps the storey when neither the room nor the furniture exist any more', () => {
    showOnModel({ roomId: 'ghost' });
    expect(names()).toEqual(['setView', 'setFocusRoom']);
  });
});

describe('saveTaskDraft', () => {
  it('adds a new task as one edit and reports no error', () => {
    expect(saveTaskDraft(makeTask({ id: 'n1' }))).toBeNull();
    expect(holder.plan.maintenance?.tasks?.map((t) => t.id)).toEqual(['n1']);
    expect(names()).toEqual(['editPlan']);
  });

  it('replaces the task being edited', () => {
    saveTaskDraft(makeTask());
    expect(saveTaskDraft(makeTask({ name: 'Swapped' }), makeTask())).toBeNull();
    expect(holder.plan.maintenance?.tasks?.map((t) => t.name)).toEqual(['Swapped']);
  });

  it('returns the problem and edits nothing for a draft that is not a task', () => {
    expect(saveTaskDraft(makeTask({ name: '' }))).toMatch(/^Enter a task name/);
    expect(holder.calls).toEqual([]);
  });
});

describe('editing and history', () => {
  it('passes a plan edit on as one edit', () => {
    editMaintenance((p) => ({ ...p, walls: [] }));
    expect(names()).toEqual(['editPlan']);
  });

  it('undoes and redoes through the plan', () => {
    undoMaintenance();
    redoMaintenance();
    expect(names()).toEqual(['undo', 'redo']);
  });
});
