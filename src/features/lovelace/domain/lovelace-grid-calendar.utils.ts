import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import type { Segment } from '@/features/lovelace/domain/lovelace-series.utils';

// The calendar maths of the heatmap card: local days, week columns (GitHub style), the month by day grid, the hour by weekday slots, and how points become one value per cell.
// Pure. Days are always LOCAL calendar days built with the Date constructor (never `+ 86400000`), so a daylight saving change cannot shift a cell.

export const WEEK_STARTS = ['monday', 'sunday', 'saturday'] as const;
export type WeekStart = (typeof WEEK_STARTS)[number];
export const CALENDAR_RANGES = ['weeks', 'months', 'year'] as const;
export type CalendarRange = (typeof CALENDAR_RANGES)[number];
export const CELL_AGGREGATES = ['sum', 'mean', 'max', 'min', 'count'] as const;
export type CellAggregate = (typeof CELL_AGGREGATES)[number];

/** The most weeks, months and days a card shows. */
export const MAX_WEEKS = 53;
export const MAX_MONTHS = 24;
export const MAX_DAYS = 365;
const DAYS_IN_WEEK = 7;
const HOURS_IN_DAY = 24;
const YEAR_DAYS = 365;
export const SLOT_ROWS = DAYS_IN_WEEK;
export const SLOT_COLS = HOURS_IN_DAY;

const WEEK_START_DOW: Record<WeekStart, number> = { sunday: 0, monday: 1, saturday: 6 };

export const startOfDay = (ms: number): number => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const addDays = (dayStart: number, n: number): number => {
  const d = new Date(dayStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};
const two = (n: number): string => String(n).padStart(2, '0');
/** `2026-03-09` of the local day containing `ms`. */
export const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
export const daysInMonth = (year: number, month: number): number =>
  new Date(year, month + 1, 0).getDate();

/** The row of a weekday (JS `getDay`: 0 = Sunday) when the week starts on `weekStart`: 0 is the first row. */
export const rowOfWeekday = (dow: number, weekStart: WeekStart): number =>
  (((dow - WEEK_START_DOW[weekStart]) % DAYS_IN_WEEK) + DAYS_IN_WEEK) % DAYS_IN_WEEK;
/** The JS weekday (0 = Sunday) shown in a row. */
export const weekdayOfRow = (row: number, weekStart: WeekStart): number =>
  (row + WEEK_START_DOW[weekStart]) % DAYS_IN_WEEK;

/** Short weekday name for a row (`Mon`), in the locale. */
export function weekdayName(
  row: number,
  weekStart: WeekStart,
  locale?: string,
  width: 'short' | 'narrow' = 'short',
): string {
  const ref = new Date(2023, 0, 1 + weekdayOfRow(row, weekStart)); // 2023-01-01 is a Sunday
  try {
    return ref.toLocaleDateString(locale, { weekday: width });
  } catch {
    return ref.toDateString().slice(0, 3);
  }
}
/** Short month name (`Mar`) in the locale. */
export function monthName(
  month: number,
  locale?: string,
  width: 'short' | 'long' = 'short',
): string {
  const ref = new Date(2023, month, 1);
  try {
    return ref.toLocaleDateString(locale, { month: width });
  } catch {
    return ref.toDateString().slice(4, 7);
  }
}

// ---- aggregation --------------------------------------------------------------------------------------------------------------

type Acc = { sum: number; count: number; min: number; max: number };
const newAcc = (): Acc => ({ sum: 0, count: 0, min: Infinity, max: -Infinity });
const addAcc = (a: Acc, v: number): void => {
  a.sum += v;
  a.count += 1;
  if (v < a.min) a.min = v;
  if (v > a.max) a.max = v;
};
/** The aggregate of what an accumulator saw; null when it saw nothing (an empty cell, except `count` of nothing which is empty too). */
function accValue(a: Acc, agg: CellAggregate): number | null {
  if (!a.count) return null;
  switch (agg) {
    case 'sum':
      return a.sum;
    case 'max':
      return a.max;
    case 'min':
      return a.min;
    case 'count':
      return a.count;
    default:
      return a.sum / a.count;
  }
}

/** One value per local day (`dayKey` -> value) from time ordered or unordered points. Days without points are absent. */
export function dailyValues(
  points: readonly SeriesPoint[],
  agg: CellAggregate,
): Map<string, number> {
  const accs = new Map<string, Acc>();
  for (const p of points) {
    if (!Number.isFinite(p.v) || !Number.isFinite(p.t)) continue;
    const k = dayKey(p.t);
    const a = accs.get(k) ?? newAcc();
    addAcc(a, p.v);
    accs.set(k, a);
  }
  const out = new Map<string, number>();
  for (const [k, a] of accs) {
    const v = accValue(a, agg);
    if (v !== null) out.set(k, v);
  }
  return out;
}

/** A 7 x 24 matrix (rows: weekdays from `weekStart`, columns: hours 0 to 23) with the aggregate of the points that fall in each local weekday and hour. Empty slots are null. */
export function slotValues(
  points: readonly SeriesPoint[],
  agg: CellAggregate,
  weekStart: WeekStart,
): (number | null)[][] {
  const accs = Array.from({ length: SLOT_ROWS * SLOT_COLS }, newAcc);
  for (const p of points) {
    if (!Number.isFinite(p.v) || !Number.isFinite(p.t)) continue;
    const d = new Date(p.t);
    addAcc(accs[rowOfWeekday(d.getDay(), weekStart) * SLOT_COLS + d.getHours()], p.v);
  }
  return Array.from({ length: SLOT_ROWS }, (_, r) =>
    Array.from({ length: SLOT_COLS }, (_, c) => accValue(accs[r * SLOT_COLS + c], agg)),
  );
}

/** Points for counting entries into a state (a door opening): one point of value 1 at the start of each segment of `state`, except one that only begins at `from` (the state it was already in). */
export const entriesInto = (
  segments: readonly Segment[],
  state: string,
  from: number,
): SeriesPoint[] =>
  segments.filter((s) => s.state === state && s.start > from).map((s) => ({ t: s.start, v: 1 }));

// ---- the calendar (weeks as columns) ----------------------------------------------------------------------------------

export type DayCell = {
  key: string;
  t: number;
  col: number;
  row: number;
  dom: number;
  month: number;
  year: number;
};
export type MonthMark = { col: number; month: number; year: number };
export type CalendarLayout = {
  cells: DayCell[];
  cols: number;
  marks: MonthMark[];
  todayKey: string;
  firstDay: number;
};

/** The first day shown for `months` (from the 1st, `count` months back) and `year` (the last 365 days). */
export function calendarStart(now: number, range: 'months' | 'year', count: number): number {
  const today = startOfDay(now);
  if (range === 'year') return addDays(today, -(YEAR_DAYS - 1));
  const d = new Date(today);
  return new Date(
    d.getFullYear(),
    d.getMonth() - (clampInt(count, 1, MAX_MONTHS) - 1),
    1,
  ).getTime();
}

const clampInt = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** Week columns up to today (no cells in the future). `weeks` ends with the current week and starts `count - 1` week starts back, so it is always exactly `count` columns. */
export function calendarLayout(
  now: number,
  range: CalendarRange,
  count: number,
  weekStart: WeekStart,
): CalendarLayout {
  const today = startOfDay(now);
  const todayRow = rowOfWeekday(new Date(today).getDay(), weekStart);
  const lastWeekStart = addDays(today, -todayRow);
  const first =
    range === 'weeks'
      ? addDays(lastWeekStart, -(clampInt(count, 1, MAX_WEEKS) - 1) * DAYS_IN_WEEK)
      : calendarStart(now, range, count);
  const firstRow = rowOfWeekday(new Date(first).getDay(), weekStart);
  const gridStart = addDays(first, -firstRow);
  const cells: DayCell[] = [];
  const marks: MonthMark[] = [];
  let index = 0;
  for (let t = gridStart; t <= today; t = addDays(t, 1), index++) {
    if (t < first) continue;
    const d = new Date(t);
    const col = Math.floor(index / DAYS_IN_WEEK);
    cells.push({
      key: dayKey(t),
      t,
      col,
      row: index % DAYS_IN_WEEK,
      dom: d.getDate(),
      month: d.getMonth(),
      year: d.getFullYear(),
    });
    if (d.getDate() === 1) marks.push({ col, month: d.getMonth(), year: d.getFullYear() });
  }
  const cols = cells.length ? cells[cells.length - 1].col + 1 : 0;
  const firstCell = cells[0];
  if (firstCell && (!marks.length || marks[0].col >= 3))
    marks.unshift({ col: 0, month: firstCell.month, year: firstCell.year });
  return { cells, cols, marks, todayKey: dayKey(today), firstDay: first };
}

// ---- the month by day grid ----------------------------------------------------------------------------------------------

export type MonthRow = { year: number; month: number; days: number };
export type MonthGridCell = { key: string; t: number; row: number; col: number; dom: number };
export type MonthGrid = {
  rows: MonthRow[];
  cells: MonthGridCell[];
  cols: number;
  todayKey: string;
};
export const MONTH_GRID_COLS = 31;

/** The last `count` months (oldest at the top), one row each, a column per day of the month; days after today are not cells. */
export function monthGrid(now: number, count: number): MonthGrid {
  const today = startOfDay(now);
  const t = new Date(today);
  const n = clampInt(count, 1, MAX_MONTHS);
  const rows: MonthRow[] = [];
  const cells: MonthGridCell[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const first = new Date(t.getFullYear(), t.getMonth() - i, 1);
    const days = daysInMonth(first.getFullYear(), first.getMonth());
    const row = rows.length;
    rows.push({ year: first.getFullYear(), month: first.getMonth(), days });
    for (let dom = 1; dom <= days; dom++) {
      const day = new Date(first.getFullYear(), first.getMonth(), dom).getTime();
      if (day > today) break;
      cells.push({ key: dayKey(day), t: day, row, col: dom - 1, dom });
    }
  }
  return { rows, cells, cols: MONTH_GRID_COLS, todayKey: dayKey(today) };
}

/** How far back the data must reach for a mode: the first day of the grid (local midnight, ms). */
export function dataFrom(
  now: number,
  mode: 'calendar' | 'hours' | 'month',
  range: CalendarRange,
  count: number,
  days: number,
  weekStart: WeekStart,
): number {
  if (mode === 'hours') return addDays(startOfDay(now), -(clampInt(days, 1, MAX_DAYS) - 1));
  if (mode === 'month') return calendarStart(now, 'months', count);
  return calendarLayout(now, range, count, weekStart).firstDay;
}
