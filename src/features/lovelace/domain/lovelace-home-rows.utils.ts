import type { ActionConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { isRecord } from '@/core/utils/guards.utils';
import { ENTITY_ID_RE } from '@/features/lovelace/domain/lovelace-schema.utils';

// The per row options of the Lights and Scenes cards: a row is an entity id, or an object with the entity and what is special about it. Pure.

export type RowConfig = {
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  picture?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
};

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const action = (v: unknown): ActionConfig | undefined =>
  isRecord(v) && typeof v.action === 'string' ? (v as unknown as ActionConfig) : undefined;

/** One row from a config value: an entity id string or an object with `entity`. Anything else (or a bad id) is null. */
export function parseRow(raw: unknown): RowConfig | null {
  const entity =
    typeof raw === 'string'
      ? raw.trim()
      : isRecord(raw) && typeof raw.entity === 'string'
        ? raw.entity.trim()
        : '';
  if (!ENTITY_ID_RE.test(entity)) return null;
  if (!isRecord(raw)) return { entity };
  const row: RowConfig = { entity };
  const name = text(raw.name);
  const icon = text(raw.icon);
  const color = text(raw.color);
  const picture = text(raw.picture);
  if (name) row.name = name;
  if (icon) row.icon = icon;
  if (color) row.color = color;
  if (picture) row.picture = picture;
  const tap = action(raw.tap_action);
  const hold = action(raw.hold_action);
  if (tap) row.tap_action = tap;
  if (hold) row.hold_action = hold;
  return row;
}

/** The rows of several config lists (and plain entity ids, such as the ones an area gave) in order, each entity once: the first row for an entity wins. */
export function parseRows(...lists: readonly unknown[]): RowConfig[] {
  const seen = new Set<string>();
  const out: RowConfig[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const row = parseRow(raw);
      if (!row || seen.has(row.entity)) continue;
      seen.add(row.entity);
      out.push(row);
    }
  }
  return out;
}

/** A stable sort (equal items keep their order, whatever the engine). */
export function stableSort<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => compare(a.item, b.item) || a.index - b.index)
    .map((x) => x.item);
}

/** Case and accent insensitive text order, numbers inside names in their natural order ("Lamp 2" before "Lamp 10"). */
export const compareNames = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
