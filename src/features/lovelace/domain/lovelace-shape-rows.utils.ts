import { isRecord } from '@/core/utils/guards.utils';
import { isGone, nameOf, numberOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import {
  formatNumber,
  isEnergyUnit,
  isPowerUnit,
  toWattHours,
  toWatts,
  withUnit,
  celsiusOf,
  toUnitTemp,
} from '@/features/lovelace/domain/lovelace-format.utils';
import type { ActionConfig } from '@/features/lovelace/domain/lovelace-config.model';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// The data layer the shape cards (pie, bar, radar, treemap) share: rows from entities (state or attribute) or from one attribute holding a map or a list, unit conversion,
// and number text. A row is what one slice, bar, axis or cell shows. Pure.

/** One row as written in the card's `entities:` list (a bare entity id is the same as `{ entity: id }`). */
export type ShapeRowConfig = {
  entity?: string;
  name?: string;
  icon?: string;
  color?: string;
  group?: string;
  attribute?: string;
  /** a fixed number instead of an entity */ value?: number;
  target?: number;
  min?: number;
  max?: number;
  /** stacked bars: the entities that add up to the row */ stack?: (
    string | { entity: string; color?: string; name?: string }
  )[];
  tap_action?: ActionConfig;
};

export type ShapeRow = {
  key: string;
  entity?: string;
  name: string;
  icon?: string;
  color?: string;
  group?: string;
  /** null: the entity is unavailable or not a number */ value: number | null;
  unit: string;
  target?: number;
  min?: number;
  max?: number;
  parts?: { key: string; entity?: string; name: string; color?: string; value: number }[];
};

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : undefined;

/** The rows the card config names, as clean row configs (anything that is not an id or an object is skipped). */
export function rowConfigs(cfg: Record<string, unknown>): ShapeRowConfig[] {
  const list = Array.isArray(cfg.entities) ? cfg.entities : [];
  return list.flatMap((r: unknown) =>
    typeof r === 'string' ? [{ entity: r }] : isRecord(r) ? [r as ShapeRowConfig] : [],
  );
}

// ---- units -------------------------------------------------------------------------------------------------------------------------

/** `v` in unit `from` as unit `to`: power (W, kW, MW), energy (Wh, kWh, MWh) and temperature (C, F) convert; null when the two units are not the same kind. Equal units pass through. */
export function convertUnit(v: number, from: string, to: string): number | null {
  if (!to || from === to) return v;
  const w = toWatts(v, from);
  const wTo = toWatts(1, to);
  if (w !== null && wTo !== null) return w / wTo;
  const wh = toWattHours(v, from);
  const whTo = toWattHours(1, to);
  if (wh !== null && whTo !== null) return wh / whTo;
  if (/^°?[cf]$/i.test(from.trim()) && /^°?[cf]$/i.test(to.trim()))
    return toUnitTemp(celsiusOf(v, from), to);
  return null;
}

/**
 * Rows in one unit so they can be added up and compared. `unit` set: convert every row to it (rows that cannot convert keep their number). Empty (auto): power rows go to W and
 * energy rows to Wh, anything else is left, so a mix of kW and W sums right and `withUnit` scales the total to something readable.
 */
export function unifyUnits(rows: readonly ShapeRow[], unit = ''): ShapeRow[] {
  return rows.map((r) => {
    if (r.value === null) return r;
    const to = unit || (isPowerUnit(r.unit) ? 'W' : isEnergyUnit(r.unit) ? 'Wh' : r.unit);
    const v = convertUnit(r.value, r.unit, to);
    if (v === null) return unit ? { ...r, unit } : r;
    const conv = (x: number | undefined) =>
      x === undefined ? x : (convertUnit(x, r.unit, to) ?? x);
    return {
      ...r,
      value: v,
      unit: to,
      target: conv(r.target),
      min: conv(r.min),
      max: conv(r.max),
      parts: r.parts?.map((p) => ({ ...p, value: convertUnit(p.value, r.unit, to) ?? p.value })),
    };
  });
}

/** A number as text: in `W`/`Wh` scaled (`1.4 kW`), otherwise with its unit; `decimals` fixes the decimals. */
export function valueText(
  v: number | null,
  unit: string,
  decimals?: number,
  locale?: string,
): string {
  if (v === null || !Number.isFinite(v)) return '-';
  if (decimals === undefined) return withUnit(v, unit, undefined, locale);
  return unit
    ? `${formatNumber(v, decimals, locale)}${unit === '%' || unit.startsWith('°') ? '' : ' '}${unit}`
    : formatNumber(v, decimals, locale);
}

export const percentText = (frac: number, locale?: string): string =>
  `${formatNumber(frac * 100, frac > 0 && frac < 0.1 ? 1 : 0, locale)}%`;

// ---- reading -----------------------------------------------------------------------------------------------------------------------

function stackParts(
  cfg: ShapeRowConfig,
  states: HassStates,
  attribute?: string,
): NonNullable<ShapeRow['parts']> {
  return (cfg.stack ?? []).flatMap((p, i) => {
    const e = typeof p === 'string' ? { entity: p } : p;
    if (!isRecord(e) || typeof e.entity !== 'string') return [];
    const st = states[e.entity];
    const v = numberOf(st, attribute);
    return v === null
      ? []
      : [
          {
            key: `${e.entity}#${i}`,
            entity: e.entity,
            name: e.name ?? nameOf(st, e.entity),
            color: e.color,
            value: v,
          },
        ];
  });
}

/** One row from its config: the value is the state (or `attribute`, the row's own first), a fixed `value`, or the sum of a `stack`. */
export function readRow(
  cfg: ShapeRowConfig,
  index: number,
  states: HassStates,
  attribute?: string,
): ShapeRow {
  const st: HassEntity | undefined = cfg.entity ? states[cfg.entity] : undefined;
  const attr = text(cfg.attribute) ?? attribute;
  const parts = cfg.stack?.length ? stackParts(cfg, states, attr) : undefined;
  const first = parts?.[0]?.entity ? states[parts[0].entity as string] : undefined;
  const fixed = num(cfg.value);
  const value =
    fixed ??
    (parts
      ? parts.length
        ? parts.reduce((s, p) => s + p.value, 0)
        : null
      : isGone(st)
        ? null
        : numberOf(st, attr));
  const unitSrc = st ?? first;
  return {
    key: `${cfg.entity ?? cfg.name ?? 'row'}#${index}`,
    entity: cfg.entity ?? parts?.[0]?.entity,
    name: cfg.name ?? (cfg.entity ? nameOf(st, cfg.entity) : `Row ${index + 1}`),
    icon: cfg.icon,
    color: cfg.color,
    group: cfg.group,
    value,
    unit:
      attr && attr !== 'state'
        ? (text(unitSrc?.attributes[`${attr}_unit`]) ?? unitOf(unitSrc))
        : unitOf(unitSrc),
    target: num(cfg.target),
    min: num(cfg.min),
    max: num(cfg.max),
    parts,
  };
}

/** Rows from one attribute: a map `{ kitchen: 120, hall: 80 }`, a list of numbers, or a list of `{ name, value, color?, group? }`. */
export function rowsFromAttribute(
  st: HassEntity | undefined,
  attribute: string | undefined,
): ShapeRow[] {
  const raw = attribute ? st?.attributes[attribute] : undefined;
  const unit = unitOf(st);
  const mk = (
    i: number,
    name: string,
    value: unknown,
    extra: Partial<ShapeRow> = {},
  ): ShapeRow => ({
    key: `${attribute}#${i}`,
    name,
    value: num(typeof value === 'string' ? Number(value) : value) ?? null,
    unit,
    ...extra,
  });
  if (Array.isArray(raw))
    return raw.map((r: unknown, i: number) =>
      isRecord(r)
        ? mk(i, text(r.name) ?? text(r.label) ?? `Row ${i + 1}`, r.value, {
            color: text(r.color),
            group: text(r.group),
            icon: text(r.icon),
            target: num(r.target),
            min: num(r.min),
            max: num(r.max),
          })
        : mk(i, `Row ${i + 1}`, r),
    );
  if (isRecord(raw))
    return Object.entries(raw).map(([k, v], i) => mk(i, k.replaceAll('_', ' '), v));
  return [];
}

export type ShapeSource = Record<string, unknown>;

/** Every row of a card: its `entities`, or, with none, the attribute rows of `entity`. Units unified. */
export function readRows(cfg: ShapeSource, states: HassStates): ShapeRow[] {
  const configs = rowConfigs(cfg);
  const attribute = text(cfg.attribute);
  const entity = text(cfg.entity);
  const rows = configs.length
    ? configs.map((c, i) => readRow(c, i, states, attribute))
    : rowsFromAttribute(entity ? states[entity] : undefined, attribute);
  return unifyUnits(rows, text(cfg.unit) ?? '');
}

/** The tap action written on a row (`entities: - entity: x, tap_action: ...`), for the entity a tap landed on. */
export const rowTapAction = (
  cfg: Record<string, unknown>,
  entity: string | undefined,
): ActionConfig | undefined =>
  entity ? rowConfigs(cfg).find((r) => r.entity === entity && r.tap_action)?.tap_action : undefined;

/** Why a card has nothing to draw, as one sentence, or null when it has rows with numbers. `configured`: the card names entities or an attribute at all. */
export function emptyMessage(
  rows: readonly ShapeRow[],
  states: HassStates,
  configured: boolean,
): string | null {
  if (!configured || !rows.length)
    return 'Choose entities for this card, or one entity with an attribute that holds values.';
  if (rows.some((r) => r.value !== null)) return null;
  const missing = rows.filter((r) => r.entity && !states[r.entity]);
  if (missing.length === rows.length)
    return `Waiting for ${missing[0].entity}${missing.length > 1 ? ` and ${missing.length - 1} more` : ''}.`;
  return 'These entities have no number right now (unavailable or not numeric).';
}

/** A number and its unit scaled to read well (`1480 W` -> `1.48 kW`, `2300 Wh` -> `2.3 kWh`), for big centre numbers that count up as a bare number. */
export function splitUnit(v: number, unit: string): { value: number; unit: string } {
  const a = Math.abs(v);
  if (unit === 'W') return a >= 1000 ? { value: v / 1000, unit: 'kW' } : { value: v, unit };
  if (unit === 'Wh')
    return a >= 1e6
      ? { value: v / 1e6, unit: 'MWh' }
      : a >= 1000
        ? { value: v / 1000, unit: 'kWh' }
        : { value: v, unit };
  return { value: v, unit };
}

/** Decimals for a count-up number: the config's, else 0 from 100 up, 1 from 10 up, else 2 (whole numbers stay whole). */
export const countDecimals = (v: number, configured?: number): number =>
  configured ?? (Number.isInteger(v) ? 0 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
