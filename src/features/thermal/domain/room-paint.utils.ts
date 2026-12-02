// From one value per room to the coloured rooms of one level: the colour of each value on the chosen palette, grey for a room with no data, and (for a temperature
// volume) the colours at the floor and the ceiling after the vertical stratification. Pure: no React, no three.js.
import { toScale, heatGroups, type HeatMetric } from '@/features/live/domain/heatmap.utils';
import {
  paletteColor,
  type PaletteName,
  type Rgb,
} from '@/features/live/domain/heatmap-palette.utils';
import { levelIdOf, onLevel, sortedLevels } from '@/features/plans/domain/levels.utils';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { stratify, type Strat, type StratRoom, type WashRoom } from './wash-geometry.utils';
import type { ThermalMetric } from './thermal.model';

/** A room with no data: a neutral grey, so "no sensor" is never mistaken for a value. */
export const NO_DATA: Rgb = [110, 114, 122];

export type PaintArgs = {
  plan: Plan;
  levelId: string;
  /** One value per room id (null or absent: no data). */
  values: Record<string, number | null | undefined>;
  metric: ThermalMetric;
  range: readonly [number, number];
  palette: PaletteName;
  /** Boxes with a floor-to-ceiling gradient instead of flat quads. */
  volume: boolean;
};

/** Position of `v` in [lo, hi], 0..1; light is placed on a log scale because it spans decades. */
export function positionOf(
  metric: ThermalMetric,
  v: number,
  range: readonly [number, number],
): number {
  const m = metric === 'light' ? ('light' as HeatMetric) : undefined;
  const f = (x: number) => (m ? toScale(m, x) : x);
  const lo = f(range[0]);
  const hi = f(range[1]);
  return hi > lo ? (f(v) - lo) / (hi - lo) : 0.5;
}

export function colorOf(
  metric: ThermalMetric,
  v: number | null | undefined,
  range: readonly [number, number],
  palette: PaletteName,
): Rgb {
  return v === null || v === undefined || !Number.isFinite(v)
    ? NO_DATA
    : paletteColor(palette, positionOf(metric, v, range));
}

export function paintLevel(a: PaintArgs): WashRoom[] {
  const { plan, levelId, values, metric, range, palette, volume } = a;
  const groups = heatGroups(onLevel(plan, levelId).rooms);
  const height = WALL_H;
  let strat: Record<string, Strat> = {};
  if (volume && metric === 'temperature') {
    const order = sortedLevels(plan).map((l) => l.id);
    const rooms: StratRoom[] = [];
    for (const lv of order)
      for (const g of heatGroups(onLevel(plan, lv).rooms)) {
        const v = values[g.room.id];
        if (typeof v === 'number' && Number.isFinite(v))
          rooms.push({
            id: g.room.id,
            level: order.indexOf(levelIdOf(plan, g.room)),
            rects: g.rects,
            value: v,
            height,
          });
      }
    strat = stratify(rooms);
  }
  return groups.map(({ room, rects }) => {
    const v = values[room.id];
    const s = strat[room.id];
    const bottom = colorOf(metric, s ? s.bottom : v, range, palette);
    const top = colorOf(metric, s ? s.top : v, range, palette);
    return { rects, bottom, top, height };
  });
}
