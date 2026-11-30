import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { gaugeTicks, fractionOf } from '@/features/lovelace/domain/lovelace-gauge-arc.utils';
import type { GaugeMark, GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import {
  COLOR_MODES,
  GAUGE_STYLES,
  type ColorMode,
  type GaugeStyle,
} from '@/features/lovelace/domain/lovelace-gauge-options.constants';
import {
  gaugeRange,
  parseStateMap,
  readValue,
  transformNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import {
  colorAtFraction,
  gradientStops,
  parseZones,
  presetZones,
  zoneAt,
  type Zone,
} from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';

// The gauge config, the entity state and the history of its extremes worked out into one GaugeModel. Pure apart from reading the CardContext.

const LINEAR_TICK_STYLES: readonly GaugeStyle[] = ['speedometer', 'linear', 'thermometer', 'tank'];
const ACCENT = 'var(--dc-accent)';

export type GaugeConfig = {
  style?: string;
  min?: number;
  max?: number;
  attribute?: string;
  value?: string;
  value_map?: unknown;
  convert?: string;
  scale?: number;
  offset?: number;
  unit?: string;
  decimals?: number;
  color_mode?: string;
  zones?: unknown;
  zone_preset?: string;
  target?: number;
  markers?: unknown;
  extremes?: string;
  orientation?: string;
  needle?: boolean;
  show_ticks?: boolean;
  show_tick_labels?: boolean;
  tick_count?: number;
  minor_ticks?: number;
  show_value?: boolean;
  show_label?: boolean;
  show_limits?: boolean;
  label?: string;
  secondary?: string;
  rounded?: boolean;
  thickness?: number;
  animate_value?: boolean;
};

export type ModelEnv = {
  animated: boolean;
  locale?: string;
  uid: string;
  history?: readonly SeriesPoint[];
  historyLabel?: string;
};

const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;

/** Zones with their colours made safe; ones whose colour is unusable are dropped. */
const cleanZoneColors = (zones: readonly Zone[]): Zone[] =>
  zones.flatMap((z) => {
    const color = colorValue(z.color);
    return color ? [{ ...z, color }] : [];
  });

function parseMarks(c: GaugeConfig): GaugeMark[] {
  const out: GaugeMark[] = [];
  if (typeof c.target === 'number' && Number.isFinite(c.target))
    out.push({ value: c.target, label: 'Target', kind: 'target' });
  if (Array.isArray(c.markers))
    for (const r of c.markers as unknown[]) {
      if (!r || typeof r !== 'object') continue;
      const o = r as Record<string, unknown>;
      const value = Number(o.value);
      if (!Number.isFinite(value)) continue;
      out.push({
        value,
        label: typeof o.label === 'string' ? o.label : undefined,
        color: typeof o.color === 'string' ? colorValue(o.color) || undefined : undefined,
        kind: 'marker',
      });
    }
  return out;
}

/** The value read for a gauge (entity state, attribute or template), before the range is applied. */
export function gaugeReading(ctx: CardContext, c: GaugeConfig, entityId?: string) {
  const valueText = c.value ? ctx.render(c.value, entityId) : undefined;
  return readValue(ctx.st(entityId), {
    attribute: c.attribute,
    valueText,
    map: parseStateMap(c.value_map),
    convert: c.convert,
    scale: c.scale,
    offset: c.offset,
    unit: c.unit,
  });
}

export function buildGaugeModel(ctx: CardContext, c: GaugeConfig, env: ModelEnv): GaugeModel {
  const style = oneOf(GAUGE_STYLES, c.style, 'radial');
  const reading = gaugeReading(ctx, c);
  const { min, max } = gaugeRange(c.min, c.max, ctx.st());
  const fraction = reading.value === null ? 0 : fractionOf(reading.value, min, max);
  const wanted: ColorMode = oneOf(COLOR_MODES, c.color_mode, 'solid');
  const configured = cleanZoneColors(parseZones(c.zones, min, max));
  const preset =
    c.zone_preset && c.zone_preset !== 'none'
      ? c.zone_preset
      : wanted === 'solid'
        ? undefined
        : 'green-red';
  const zones = configured.length ? configured : cleanZoneColors(presetZones(preset, min, max));
  const stops = gradientStops(zones, min, max);
  const mode: ColorMode = zones.length ? wanted : 'solid';
  const hit = reading.value === null ? undefined : zoneAt(zones, reading.value);
  const color =
    mode === 'zone'
      ? (hit?.color ?? zones[zones.length - 1]?.color ?? ACCENT)
      : mode === 'gradient'
        ? colorAtFraction(stops, fraction) || ACCENT
        : ACCENT;
  const marks = parseMarks(c);
  const period = c.extremes && c.extremes !== 'none' ? c.extremes : '';
  if (period && env.history?.length) {
    const vals = env.history.map((p) => transformNumber(p.v, c, '').v);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const where = env.historyLabel ?? period;
    marks.push(
      { value: lo, label: `Lowest, ${where}`, kind: 'extreme' },
      { value: hi, label: `Highest, ${where}`, kind: 'extreme' },
    );
  }
  const override = ctx.style('value').text;
  return {
    style,
    value: reading.value,
    unit: reading.unit,
    gone: reading.gone,
    text: reading.text,
    min,
    max,
    fraction,
    decimals: c.decimals,
    color,
    mode,
    zones,
    stops,
    ticks: gaugeTicks(min, max, c.tick_count ?? 5, c.minor_ticks ?? 4),
    showTicks: c.show_ticks ?? LINEAR_TICK_STYLES.includes(style),
    showTickLabels: c.show_tick_labels === true,
    needle: c.needle ?? style === 'speedometer',
    rounded: c.rounded !== false,
    thickness: typeof c.thickness === 'number' ? c.thickness : undefined,
    marks,
    showValue: c.show_value !== false,
    showLimits: c.show_limits === true,
    valueOverride: override !== undefined ? ctx.text('value', '') : undefined,
    secondary: c.secondary ? ctx.text('secondary', c.secondary) : '',
    countUp: c.animate_value !== false,
    animated: env.animated,
    uid: env.uid,
    vertical: c.orientation === 'vertical',
    locale: env.locale,
  };
}

export type RingRow = {
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  min?: number;
  max?: number;
  unit?: string;
  decimals?: number;
};
export const MAX_RINGS = 4;

/** The rows of `rings` (one to four): rows without an entity id are dropped, colours made safe. */
export function parseRings(raw: unknown): RingRow[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? v : undefined;
  return raw
    .flatMap((r: unknown) => {
      const o = typeof r === 'string' ? { entity: r } : (r as Record<string, unknown> | null);
      if (!o || typeof o !== 'object' || typeof o.entity !== 'string' || !o.entity) return [];
      return [
        {
          entity: o.entity,
          name: typeof o.name === 'string' && o.name ? o.name : undefined,
          icon: typeof o.icon === 'string' && o.icon ? o.icon : undefined,
          color: typeof o.color === 'string' ? colorValue(o.color) || undefined : undefined,
          min: num(o.min),
          max: num(o.max),
          unit: typeof o.unit === 'string' ? o.unit : undefined,
          decimals: num(o.decimals),
        },
      ];
    })
    .slice(0, MAX_RINGS);
}
