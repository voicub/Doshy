// When the ticked devices do not all fit: one plain sentence that says how many U they need, how many the rack has free, and which cabinet of the catalog would hold them. Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { ImportCandidate } from './rack-import.utils';
import { sizeOf, type WizardPicks } from './rack-import-view.utils';

/** Cabinets by capacity, smallest first (the ones people put homelabs in: `rk_cab_*`). */
const CABINETS: { id: string; label: string; u: number }[] = Object.entries(CATALOG)
  .filter(([id, def]) => id.startsWith('rk_cab_') && def.rack)
  .map(([id, def]) => ({ id, label: def.label, u: def.rack?.u ?? 0 }))
  .sort((a, b) => a.u - b.u || a.id.localeCompare(b.id));

/** The U the ticked devices take together (a vertical strip is 0U). */
export const neededU = (
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
  keys: readonly string[],
): number =>
  keys.reduce((sum, key) => {
    const c = candidates.find((x) => x.key === key);
    return c && picks[key]?.on ? sum + sizeOf(c, picks[key]).u : sum;
  }, 0);

/** The sentence under the preview when something is left out; undefined when everything fits. `free` is the free U of the chosen rack, `used` its U in use. */
export function roomHint(
  needed: number,
  free: number,
  used: number,
  left: number,
): string | undefined {
  if (left <= 0) return undefined;
  const bigger = CABINETS.find((c) => c.u >= used + needed);
  return (
    `The ticked devices need ${needed}U and this rack has ${free}U free, so ${left} ${left === 1 ? 'device does' : 'devices do'} not fit. ` +
    `Pick another rack above, untick something, or add a larger rack to the plan` +
    (bigger
      ? ` (for example ${bigger.label}, ${bigger.u}U) and import there.`
      : ' and import there.')
  );
}
