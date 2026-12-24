// The guests no host could be proven for ("Which machine runs it?"): the owner picks a machine per guest in the wizard, and the guest becomes one of its services. Pure.
import type { ImportCandidate } from './rack-import-candidate.utils';
import { sortServices, type LooseService } from './rack-import-virtual.utils';
import { MAX_SERVICES } from './rack.model';

/** Loose service key to the key of the candidate that runs it; a key that is not there (or ''), runs nowhere. */
export type Assigned = Readonly<Record<string, string | undefined>>;

/** The candidates with the loose services the owner assigned added to the machine they chose. */
export function withAssigned(
  candidates: readonly ImportCandidate[],
  loose: readonly LooseService[],
  assigned: Assigned,
): ImportCandidate[] {
  if (!loose.length) return [...candidates];
  return candidates.map((c) => {
    const mine = loose.filter((l) => assigned[l.key] === c.key).map((l) => l.service);
    return mine.length
      ? { ...c, services: sortServices([...(c.services ?? []), ...mine]).slice(0, MAX_SERVICES) }
      : c;
  });
}
