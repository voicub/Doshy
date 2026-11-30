import {
  SLOT_COLS,
  SLOT_ROWS,
  calendarLayout,
  dailyValues,
  dayKey,
  monthGrid,
  monthName,
  rowOfWeekday,
  slotValues,
  weekdayName,
  type CalendarRange,
  type CellAggregate,
  type WeekStart,
} from '@/features/lovelace/domain/lovelace-grid-calendar.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// The heatmap as a plain grid: a frame (rows, columns, cells, labels) for each of the three modes, the value of every cell, and how the grid fits the width of the card. Pure.

export const HEAT_MODES = ['calendar', 'hours', 'month'] as const;
export type HeatMode = (typeof HEAT_MODES)[number];

export type FrameCell = { key: string; row: number; col: number; title: string };
export type Label = { index: number; text: string };
export type GridFrame = {
  rows: number;
  cols: number;
  cells: FrameCell[];
  rowLabels: Label[];
  colLabels: Label[];
  /** the cell of today (calendar and month) or of this weekday and hour (hours) */ nowKey:
    string | null;
};

export type FrameInput = {
  mode: HeatMode;
  now: number;
  range: CalendarRange;
  /** weeks or months (calendar), months (month) */ count: number;
  weekStart: WeekStart;
  locale?: string;
};

const dayFormats = new Map<string, Intl.DateTimeFormat>();
/** `Mon, Nov 30, 2026`. One formatter per locale: building one per cell would cost most of a paint of a year of days. */
const dayTitle = (t: number, locale?: string): string => {
  try {
    const key = locale ?? '';
    let f = dayFormats.get(key);
    if (!f) {
      f = new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      dayFormats.set(key, f);
    }
    return f.format(t);
  } catch {
    return dayKey(t);
  }
};
const hourText = (h: number): string => `${String(h).padStart(2, '0')}:00`;
export const slotKey = (row: number, col: number): string => `${row}-${col}`;

/** Every `step`th hour as a column label (0, 3, 6 ...). */
const HOUR_LABEL_STEP = 3;
/** Monday, Wednesday and Friday (JS weekdays) get a label in the calendar. */
const MARKED_WEEKDAYS = [1, 3, 5];
/** Day of the month labels in the month grid. */
const DAY_LABELS = [1, 5, 10, 15, 20, 25, 30];

function calendarFrame(i: FrameInput): GridFrame {
  const lay = calendarLayout(i.now, i.range, i.count, i.weekStart);
  return {
    rows: 7,
    cols: lay.cols,
    cells: lay.cells.map((c) => ({
      key: c.key,
      row: c.row,
      col: c.col,
      title: dayTitle(c.t, i.locale),
    })),
    rowLabels: MARKED_WEEKDAYS.map((dow) => ({
      index: rowOfWeekday(dow, i.weekStart),
      text: weekdayName(rowOfWeekday(dow, i.weekStart), i.weekStart, i.locale),
    })),
    colLabels: lay.marks.map((m) => ({ index: m.col, text: monthName(m.month, i.locale) })),
    nowKey: lay.todayKey,
  };
}

function hoursFrame(i: FrameInput): GridFrame {
  const cells: FrameCell[] = [];
  for (let row = 0; row < SLOT_ROWS; row++) {
    const day = weekdayName(row, i.weekStart, i.locale);
    for (let col = 0; col < SLOT_COLS; col++)
      cells.push({
        key: slotKey(row, col),
        row,
        col,
        title: `${day} ${hourText(col)} to ${hourText((col + 1) % 24)}`,
      });
  }
  const d = new Date(i.now);
  return {
    rows: SLOT_ROWS,
    cols: SLOT_COLS,
    cells,
    rowLabels: Array.from({ length: SLOT_ROWS }, (_, row) => ({
      index: row,
      text: weekdayName(row, i.weekStart, i.locale),
    })),
    colLabels: Array.from({ length: SLOT_COLS / HOUR_LABEL_STEP }, (_, k) => ({
      index: k * HOUR_LABEL_STEP,
      text: String(k * HOUR_LABEL_STEP),
    })),
    nowKey: slotKey(rowOfWeekday(d.getDay(), i.weekStart), d.getHours()),
  };
}

function monthFrame(i: FrameInput): GridFrame {
  const g = monthGrid(i.now, i.count);
  const spansYears = g.rows.some((r) => r.year !== g.rows[0].year);
  return {
    rows: g.rows.length,
    cols: g.cols,
    cells: g.cells.map((c) => ({
      key: c.key,
      row: c.row,
      col: c.col,
      title: dayTitle(c.t, i.locale),
    })),
    rowLabels: g.rows.map((r, row) => ({
      index: row,
      text: spansYears
        ? `${monthName(r.month, i.locale)} ${String(r.year).slice(2)}`
        : monthName(r.month, i.locale),
    })),
    colLabels: DAY_LABELS.map((d) => ({ index: d - 1, text: String(d) })),
    nowKey: g.todayKey,
  };
}

export const gridFrame = (i: FrameInput): GridFrame =>
  i.mode === 'hours' ? hoursFrame(i) : i.mode === 'month' ? monthFrame(i) : calendarFrame(i);

/** The value of each cell (by cell key): one aggregate per day (calendar, month) or per weekday and hour (hours). Cells without data are absent. */
export function heatValues(
  mode: HeatMode,
  points: readonly SeriesPoint[],
  agg: CellAggregate,
  weekStart: WeekStart,
): Map<string, number> {
  if (mode !== 'hours') return dailyValues(points, agg);
  const out = new Map<string, number>();
  slotValues(points, agg, weekStart).forEach((row, r) =>
    row.forEach((v, c) => {
      if (v !== null) out.set(slotKey(r, c), v);
    }),
  );
  return out;
}

export type HeatSummary = {
  min: number;
  max: number;
  mean: number;
  count: number;
  peak: FrameCell | null;
  low: FrameCell | null;
};

/** The range of the values that fall on cells of the frame, and which cells hold the highest and the lowest. Null without any. */
export function summarize(
  frame: GridFrame,
  values: ReadonlyMap<string, number>,
): HeatSummary | null {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  let peak: FrameCell | null = null;
  let low: FrameCell | null = null;
  for (const c of frame.cells) {
    const v = values.get(c.key);
    if (v === undefined) continue;
    sum += v;
    count++;
    if (v > max) {
      max = v;
      peak = c;
    }
    if (v < min) {
      min = v;
      low = c;
    }
  }
  return count ? { min, max, mean: sum / count, count, peak, low } : null;
}

// ---- fitting the grid to the card ---------------------------------------------------------------------------------------------

export type FitInput = {
  /** px available for labels and cells */ avail: number;
  cols: number;
  rows: number;
  /** px between cells */ gap: number;
  /** px, 0: from the width */ cellSize: number;
  /** px of the row labels' column */ labelW: number;
  /** calendar cells are squares; the others stretch with the width up to MAX_STRETCH_H tall */ square: boolean;
  /** px: cells are never taller than this (a card with a fixed height that cannot hold the grid) */ maxH?: number;
};
export type Fit = {
  cellW: number;
  cellH: number;
  gap: number;
  width: number;
  height: number;
  overflow: boolean;
};

export const MIN_CELL = 4;
const MAX_SQUARE = 26;
const MIN_STRETCH_H = 11;
const MAX_STRETCH_H = 30;
const MIN_GAP = 1;
const MAX_CELL = 120;

/** Cell sizes for a width: as wide as fits (squares up to MAX_SQUARE), the gap shrinks before the cells get smaller than MIN_CELL, and a fixed `cellSize` may overflow (the card scrolls). */
export function fitGrid(i: FitInput): Fit {
  const cols = Math.max(1, i.cols);
  const rows = Math.max(1, i.rows);
  let gap = Math.max(0, i.gap);
  let cellW: number;
  let cellH: number;
  if (i.cellSize > 0) {
    cellW = cellH = Math.min(MAX_CELL, i.cellSize);
  } else {
    const room = i.avail - i.labelW;
    cellW = (room - (cols - 1) * gap) / cols;
    if (cellW < MIN_CELL && cols > 1) {
      gap = Math.max(MIN_GAP, Math.min(gap, (room - cols * MIN_CELL) / (cols - 1)));
      cellW = (room - (cols - 1) * gap) / cols;
    }
    cellW = Math.max(2, Math.min(MAX_CELL, cellW));
    if (i.square) cellW = Math.min(cellW, MAX_SQUARE);
    cellH = i.square ? cellW : Math.min(MAX_STRETCH_H, Math.max(MIN_STRETCH_H, cellW));
    if (i.maxH !== undefined && i.maxH >= 2) {
      cellH = Math.min(cellH, i.maxH);
      if (i.square) cellW = Math.min(cellW, i.maxH);
    }
  }
  const width = i.labelW + cols * cellW + (cols - 1) * gap;
  const height = rows * cellH + (rows - 1) * gap;
  return { cellW, cellH, gap, width, height, overflow: width > i.avail + 0.5 };
}

/** The labels that fit: left to right, a label is kept when it starts at least `minPx` after the last kept one (`pitch`: px per column; `charPx`: width of a character). */
export function thinLabels(labels: readonly Label[], pitch: number, charPx: number): Label[] {
  const out: Label[] = [];
  let lastEnd = -Infinity;
  for (const l of labels) {
    const x = l.index * pitch;
    if (x < lastEnd) continue;
    out.push(l);
    lastEnd = x + l.text.length * charPx + charPx;
  }
  return out;
}

/** The row labels that fit: a label is kept when it sits at least `lineH` px below the last kept one (`pitch`: px per row). */
export function thinRows(labels: readonly Label[], pitch: number, lineH: number): Label[] {
  const out: Label[] = [];
  let last = -Infinity;
  for (const l of labels) {
    const y = l.index * pitch;
    if (y - last < lineH) continue;
    out.push(l);
    last = y;
  }
  return out;
}
