import { describe, expect, it } from 'vitest';
import { addTask, type MaintenanceTask } from '@/features/maintenance/domain/maintenance.utils';
import {
  SECTIONS,
  SOON_DAYS,
  buildBoard,
  dueWords,
  reminder,
  wrenchSpots,
  type BoardItem,
} from '@/features/maintenance/domain/maintenance-board.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { NOW, TODAY, battery, makeItem, makePlan, makeTask, statesOf } from './maintenance.fixture';

const board = (plan: Plan, states = {}) => buildBoard({ plan, states, now: NOW, today: TODAY });
const withTasks = (plan: Plan, ...tasks: MaintenanceTask[]) => tasks.reduce(addTask, plan);
const due = (...names: string[]) => names.map((name) => ({ id: name, name }) as BoardItem);

describe('dueWords', () => {
  it('counts days up to sixty, then months, then years', () => {
    expect(dueWords(60)).toBe('Due in 60 days');
    expect(dueWords(61)).toBe('Due in about 2 months');
    expect(dueWords(700)).toBe('Due in about 23 months');
    expect(dueWords(730)).toBe('Due in about 2 years');
    expect(dueWords(1000)).toBe('Due in about 3 years');
  });

  it('says overdue with a singular day and plural days', () => {
    expect(dueWords(-1)).toBe('Overdue 1 day');
    expect(dueWords(-2)).toBe('Overdue 2 days');
    expect(dueWords(-400)).toBe('Overdue 400 days');
  });
});

describe('sections', () => {
  it('are in the order the board shows them, and soon is two weeks', () => {
    expect(SECTIONS).toEqual(['now', 'soon', 'later', 'healthy']);
    expect(SOON_DAYS).toBe(14);
  });
});

describe('buildBoard', () => {
  it('is empty for a plan with nothing and no readings', () => {
    expect(board(makePlan())).toEqual({
      items: [],
      hidden: [],
      counts: { now: 0, soon: 0, later: 0, healthy: 0 },
    });
  });

  it('puts a snoozed task by the end of its snooze, not its own day', () => {
    const plan = withTasks(makePlan(), makeTask({ due: '2026-03-01', snooze: '2026-03-20' }));
    expect(board(plan).items[0]).toMatchObject({
      section: 'soon',
      text: 'Due in 10 days',
      days: 10,
    });
  });

  it('lists the owner tasks before automatic items of the same section, tasks by lateness then name', () => {
    const plan = withTasks(
      makePlan(),
      makeTask({ id: 'b', name: 'Beta', due: '2026-03-05' }),
      makeTask({ id: 'a', name: 'Alpha', due: '2026-03-05' }),
      makeTask({ id: 'c', name: 'Gamma', due: '2026-03-01' }),
    );
    const states = statesOf([battery('sensor.z_battery', '3'), battery('sensor.y_battery', '3')]);
    expect(board(plan, states).items.map((i) => i.id)).toEqual([
      'c',
      'a',
      'b',
      'auto:battery:sensor.y_battery',
      'auto:battery:sensor.z_battery',
    ]);
  });

  it('orders automatic items by how low they are, and an item with no number after those with one', () => {
    const states = statesOf([
      battery('sensor.a_battery', '9'),
      battery('sensor.b_battery', '4'),
      battery('binary_sensor.c_battery', 'on', { unit_of_measurement: undefined }),
    ]);
    expect(board(makePlan(), states).items.map((i) => i.id)).toEqual([
      'auto:battery:sensor.b_battery',
      'auto:battery:sensor.a_battery',
      'auto:battery:binary_sensor.c_battery',
    ]);
  });

  it('shows an automatic item again on the day its snooze ends, and after', () => {
    const states = statesOf([battery('sensor.a_battery', '3')]);
    const plan = {
      ...makePlan(),
      maintenance: { snoozed: { 'auto:battery:sensor.a_battery': '2026-03-10' } },
    };
    expect(board(plan, states).items).toHaveLength(1);
    expect(board(plan, states).hidden).toEqual([]);
    const older = {
      ...makePlan(),
      maintenance: { snoozed: { 'auto:battery:sensor.a_battery': '2026-03-01' } },
    };
    expect(board(older, states).items).toHaveLength(1);
  });

  it('gives automatic items their icon by kind', () => {
    const states = statesOf([
      battery('sensor.a_battery', '3'),
      { ...battery('sensor.t_filter_life', '5'), attributes: { unit_of_measurement: '%' } },
    ]);
    const icons = Object.fromEntries(
      board(makePlan(), states).items.map((i) => [i.auto?.kind, i.icon]),
    );
    expect(icons).toEqual({ battery: 'battery', filter: 'filter' });
  });

  it('uses the task icon, wrench when it has none', () => {
    const plan = withTasks(makePlan(), makeTask({ id: 'a', icon: 'plant' }), makeTask({ id: 'b' }));
    expect(
      board(plan)
        .items.map((i) => i.icon)
        .sort(),
    ).toEqual(['plant', 'wrench']);
  });

  it('shows an alcove task in the room it belongs to, and no place for a missing room or item', () => {
    const base = makePlan();
    const plan = withTasks(
      {
        ...base,
        rooms: [
          ...base.rooms,
          {
            id: 'nook',
            parent: 'kit',
            name: 'Nook',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            color: '#fff',
            floor: 'wood',
          },
        ],
      },
      makeTask({ id: 'a', room: 'nook', item: 'ghost' }),
    );
    const item = board(plan).items[0];
    expect(item).toMatchObject({ roomId: 'kit', roomName: 'Kitchen' });
    expect(item.itemId).toBeUndefined();
  });

  it('counts every section', () => {
    const plan = withTasks(
      makePlan(),
      makeTask({ id: 'a', due: '2026-03-01' }),
      makeTask({ id: 'b', due: '2026-03-12' }),
      makeTask({ id: 'c', due: '2026-12-12' }),
    );
    expect(board(plan, statesOf([battery('sensor.ok_battery', '90')])).counts).toEqual({
      now: 1,
      soon: 1,
      later: 1,
      healthy: 1,
    });
  });
});

describe('wrenchSpots', () => {
  const levels = [
    { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
    { id: 'L1', name: 'Up', elevation: 2.78, height: 2.78 },
  ];

  it('puts a dot on the furniture when one is known, else at the centre of the room', () => {
    const plan = withTasks(
      makePlan({ levels, items: [makeItem({ id: 'k', x: 1, y: 2, level: 'L1' })] }),
      makeTask({ id: 'a', item: 'k', room: 'kit' }),
      makeTask({ id: 'b', room: 'hall' }),
    );
    const spots = wrenchSpots(plan, board(plan).items);
    expect(spots).toEqual([
      { key: 'item:k', itemId: 'k', level: 'L1', x: 1, y: 2, count: 1, first: 'a' },
      { key: 'room:hall', roomId: 'hall', level: 'L0', x: 5, y: 1.5, count: 1, first: 'b' },
    ]);
  });

  it('counts tasks and automatic items together and points at the most urgent one', () => {
    const plan = withTasks(
      makePlan({ items: [makeItem({ id: 'smoke', entity: 'sensor.smoke_battery' })] }),
      makeTask({ id: 'a', item: 'smoke', due: '2026-03-09' }),
    );
    const states = statesOf([battery('sensor.smoke_battery', '3')]);
    const spots = wrenchSpots(plan, board(plan, states).items);
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({ key: 'item:smoke', count: 2, first: 'a' });
  });

  it('gives nothing without a place, and nothing for what is not due yet', () => {
    const plan = withTasks(
      makePlan(),
      makeTask({ id: 'a' }),
      makeTask({ id: 'b', room: 'kit', due: '2026-03-11' }),
    );
    expect(wrenchSpots(plan, board(plan).items)).toEqual([]);
  });
});

describe('reminder', () => {
  it('names up to three things and counts the rest', () => {
    const result = reminder({ ids: [] }, due('a', 'b', 'c', 'd'), '2026-03-10');
    expect(result.toast).toEqual({
      title: 'Maintenance',
      message: '4 things need attention: a, b, c and 1 more.',
    });
    expect(reminder({ ids: [] }, due('a', 'b', 'c'), '2026-03-10').toast?.message).toBe(
      '3 things need attention: a, b, c.',
    );
  });

  it('remembers the day it told and everything due now', () => {
    expect(reminder({ ids: [] }, due('a', 'b'), '2026-03-10').next).toEqual({
      day: '2026-03-10',
      ids: ['a', 'b'],
    });
  });

  it('is quiet for something already told about, keeping the day it last spoke', () => {
    const result = reminder({ day: '2026-03-01', ids: ['a'] }, due('a'), '2026-03-10');
    expect(result).toEqual({ next: { day: '2026-03-01', ids: ['a'] }, toast: null });
  });

  it('is quiet when nothing is due, and forgets what stopped being due', () => {
    expect(reminder({ day: '2026-03-01', ids: ['a'] }, [], '2026-03-10')).toEqual({
      next: { day: '2026-03-01', ids: [] },
      toast: null,
    });
  });

  it('speaks again the next day for something new', () => {
    const result = reminder({ day: '2026-03-10', ids: ['a'] }, due('a', 'b'), '2026-03-11');
    expect(result.toast?.message).toBe('2 things need attention: a, b.');
    expect(result.next.day).toBe('2026-03-11');
  });
});
