import type { ModelPart, SplitMode } from './model-parts.model';

/** Pure helpers for the Split parts dialog: they never change their input and return new sets and lists. */

export type PartGroup = { group: string; parts: ModelPart[]; count: number };

/** Only this part (nothing when the id is unknown). */
export const selectOnly = (parts: readonly ModelPart[], id: string): Set<string> =>
  new Set(parts.filter((p) => p.id === id).map((p) => p.id));

/** Every part that is not selected. */
export const invert = (parts: readonly ModelPart[], selected: Iterable<string>): Set<string> => {
  const chosen = new Set(selected);
  return new Set(parts.filter((p) => !chosen.has(p.id)).map((p) => p.id));
};

/** The part and every part of its group (the same shape). */
export function selectSimilar(parts: readonly ModelPart[], id: string): Set<string> {
  const group = parts.find((p) => p.id === id)?.group;
  return new Set(parts.filter((p) => group !== undefined && p.group === group).map((p) => p.id));
}

/** "Group by identical parts": one entry per group, in the order of the first part of each. */
export function groupParts(parts: readonly ModelPart[]): PartGroup[] {
  const groups = new Map<string, ModelPart[]>();
  for (const p of parts) groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
  return [...groups].map(([group, list]) => ({ group, parts: list, count: list.length }));
}

/**
 * The id lists that each become one new piece, ids in the order of `parts`: `together` one list with every selected part, `each` one
 * list per selected part, `groups` one list per group of identical selected parts holding ONE of them (6 identical cubes: one piece).
 */
export function piecesFor(
  parts: readonly ModelPart[],
  selected: Iterable<string>,
  mode: SplitMode,
): string[][] {
  const chosen = new Set(selected);
  const picked = parts.filter((p) => chosen.has(p.id));
  if (!picked.length) return [];
  if (mode === 'together') return [picked.map((p) => p.id)];
  if (mode === 'each') return picked.map((p) => [p.id]);
  return groupParts(picked).map((g) => [g.parts[0].id]);
}
