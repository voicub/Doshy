// Names the Rack panel, the search and the palette call a rack and its equipment by. Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';

/** The catalog name of a kind, or the id when the kind is gone. */
export const kindLabel = (kind: string): string => CATALOG[kind]?.label ?? kind;

/** What the owner calls a rack or a piece of equipment: the label they typed, else the catalog name. */
export const gearName = (it: Pick<Item, 'kind' | 'gear'>): string =>
  it.gear?.label?.trim() || kindLabel(it.kind);

/** The rows a piece takes, as words: `U12`, `U12 to 14`, or `Vertical` for a 0U strip. */
export function uRange(u: number, n: number): string {
  if (n <= 0) return 'Vertical';
  return n === 1 ? `U${u}` : `U${u} to ${u + n - 1}`;
}

/** Name of each rack, with a number after the second and later racks of the same name (`Server cabinet 42U (2)`), so a list or a switcher can tell them apart. */
export function uniqueNames(
  racks: readonly Pick<Item, 'id' | 'kind' | 'gear'>[],
): Map<string, string> {
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const r of racks) {
    const name = gearName(r);
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    out.set(r.id, n > 1 ? `${name} (${n})` : name);
  }
  return out;
}
