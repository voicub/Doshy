import { transformNumber } from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// What the stat, sparkline and histogram cards do to every reading of the history: the same conversion, multiplier and offset the live value gets. Pure.

export type TransformConfig = { convert?: string; scale?: number; offset?: number };

export const transformSeries = (pts: readonly SeriesPoint[], c: TransformConfig): SeriesPoint[] =>
  !c.convert && !c.scale && !c.offset
    ? pts.slice()
    : pts.map((p) => ({ t: p.t, v: transformNumber(p.v, c, '').v }));
