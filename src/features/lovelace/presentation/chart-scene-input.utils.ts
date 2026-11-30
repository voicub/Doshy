import { assignAxes } from '@/features/lovelace/domain/lovelace-chart-units.utils';
import {
  DOWNSAMPLES,
  MARKER_MODES,
  VALUE_LABELS,
  chartLook,
  planAnnotations,
  planThresholds,
  type SeriesPlan,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type {
  SceneInput,
  SceneSeries,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import type { Range } from '@/features/lovelace/domain/lovelace-chart-zoom.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { nameOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { ChartData } from '@/features/lovelace/presentation/chart-data.runtime';
import { seriesColor } from '@/features/lovelace/presentation/chart-style.utils';

// Turning the card's config, the fetched data and the element styles into the input of the scene (the pure geometry).

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : d;

export const DEFAULT_FONT = 11;

/** The series as the scene wants them: label, colour, data (an empty series when the fetch has nothing for it). */
export function sceneSeries(
  ctx: CardContext,
  plans: readonly SeriesPlan[],
  data: ChartData,
): SceneSeries[] {
  return plans.map((p) => {
    const d = data.series[p.key] ?? { points: [], unit: p.unit ?? '' };
    return {
      ...p,
      label: p.name ?? nameOf(ctx.st(p.entity), p.entity),
      color: seriesColor(ctx, p),
      data: d,
      prev: data.prev[p.key],
    };
  });
}

export function sceneInput(
  ctx: CardContext,
  cfg: Record<string, unknown>,
  series: readonly SceneSeries[],
  data: ChartData,
  size: { w: number; h: number },
  window: Range,
  hidden: ReadonlySet<string>,
  locale?: string,
): SceneInput {
  const look = chartLook(cfg.chart_type, cfg.stacked, cfg.smooth);
  return {
    size,
    series,
    hidden,
    axes: assignAxes(series.map((s) => ({ key: s.key, axis: s.axis, unit: s.data.unit }))),
    window,
    bucketMs: data.bucketMs,
    stacked: look.stacked,
    thresholds: planThresholds(cfg.thresholds),
    annotations: planAnnotations(cfg.annotations, data.to),
    opts: {
      yMin: num(cfg.y_min),
      yMax: num(cfg.y_max),
      y2Min: num(cfg.y2_min),
      y2Max: num(cfg.y2_max),
      yZero: typeof cfg.y_zero === 'boolean' ? cfg.y_zero : undefined,
      decimals: num(cfg.decimals),
      downsample: oneOf(DOWNSAMPLES, cfg.downsample, 'lttb'),
      splitGaps: cfg.split_gaps !== false,
      markers: oneOf(MARKER_MODES, cfg.markers, 'last'),
      valueLabels: oneOf(VALUE_LABELS, cfg.value_labels, 'none'),
      showAxes: cfg.show_axes !== false,
      font: ctx.style('labels').font_size ?? DEFAULT_FONT,
      barMax: ctx.style('bar').width,
      locale,
    },
  };
}
