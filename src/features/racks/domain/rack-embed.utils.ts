// Which rack an embedded page (`?embed=1&view=rack:<name>`, docs/lovelace-card.md) shows. Pure.
import type { Plan } from '@/features/plans/domain/plan.model';
import { uniqueNames } from './rack-names.utils';
import { racksOf } from './rack-ops.utils';

const norm = (text: string): string => text.trim().toLowerCase();

/**
 * The id of the rack called `name` (the name the Rack panel shows, not case-sensitive; the second rack of a name is `Name (2)`), else the first rack of the plan (an empty or unknown name),
 * or null when the plan has no rack.
 */
export function rackIdByName(plan: Plan, name: string): string | null {
  const racks = racksOf(plan);
  const names = uniqueNames(racks);
  const want = norm(name);
  const hit = want ? racks.find((r) => norm(names.get(r.id) ?? '') === want) : undefined;
  return (hit ?? racks[0])?.id ?? null;
}
