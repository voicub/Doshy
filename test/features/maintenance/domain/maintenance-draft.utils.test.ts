import { describe, expect, it } from 'vitest';
import {
  INVALID_TASK,
  TOO_MANY_TASKS,
  applyDraft,
  blankTask,
  checkDraft,
  withItem,
} from '@/features/maintenance/domain/maintenance-draft.utils';
import {
  MAX_TASKS,
  addTask,
  type MaintenanceTask,
} from '@/features/maintenance/domain/maintenance.utils';
import { makeItem, makePlan, makeTask } from './maintenance.fixture';

describe('blankTask', () => {
  it('starts monthly, due today, with the wrench and no name', () => {
    expect(blankTask('n1', '2026-03-10')).toEqual({
      id: 'n1',
      name: '',
      every: 1,
      unit: 'month',
      due: '2026-03-10',
      icon: 'wrench',
    });
  });
});

describe('withItem', () => {
  const plan = makePlan({
    items: [makeItem({ id: 'k', x: 1, y: 1 }), makeItem({ id: 'out', x: 40, y: 40 })],
  });

  it('takes the room under the furniture when the draft has none', () => {
    expect(withItem(plan, makeTask(), 'k')).toMatchObject({ item: 'k', room: 'kit' });
  });

  it('keeps the room the owner already chose', () => {
    expect(withItem(plan, makeTask({ room: 'hall' }), 'k')).toMatchObject({
      item: 'k',
      room: 'hall',
    });
  });

  it('leaves the room empty for furniture outside every room', () => {
    expect(withItem(plan, makeTask(), 'out').room).toBeUndefined();
  });

  it('clears the item for an empty or unknown choice and keeps the room', () => {
    const draft = makeTask({ item: 'k', room: 'kit' });
    expect(withItem(plan, draft, '')).toMatchObject({ item: undefined, room: 'kit' });
    expect(withItem(plan, draft, 'ghost')).toMatchObject({ item: undefined, room: 'kit' });
  });

  it('does not change the draft it was given', () => {
    const draft = makeTask();
    withItem(plan, draft, 'k');
    expect(draft).toEqual(makeTask());
  });
});

describe('checkDraft', () => {
  it('returns the valid task, made clean', () => {
    const result = checkDraft(makePlan(), makeTask({ name: ' Filter  ' }), false);
    expect(result).toEqual({ task: makeTask({ name: 'Filter' }) });
  });

  it('says what is wrong with a draft that is not a task', () => {
    for (const bad of [
      makeTask({ name: '' }),
      makeTask({ every: 0 }),
      makeTask({ due: '2026-02-30' }),
      makeTask({ every: Number.NaN }),
    ])
      expect(checkDraft(makePlan(), bad, false)).toEqual({ error: INVALID_TASK });
  });

  it('refuses one more new task when the plan is full, but still lets a task be edited', () => {
    let plan = makePlan();
    for (let i = 0; i < MAX_TASKS; i++) plan = addTask(plan, makeTask({ id: `t${i}` }));
    expect(checkDraft(plan, makeTask({ id: 'new' }), false)).toEqual({ error: TOO_MANY_TASKS });
    expect(checkDraft(plan, makeTask({ id: 't3' }), true)).toHaveProperty('task');
  });

  it('checks the name before the count', () => {
    let plan = makePlan();
    for (let i = 0; i < MAX_TASKS; i++) plan = addTask(plan, makeTask({ id: `t${i}` }));
    expect(checkDraft(plan, makeTask({ id: 'new', name: '' }), false)).toEqual({
      error: INVALID_TASK,
    });
  });
});

describe('applyDraft', () => {
  it('adds a new task', () => {
    const plan = applyDraft(makePlan(), makeTask());
    expect(plan.maintenance?.tasks).toEqual([makeTask()]);
  });

  it('replaces the task being edited, and clears the fields the owner emptied', () => {
    const old: MaintenanceTask = makeTask({
      room: 'kit',
      item: 'k',
      notes: 'size 20',
      last: '2026-02-01',
      snooze: '2026-03-20',
    });
    const plan = addTask(makePlan(), old);
    const edited = applyDraft(plan, makeTask({ name: 'Swap the filter' }), old);
    expect(edited.maintenance?.tasks).toEqual([makeTask({ name: 'Swap the filter' })]);
  });

  it('is the same plan when an edit changes nothing', () => {
    const plan = addTask(makePlan(), makeTask());
    expect(applyDraft(plan, makeTask(), makeTask())).toBe(plan);
  });
});
