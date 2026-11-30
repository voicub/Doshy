import { expect, test } from 'vitest';
import {
  addDays,
  calendarLayout,
  dailyValues,
  dataFrom,
  dayKey,
  daysInMonth,
  entriesInto,
  monthGrid,
  monthName,
  rowOfWeekday,
  slotValues,
  startOfDay,
  weekdayName,
  weekdayOfRow,
} from '@/features/lovelace/domain/lovelace-grid-calendar.utils';

// Monday 30 November 2026, noon, local time (all dates here are built local so the tests do not depend on the time zone of the machine).
const NOW = new Date(2026, 10, 30, 12).getTime();
const at = (y: number, m: number, d: number, h = 0, min = 0): number =>
  new Date(y, m, d, h, min).getTime();

test('startOfDay, addDays and dayKey work on local calendar days', () => {
  expect(startOfDay(NOW)).toBe(at(2026, 10, 30));
  expect(dayKey(NOW)).toBe('2026-11-30');
  expect(dayKey(addDays(startOfDay(NOW), 1))).toBe('2026-12-01');
  expect(dayKey(addDays(startOfDay(NOW), -30))).toBe('2026-10-31');
  expect(daysInMonth(2024, 1)).toBe(29);
  expect(daysInMonth(2026, 1)).toBe(28);
});

test('addDays steps whole calendar days across a daylight saving change', () => {
  const start = at(2026, 2, 28);
  for (let n = 0; n < 5; n++)
    expect(new Date(addDays(start, n)).getDate()).toBe(28 + n > 31 ? 28 + n - 31 : 28 + n);
});

test('rows follow the first day of the week', () => {
  expect(rowOfWeekday(1, 'monday')).toBe(0);
  expect(rowOfWeekday(0, 'monday')).toBe(6);
  expect(rowOfWeekday(0, 'sunday')).toBe(0);
  expect(rowOfWeekday(6, 'saturday')).toBe(0);
  expect(rowOfWeekday(5, 'saturday')).toBe(6);
  for (const w of ['monday', 'sunday', 'saturday'] as const)
    for (let row = 0; row < 7; row++) expect(rowOfWeekday(weekdayOfRow(row, w), w)).toBe(row);
});

test('weekday and month names come from the locale', () => {
  expect(weekdayName(0, 'monday', 'en-US')).toBe('Mon');
  expect(weekdayName(0, 'sunday', 'en-US')).toBe('Sun');
  expect(monthName(0, 'en-US')).toBe('Jan');
  expect(monthName(11, 'en-US', 'long')).toBe('December');
});

test('a weeks calendar has exactly count columns and no future cells', () => {
  const l = calendarLayout(NOW, 'weeks', 4, 'monday');
  expect(l.cols).toBe(4);
  expect(l.cells).toHaveLength(22);
  expect(l.cells[0].key).toBe('2026-11-09');
  expect(l.cells[0]).toMatchObject({ col: 0, row: 0 });
  const last = l.cells[l.cells.length - 1];
  expect(last).toMatchObject({ key: '2026-11-30', col: 3, row: 0 });
  expect(l.todayKey).toBe('2026-11-30');
  expect(Math.max(...l.cells.map((c) => c.t))).toBeLessThanOrEqual(startOfDay(NOW));
});

test('weeks that start on Sunday put today one row down', () => {
  const l = calendarLayout(NOW, 'weeks', 4, 'sunday');
  expect(l.cols).toBe(4);
  expect(l.cells[0].key).toBe('2026-11-08');
  expect(l.cells[l.cells.length - 1]).toMatchObject({ key: '2026-11-30', col: 3, row: 1 });
});

test('a months calendar starts on the 1st, mid week, and marks each month', () => {
  const l = calendarLayout(NOW, 'months', 2, 'monday');
  expect(l.cells[0]).toMatchObject({ key: '2026-10-01', col: 0, row: 3 });
  expect(l.marks.map((m) => [m.col, m.month])).toEqual([
    [0, 9],
    [4, 10],
  ]);
  expect(l.cols).toBe(10);
});

test('a calendar that starts late in a month still names its first month', () => {
  const l = calendarLayout(NOW, 'weeks', 9, 'monday');
  expect(l.marks.map((m) => [m.col, m.month])).toEqual([
    [0, 9],
    [3, 10],
  ]);
  const close = calendarLayout(NOW, 'weeks', 8, 'monday'); // Nov 1 is only two columns in: no crowded label on column 0
  expect(close.marks.map((m) => [m.col, m.month])).toEqual([[2, 10]]);
});

test('a year calendar shows the last 365 days', () => {
  const l = calendarLayout(NOW, 'year', 1, 'monday');
  expect(l.cells).toHaveLength(365);
  expect(l.cols).toBe(53);
  expect(l.cells[0].t).toBe(addDays(startOfDay(NOW), -364));
});

test('counts are clamped', () => {
  expect(calendarLayout(NOW, 'weeks', 0, 'monday').cols).toBe(1);
  expect(calendarLayout(NOW, 'weeks', 500, 'monday').cols).toBe(53);
  expect(calendarLayout(NOW, 'weeks', Number.NaN, 'monday').cols).toBe(1);
  expect(monthGrid(NOW, 99).rows).toHaveLength(24);
});

test('the month grid has one row per month, oldest first, and no future days', () => {
  const g = monthGrid(NOW, 3);
  expect(g.rows.map((r) => [r.month, r.days])).toEqual([
    [8, 30],
    [9, 31],
    [10, 30],
  ]);
  expect(g.cells).toHaveLength(91);
  expect(g.cells[0]).toMatchObject({ key: '2026-09-01', row: 0, col: 0 });
  const mid = monthGrid(at(2026, 10, 15, 9), 2);
  expect(mid.cells.filter((c) => c.row === 1)).toHaveLength(15);
  expect(mid.cells[mid.cells.length - 1].key).toBe('2026-11-15');
  expect(mid.cols).toBe(31);
});

test('dailyValues aggregates per local day and skips bad points', () => {
  const pts = [
    { t: at(2026, 10, 29, 8), v: 2 },
    { t: at(2026, 10, 29, 20), v: 6 },
    { t: at(2026, 10, 30, 1), v: 10 },
    { t: at(2026, 10, 30, 2), v: Number.NaN },
  ];
  expect([...dailyValues(pts, 'mean')]).toEqual([
    ['2026-11-29', 4],
    ['2026-11-30', 10],
  ]);
  expect(dailyValues(pts, 'sum').get('2026-11-29')).toBe(8);
  expect(dailyValues(pts, 'max').get('2026-11-29')).toBe(6);
  expect(dailyValues(pts, 'min').get('2026-11-29')).toBe(2);
  expect(dailyValues(pts, 'count').get('2026-11-30')).toBe(1);
  expect(dailyValues([], 'sum').size).toBe(0);
});

test('the day of a point near midnight is its local day', () => {
  const v = dailyValues(
    [
      { t: at(2026, 10, 29, 23, 59), v: 1 },
      { t: at(2026, 10, 30, 0, 1), v: 2 },
    ],
    'sum',
  );
  expect(v.get('2026-11-29')).toBe(1);
  expect(v.get('2026-11-30')).toBe(2);
});

test('slotValues bins by weekday and hour and averages', () => {
  const pts = [
    { t: at(2026, 10, 30, 8, 10), v: 2 },
    { t: at(2026, 10, 30, 8, 50), v: 4 },
    { t: at(2026, 11, 7, 8, 0), v: 6 },
    { t: at(2026, 11, 6, 23, 0), v: 9 },
  ];
  const m = slotValues(pts, 'mean', 'monday');
  expect(m).toHaveLength(7);
  expect(m[0]).toHaveLength(24);
  expect(m[0][8]).toBe(4);
  expect(m[6][23]).toBe(9); // Sunday 6 December, last row of a Monday first week
  expect(m[1][8]).toBeNull();
  expect(slotValues(pts, 'sum', 'monday')[0][8]).toBe(12);
  expect(slotValues(pts, 'count', 'monday')[0][8]).toBe(3);
  expect(slotValues(pts, 'max', 'sunday')[1][8]).toBe(6);
  expect(slotValues(pts, 'mean', 'sunday')[0][23]).toBe(9);
});

test('slotValues of nothing is all empty', () => {
  expect(
    slotValues([], 'mean', 'monday')
      .flat()
      .every((v) => v === null),
  ).toBe(true);
});

test('entriesInto counts entries into a state but not the one already running at the start', () => {
  const from = at(2026, 10, 30);
  const segs = [
    { start: from, end: from + 100, state: 'on' },
    { start: from + 100, end: from + 200, state: 'off' },
    { start: from + 200, end: from + 300, state: 'on' },
  ];
  expect(entriesInto(segs, 'on', from)).toEqual([{ t: from + 200, v: 1 }]);
  expect(entriesInto(segs, 'open', from)).toEqual([]);
});

test('dataFrom reaches the first day of what the card shows', () => {
  expect(dataFrom(NOW, 'hours', 'weeks', 4, 7, 'monday')).toBe(addDays(startOfDay(NOW), -6));
  expect(dataFrom(NOW, 'month', 'weeks', 3, 7, 'monday')).toBe(at(2026, 8, 1));
  expect(dataFrom(NOW, 'calendar', 'weeks', 4, 7, 'monday')).toBe(at(2026, 10, 9));
  expect(dataFrom(NOW, 'calendar', 'year', 4, 7, 'monday')).toBe(addDays(startOfDay(NOW), -364));
});
