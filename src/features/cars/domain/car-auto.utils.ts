import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { isCarKind } from './cars.utils';

/** A plan item as far as the automatic real models care. */
type PlacedItem = { id: string; kind: string };

/** A new car or two placed later counts for "fetch a real model when I place a car"; a plan arriving from storage, the server or an import adds many items at once. */
export const MAX_NEW_CARS = 2;

/** Ids of the cars standing in the plan. */
export const carIdsOf = (items: readonly PlacedItem[]): Set<string> =>
  new Set(items.filter((i) => isCarKind(i.kind)).map((i) => i.id));

/** Catalogue cars in `kinds` that have no real model yet (each kind once). */
const withoutModel = (kinds: Iterable<string>, have: Record<string, unknown>): string[] => [
  ...new Set([...kinds].filter((k) => isCarKind(k) && CATALOG[k]?.car && !have[k])),
];

/** Catalogue cars standing in the plan that have no real model yet (each kind once). */
export const carKindsToUpgrade = (
  items: readonly PlacedItem[],
  have: Record<string, unknown>,
): string[] =>
  withoutModel(
    items.map((i) => i.kind),
    have,
  );

/**
 * The car kinds that appeared since `before` and still need a real model, or none when nothing new came or too many came at once (a plan that
 * was loaded, not cars the owner placed).
 */
export function freshCarKinds(
  items: readonly PlacedItem[],
  before: ReadonlySet<string>,
  have: Record<string, unknown>,
): string[] {
  const fresh = items.filter((i) => isCarKind(i.kind) && !before.has(i.id));
  if (!fresh.length || fresh.length > MAX_NEW_CARS) return [];
  return withoutModel(
    fresh.map((i) => i.kind),
    have,
  );
}
