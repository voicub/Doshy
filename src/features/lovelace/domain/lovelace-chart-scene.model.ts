import type { Pt, Scale } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { SeriesData } from '@/features/lovelace/domain/lovelace-chart-data.utils';
import type { HitSeries } from '@/features/lovelace/domain/lovelace-chart-hit.utils';
import type {
  AnnotationPlan,
  AxisId,
  DownsampleMode,
  MarkerMode,
  SeriesPlan,
  ThresholdPlan,
  ValueLabelMode,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type { AxisAssignment } from '@/features/lovelace/domain/lovelace-chart-units.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import type { Range } from '@/features/lovelace/domain/lovelace-chart-zoom.utils';

// The shapes the chart scene is built from and into: plans and data in, pixel geometry out. Types only.

export type Box = { x: number; y: number; w: number; h: number };

/** One series as the scene gets it: its plan, the text and colour it shows in, its data and (for compare) the previous period moved onto this one. */
export type SceneSeries = SeriesPlan & {
  label: string;
  color: string;
  data: SeriesData;
  prev?: SeriesPoint[];
};

export type SceneOptions = {
  yMin?: number;
  /** px, widest a bar gets */ barMax?: number;
  yMax?: number;
  y2Min?: number;
  y2Max?: number;
  /** keep 0 in the range; unset: yes for bars and stacks */ yZero?: boolean;
  decimals?: number;
  downsample: DownsampleMode;
  splitGaps: boolean;
  markers: MarkerMode;
  valueLabels: ValueLabelMode;
  showAxes: boolean;
  /** px, the tick label font */ font: number;
  locale?: string;
};

export type SceneInput = {
  size: { w: number; h: number };
  series: readonly SceneSeries[];
  hidden: ReadonlySet<string>;
  axes: AxisAssignment;
  /** the time window shown (the whole period, or the zoom) */ window: Range;
  bucketMs: number;
  stacked: boolean;
  thresholds: readonly ThresholdPlan[];
  annotations: readonly AnnotationPlan[];
  opts: SceneOptions;
};

export type Tick = { v: number; pos: number; label: string };
export type AxisGeom = {
  id: AxisId;
  domain: [number, number];
  scale: Scale;
  ticks: Tick[];
  unit: string;
  mixed: boolean;
};
export type XTick = { t: number; x: number; label: string; anchor: 'start' | 'middle' | 'end' };

/** A bar as pixels: `h` is how far it rises above the baseline `base` (negative: hangs below). */
export type Bar = { x: number; w: number; base: number; h: number; t: number };
export type ValueLabel = { x: number; y: number; v: number; kind: 'last' | 'min' | 'max' };

export type SeriesGeom = {
  plan: SeriesPlan;
  label: string;
  color: string;
  unit: string;
  axis: AxisId;
  pieces: Pt[][];
  /** stacked areas: the lower edge of each piece */ lower: Pt[][];
  bars: Bar[];
  band: { upper: Pt[]; lower: Pt[] } | null;
  prevPieces: Pt[][];
  prevBars: Bar[];
  markers: Pt[];
  last: Pt | null;
  labels: ValueLabel[];
  /** y in px of the area and bar baseline */ base: number;
  /** the latest value (for the legend) */ latest: number | null;
  hit: HitSeries;
};

export type ThresholdGeom = { plan: ThresholdPlan; y: number };
export type AnnotationGeom = { plan: AnnotationPlan; x: number | null; y: number | null };

export type ChartScene = {
  size: { w: number; h: number };
  plot: Box;
  /** the x domain: the window, widened by half a bar at each end when bars are drawn */ domain: [
    number,
    number,
  ];
  window: Range;
  x: Scale;
  left: AxisGeom | null;
  right: AxisGeom | null;
  xTicks: XTick[];
  series: SeriesGeom[];
  thresholds: ThresholdGeom[];
  annotations: AnnotationGeom[];
  /** bars: the slot between neighbouring bars */ slot: { ms: number; px: number } | null;
  notes: string[];
  /** no series has a point in the window */ empty: boolean;
};
