// The scan of "Import from Home Assistant": groups the entities, folds the guests into the host that runs them and TrueNAS into one machine with its apps, and offers what is left as
// rack equipment candidates. Pure; names only, no state value is read.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { candidateOf, RANK, type ImportCandidate } from './rack-import-candidate.utils';
import { groupEntities } from './rack-import-group.utils';
import { splitTruenas, truenasCandidate } from './rack-import-truenas.utils';
import { splitGuests, withServices, type LooseService } from './rack-import-virtual.utils';

/** A device Home Assistant names with nothing but its own id (a UniFi client seen by its MAC) is not a piece of equipment anyone could recognise. */
const NAMELESS = /^[0-9a-f]{32}$/;

export type ImportScan = {
  candidates: ImportCandidate[];
  /** Guests no host could be proven for: the wizard asks which machine runs each. */
  loose: LooseService[];
};

export function scanImport(
  states: readonly HAState[],
  registry: HaRegistry | undefined,
  linked: ReadonlySet<string> = new Set(),
): ImportScan {
  const groups = groupEntities(states, registry);
  const split = splitGuests(groups, registry);
  const truenas = splitTruenas(split.rest, states, registry, split.guests);
  const equipment = truenas.rest.flatMap((g) => candidateOf(g, registry, linked) ?? []);
  const machine = truenas.machine && candidateOf(truenas.machine, registry, linked);
  const all = [
    ...equipment.filter((c) => !NAMELESS.test(c.name)),
    ...(machine ? [truenasCandidate(machine, truenas)] : []),
  ];
  const placed = withServices(all, split, new Map(groups.map((g) => [g.key, g])), registry);
  return {
    candidates: placed.candidates.sort(
      (a, b) =>
        RANK[b.confidence] - RANK[a.confidence] ||
        a.name.localeCompare(b.name) ||
        a.key.localeCompare(b.key),
    ),
    loose: placed.loose,
  };
}
