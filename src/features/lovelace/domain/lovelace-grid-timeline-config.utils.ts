import { isRecord } from '@/core/utils/guards.utils';
import {
  PERIOD_MS,
  TIMELINE_PERIODS,
  type TimelinePeriod,
} from '@/features/lovelace/domain/lovelace-grid-window.utils';
import { ENTITY_ID_RE } from '@/features/lovelace/domain/lovelace-schema.utils';

// What the timeline settings mean once the defaults are filled in: the lanes (an entity id or a row with a name, an icon and its own state colours), lane sizes and where the
// labels go. Pure.

export const LABEL_POSITIONS = ['auto', 'left', 'top'] as const;
export type LabelPosition = (typeof LABEL_POSITIONS)[number];

export type Lane = {
  entity: string;
  name?: string;
  icon?: string;
  stateColors?: Record<string, unknown>;
  stateLabels?: Record<string, string>;
};

/** The most lanes a card draws. */
export const MAX_LANES = 24;
/** A card narrower than this puts the lane labels above the lane (the `auto` position). */
export const LEFT_LABELS_FROM_PX = 520;

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v : undefined;

function labels(v: unknown): Record<string, string> | undefined {
  if (!isRecord(v)) return undefined;
  const entries = Object.entries(v).filter(
    (e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '',
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/** The lanes of `entities`: ids or `{ entity, name?, icon?, state_colors?, state_labels? }` rows. Anything that is not an entity id is skipped, repeats too. */
export function parseLanes(raw: unknown): Lane[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Lane[] = [];
  for (const row of raw as unknown[]) {
    const lane: Lane | null =
      typeof row === 'string'
        ? { entity: row }
        : isRecord(row) && typeof row.entity === 'string'
          ? {
              entity: row.entity,
              name: text(row.name),
              icon: text(row.icon),
              stateColors: isRecord(row.state_colors) ? row.state_colors : undefined,
              stateLabels: labels(row.state_labels),
            }
          : null;
    if (!lane || !ENTITY_ID_RE.test(lane.entity) || seen.has(lane.entity)) continue;
    seen.add(lane.entity);
    out.push(lane);
    if (out.length >= MAX_LANES) break;
  }
  return out;
}

export type TimelineConfig = {
  period?: string;
  zoom?: boolean;
  lane_height?: number;
  lane_gap?: number;
  lane_radius?: number;
  rounded_segments?: boolean;
  label_position?: string;
  label_width?: number;
  merge_below?: number;
  show_state?: boolean;
  show_legend?: boolean;
  state_colors?: Record<string, unknown>;
  state_labels?: Record<string, unknown>;
};

export type TimelineSettings = {
  period: TimelinePeriod;
  periodMs: number;
  zoom: boolean;
  laneH: number;
  gap: number;
  radius: number;
  rounded: boolean;
  labelPosition: LabelPosition;
  labelW: number;
  /** ms */ mergeBelow: number;
  showState: boolean;
  showLegend: boolean;
};

const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

export function timelineSettings(c: TimelineConfig): TimelineSettings {
  const period = (TIMELINE_PERIODS as readonly string[]).includes(String(c.period))
    ? (c.period as TimelinePeriod)
    : 'day';
  const laneH = num(c.lane_height, 28, 10, 96);
  return {
    period,
    periodMs: PERIOD_MS[period],
    zoom: c.zoom !== false,
    laneH,
    gap: num(c.lane_gap, 8, 0, 40),
    radius: num(c.lane_radius, 8, 0, laneH / 2),
    rounded: c.rounded_segments !== false,
    labelPosition: (LABEL_POSITIONS as readonly string[]).includes(String(c.label_position))
      ? (c.label_position as LabelPosition)
      : 'auto',
    labelW: num(c.label_width, 120, 40, 320),
    mergeBelow: num(c.merge_below, 0, 0, 86_400) * 1000,
    showState: c.show_state === true,
    showLegend: c.show_legend !== false,
  };
}

/** Labels beside the lane (`left`) or above it (`top`); `auto` decides by the card width. */
export const labelsOnTop = (pos: LabelPosition, widthPx: number): boolean =>
  pos === 'auto' ? widthPx < LEFT_LABELS_FROM_PX : pos === 'top';
