import type { Pt } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { polar } from '@/features/lovelace/domain/lovelace-shape-pie.utils';
import {
  axisAngle,
  axisScales,
  labelSpot,
  MAX_AXES,
  MIN_AXES,
  polygonPath,
  radarPoints,
  ringLevels,
  ringPath,
  type AxisScale,
} from '@/features/lovelace/domain/lovelace-shape-radar.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

// From axis rows and series settings to a drawable radar: the value of every series on every axis, the scale of every axis, and every path. Pure.

export type RadarSeriesConfig = {
  name?: string;
  color?: string;
  /** `state` (default): the axis row's own value. `target`: its target. `attribute`: an attribute of its entity. `values`: the numbers given here, one per axis. */ source?:
    'state' | 'target' | 'attribute' | 'values';
  attribute?: string;
  /** `values`: numbers, or text like `80, 60, 70` */ values?: string | number[];
  /** one entity per axis (in axis order), read as numbers */ entities?: string[];
  fill?: boolean;
  fill_opacity?: number;
  dash?: string;
  width?: number;
};

export type RadarSeries = {
  key: string;
  name: string;
  config: RadarSeriesConfig;
  values: (number | null)[];
};

/** Numbers from a list or from `80, 60; 70`; anything that is not a number reads as missing. */
export function parseValues(raw: string | readonly number[] | undefined): (number | null)[] {
  if (Array.isArray(raw))
    return raw.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
  if (typeof raw !== 'string') return [];
  return raw
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((t) => {
      const n = Number(t.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    });
}

const defaultName = (c: RadarSeriesConfig, i: number): string =>
  c.name ??
  (c.source === 'target'
    ? 'Target'
    : c.source === 'values'
      ? `Series ${i + 1}`
      : c.source === 'attribute'
        ? (c.attribute ?? 'Previous')
        : i === 0
          ? 'Now'
          : `Series ${i + 1}`);

/**
 * The series of a radar: the configured ones (at most 4), or, with none, "Now" from the axes' values plus a "Target" series when any axis has a target.
 */
export function resolveSeries(
  axes: readonly ShapeRow[],
  configured: readonly RadarSeriesConfig[] | undefined,
  states: HassStates,
): RadarSeries[] {
  const list: RadarSeriesConfig[] = configured?.length
    ? configured.slice(0, 4)
    : [
        { source: 'state' },
        ...(axes.some((a) => a.target !== undefined) ? [{ source: 'target' as const }] : []),
      ];
  return list.map((config, i) => {
    const vals = parseValues(config.values);
    const values = axes.map((a, ai): number | null => {
      if (config.entities?.length)
        return numberOf(states[config.entities[ai] ?? ''], config.attribute);
      if (config.source === 'target') return a.target ?? null;
      if (config.source === 'attribute')
        return numberOf(a.entity ? states[a.entity] : undefined, config.attribute);
      if (config.source === 'values') return vals[ai] ?? null;
      return a.value;
    });
    return { key: `s${i}`, name: defaultName(config, i), config, values };
  });
}

export type RadarOptions = {
  min?: number;
  max?: number;
  perAxis: boolean;
  /** degrees clockwise from the top */ start: number;
  shape: 'polygon' | 'circle';
  rings: number;
  smooth: boolean;
  cx: number;
  cy: number;
  radius: number;
  labelGap: number;
  hidden: ReadonlySet<string>;
};

export type RadarAxis = {
  key: string;
  name: string;
  entity?: string;
  scale: AxisScale;
  angle: number;
  end: Pt;
  label: { x: number; y: number; anchor: 'start' | 'end' | 'middle' };
  unit: string;
};
export type RadarDrawn = RadarSeries & { points: Pt[]; d: string };
export type RadarScene = {
  axes: RadarAxis[];
  series: RadarDrawn[];
  rings: { level: number; d: string; value: number }[];
};

/** Does the axis count make a radar? Fewer than 3 axes has no shape; more than 12 is cut to 12. */
export const axisCountOk = (n: number): boolean => n >= MIN_AXES;
export const capAxes = <T>(rows: readonly T[]): T[] => rows.slice(0, MAX_AXES);

export function buildRadar(
  axes: readonly ShapeRow[],
  series: readonly RadarSeries[],
  o: RadarOptions,
): RadarScene {
  const n = axes.length;
  const start = (o.start * Math.PI) / 180;
  const scales = axisScales(
    axes,
    series.filter((s) => !o.hidden.has(s.key)).map((s) => s.values),
    { min: o.min, max: o.max, perAxis: o.perAxis },
  );
  const outAxes = axes.map((a, i): RadarAxis => ({
    key: a.key,
    name: a.name,
    entity: a.entity,
    scale: scales[i],
    angle: axisAngle(i, n, start),
    end: polar(o.cx, o.cy, o.radius, axisAngle(i, n, start)),
    label: labelSpot(i, n, o.cx, o.cy, o.radius, o.labelGap, start),
    unit: a.unit,
  }));
  const drawn = series
    .filter((s) => !o.hidden.has(s.key))
    .map((s): RadarDrawn => {
      const points = radarPoints(s.values, scales, o.cx, o.cy, o.radius, start);
      return { ...s, points, d: polygonPath(points, o.smooth) };
    });
  const top = scales.every((s) => s.max === scales[0].max) ? scales[0] : undefined;
  const rings = ringLevels(o.rings).map((level) => ({
    level,
    d: ringPath(level, n, o.cx, o.cy, o.radius, o.shape, start),
    value: top ? top.min + (top.max - top.min) * level : Number.NaN,
  }));
  return { axes: outAxes, series: drawn, rings };
}
