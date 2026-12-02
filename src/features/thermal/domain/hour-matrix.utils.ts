// The hour-by-day strip of a room: one cell per local clock hour for each of the last days (rows are days, oldest first), each the time-weighted mean of the room's value
// in that hour (for occupancy: the percent of the hour it was occupied). Hours are the clock's own, so a daylight saving day has a 23 or 25 hour row. Pure.
import type { Seg } from './series-math.utils';

export type HourMatrix = {
  /** Local midnight of each row, oldest first. */
  days: number[];
  /** cells[day][hour]: null where the hour is in the future, has no data, or less than a quarter of it has. */
  cells: (number | null)[][];
  min: number | null;
  max: number | null;
};

/** A quarter of an hour of data is the least a cell needs. */
const MIN_COVER = 0.25;

/** The matrix of the `days` calendar days ending with the day that contains `end`. `segs` must be sorted and not overlap. */
export function hourMatrix(segs: readonly Seg[], end: number, days: number): HourMatrix {
  const last = new Date(end);
  const rows: number[] = [];
  const cells: (number | null)[][] = [];
  let min: number | null = null;
  let max: number | null = null;
  let k = 0; // first segment that may still matter (cells go forward in time)
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(last.getFullYear(), last.getMonth(), last.getDate() - d).getTime();
    rows.push(day);
    const row: (number | null)[] = [];
    for (let h = 0; h < 24; h++) {
      const t0 = new Date(last.getFullYear(), last.getMonth(), last.getDate() - d, h).getTime();
      const t1 = Math.min(
        end,
        new Date(last.getFullYear(), last.getMonth(), last.getDate() - d, h + 1).getTime(),
      );
      if (t1 <= t0) {
        row.push(null);
        continue;
      }
      while (k < segs.length && segs[k].t1 <= t0) k++;
      let ms = 0;
      let sum = 0;
      for (let i = k; i < segs.length && segs[i].t0 < t1; i++) {
        const a = Math.max(segs[i].t0, t0);
        const b = Math.min(segs[i].t1, t1);
        if (b > a) {
          ms += b - a;
          sum += segs[i].v * (b - a);
        }
      }
      const v = ms >= MIN_COVER * (t1 - t0) ? sum / ms : null;
      row.push(v);
      if (v !== null) {
        min = min === null ? v : Math.min(min, v);
        max = max === null ? v : Math.max(max, v);
      }
    }
    cells.push(row);
  }
  return { days: rows, cells, min, max };
}

/** "Mon 24" style label of a row. */
export const dayLabelOf = (t: number): string =>
  new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
