import { describe, expect, it } from 'vitest';
import {
  BATTERY_DEFAULT,
  MAX_HISTORY,
  MAX_TASKS,
  addTask,
  effectiveDue,
  ignoreAuto,
  patchTask,
  restoreAuto,
  sanitizeMaintenance,
  setBatteryBelow,
  snoozeAuto,
  snoozeTask,
  taskIds,
  taskOf,
  withMaintenance,
} from '@/features/maintenance/domain/maintenance.utils';
import { addDays } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makePlan, makeTask } from './maintenance.fixture';

const raw = (over: Record<string, unknown> = {}): unknown => ({ ...makeTask(), ...over });

describe('taskOf', () => {
  it('replaces control characters and angle brackets in a name by a space and joins the spaces', () => {
    expect(taskOf(raw({ name: '  Clean\u0000 the <b>gutters</b>\n now ' }))?.name).toBe(
      'Clean the b gutters /b now',
    );
  });

  it('cuts a name at 80 characters and notes at 400', () => {
    expect(taskOf(raw({ name: 'x'.repeat(100) }))?.name).toHaveLength(80);
    expect(taskOf(raw({ notes: 'y'.repeat(500) }))?.notes).toHaveLength(400);
  });

  it('refuses a name that is only control characters or brackets', () => {
    expect(taskOf(raw({ name: '<>\u0001 ' }))).toBeUndefined();
    expect(taskOf(raw({ name: 42 }))).toBeUndefined();
  });

  it('keeps the line breaks of notes and squeezes other spaces, and drops empty notes', () => {
    expect(taskOf(raw({ notes: 'size 20x25\n\nbuy two\t\tfrom <shop>' }))?.notes).toBe(
      'size 20x25\n\nbuy two from shop',
    );
    expect(taskOf(raw({ notes: ' \n ' }))?.notes).toBeUndefined();
  });

  it('allows each unit up to ten years and no more', () => {
    for (const [unit, max] of [
      ['day', 3650],
      ['week', 520],
      ['month', 120],
      ['year', 10],
    ] as const) {
      expect(taskOf(raw({ unit, every: max }))?.every, unit).toBe(max);
      expect(taskOf(raw({ unit, every: max + 1 })), unit).toBeUndefined();
    }
  });

  it('wants a whole number of at least one', () => {
    for (const every of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '3', null])
      expect(taskOf(raw({ every })), String(every)).toBeUndefined();
  });

  it('wants a safe id and a real due day, and drops a bad optional field instead of the task', () => {
    expect(taskOf(raw({ id: 'has space' }))).toBeUndefined();
    expect(taskOf(raw({ id: 'x'.repeat(61) }))).toBeUndefined();
    expect(taskOf(raw({ id: 'x'.repeat(60) }))).toBeDefined();
    expect(taskOf(raw({ due: '2026-02-30' }))).toBeUndefined();
    const task = taskOf(
      raw({
        room: 'bad room',
        item: 7,
        last: 'never',
        snooze: 'soon',
        icon: 'rocket',
        history: ['x'],
      }),
    );
    expect(task).toEqual(makeTask());
  });

  it('keeps the newest twenty valid days of the history', () => {
    const days = Array.from({ length: 25 }, (_, i) => addDays('2026-01-01', i));
    const history = taskOf(raw({ history: ['nope', ...days] }))?.history;
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history?.[0]).toBe(days[5]);
    expect(history?.at(-1)).toBe(days[24]);
  });

  it('is not a task for anything that is not a record', () => {
    for (const v of [null, 'task', 3, [], undefined]) expect(taskOf(v)).toBeUndefined();
  });
});

describe('sanitizeMaintenance', () => {
  it('caps the tasks at MAX_TASKS and drops repeated ids', () => {
    const tasks = Array.from({ length: MAX_TASKS + 10 }, (_, i) => makeTask({ id: `t${i}` }));
    expect(sanitizeMaintenance({ tasks: [tasks[0], ...tasks] })?.tasks).toHaveLength(MAX_TASKS);
  });

  it('caps the snoozed items and the ignored ones at 200 each', () => {
    const ids = Array.from({ length: 250 }, (_, i) => `auto:battery:sensor.b${i}`);
    const out = sanitizeMaintenance({
      snoozed: Object.fromEntries(ids.map((id) => [id, '2026-04-01'])),
      ignored: ids,
    });
    expect(Object.keys(out?.snoozed ?? {})).toHaveLength(200);
    expect(out?.ignored).toHaveLength(200);
  });

  it('keeps one copy of an ignored id and refuses ids that are not automatic ones', () => {
    expect(
      sanitizeMaintenance({
        ignored: [
          'auto:battery:sensor.a',
          'auto:battery:sensor.a',
          'auto:Battery:x',
          'auto:battery:',
        ],
      })?.ignored,
    ).toEqual(['auto:battery:sensor.a']);
  });

  it('rounds the battery threshold into 5..50 and does not store the default', () => {
    const below = (batteryBelow: unknown) => sanitizeMaintenance({ batteryBelow })?.batteryBelow;
    expect([below(4), below(5), below(12.6), below(50), below(51)]).toEqual([5, 5, 13, 50, 50]);
    expect(below(BATTERY_DEFAULT)).toBeUndefined();
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, '30', null])
      expect(below(v), String(v)).toBeUndefined();
  });

  it('is nothing for data with nothing valid in it', () => {
    expect(
      sanitizeMaintenance({
        tasks: [{ id: 'x' }],
        snoozed: { a: 'b' },
        ignored: [3],
        batteryBelow: 'x',
      }),
    ).toBeUndefined();
    expect(sanitizeMaintenance(null)).toBeUndefined();
    expect(sanitizeMaintenance([])).toBeUndefined();
  });
});

describe('withMaintenance', () => {
  it('returns a plan without maintenance data as it is', () => {
    const plan = makePlan();
    expect(withMaintenance(plan)).toBe(plan);
  });

  it('removes data with nothing valid, keeping the rest of the plan', () => {
    const plan = { ...makePlan(), maintenance: { tasks: [] } } as Plan;
    const out = withMaintenance(plan);
    expect('maintenance' in out).toBe(false);
    expect(out.rooms).toBe(plan.rooms);
  });

  it('cleans what is broken into a new plan and leaves the clean part alone', () => {
    const plan = {
      ...makePlan(),
      maintenance: { tasks: [makeTask(), { id: 'bad' }], batteryBelow: 99 },
    } as unknown as Plan;
    const out = withMaintenance(plan);
    expect(out).not.toBe(plan);
    expect(out.maintenance).toEqual({ tasks: [makeTask()], batteryBelow: 50 });
  });
});

describe('plan edits that change nothing return the same plan', () => {
  const plan = addTask(makePlan(), makeTask());

  it('an edit that leaves the task as it was', () => {
    expect(patchTask(plan, 't1', { name: 'Replace the HVAC filter' })).toBe(plan);
    expect(patchTask(plan, 'missing', { name: 'x' })).toBe(plan);
  });

  it('an automatic id that is not one, a repeat of a hide, restoring what is not hidden', () => {
    expect(snoozeAuto(plan, 'battery:x', '2026-03-10', 1)).toBe(plan);
    expect(ignoreAuto(plan, 'junk')).toBe(plan);
    const hidden = ignoreAuto(plan, 'auto:battery:sensor.a');
    expect(ignoreAuto(hidden, 'auto:battery:sensor.a')).toBe(hidden);
    expect(restoreAuto(plan, 'auto:battery:sensor.a')).toBe(plan);
    expect(restoreAuto(makePlan(), 'auto:battery:sensor.a').maintenance).toBeUndefined();
  });
});

describe('snoozing', () => {
  it('puts off for at least one day, whatever the count', () => {
    const plan = addTask(makePlan(), makeTask());
    for (const days of [0, -3, 0.4]) {
      const task = snoozeTask(plan, 't1', '2026-03-10', days).maintenance?.tasks?.[0];
      expect(task?.snooze, String(days)).toBe('2026-03-11');
    }
    expect(
      snoozeAuto(makePlan(), 'auto:battery:sensor.a', '2026-03-10', 0).maintenance?.snoozed,
    ).toEqual({
      'auto:battery:sensor.a': '2026-03-11',
    });
  });

  it('a task that does not exist is not snoozed', () => {
    const plan = makePlan();
    expect(snoozeTask(plan, 'nope', '2026-03-10', 1)).toBe(plan);
  });

  it('restoring removes a snooze and a hide together, and the last one out leaves no field', () => {
    let plan = snoozeAuto(makePlan(), 'auto:battery:sensor.a', '2026-03-10', 3);
    plan = ignoreAuto(plan, 'auto:battery:sensor.a');
    expect(restoreAuto(plan, 'auto:battery:sensor.a').maintenance).toBeUndefined();
  });

  it('the day a task counts as due is its own, or its snooze when later', () => {
    expect(effectiveDue({ due: '2026-03-01' })).toBe('2026-03-01');
    expect(effectiveDue({ due: '2026-03-01', snooze: '2026-03-05' })).toBe('2026-03-05');
  });
});

describe('setBatteryBelow and taskIds', () => {
  it('stores a threshold other than the default, clamped, and drops it again at the default', () => {
    const set = setBatteryBelow(makePlan(), 30);
    expect(set.maintenance?.batteryBelow).toBe(30);
    expect(setBatteryBelow(set, 99).maintenance?.batteryBelow).toBe(50);
    expect(setBatteryBelow(set, BATTERY_DEFAULT).maintenance).toBeUndefined();
  });

  it('lists the ids in use', () => {
    expect(taskIds(makePlan())).toEqual([]);
    expect(taskIds(addTask(addTask(makePlan(), makeTask()), makeTask({ id: 't2' })))).toEqual([
      't1',
      't2',
    ]);
  });
});
