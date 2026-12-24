// Step three of "Import from Home Assistant": which entities of a group get linked to the piece. The primary one says whether the device is up; the extras are the most useful
// readings, one per role. Pure; names only, no state value is returned.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { Member } from './rack-import-group.utils';
import {
  CAPACITY_WORDS,
  LINK_WORDS,
  PORT_BUDGET,
  STATUS_WORDS,
} from './rack-import-kinds.constants';
import type { EntityRole } from './rack-role-words.constants';
import { MAX_GEAR_ENTITIES } from './rack.model';

/** What to link after the primary entity, most useful first (one entity per role; ports are the whole set or none). */
const EXTRA_ROLES: readonly EntityRole[] = [
  'power',
  'temperature',
  'cpu',
  'memory',
  'disk',
  'uptime',
  'poe',
  'battery',
  'runtime',
  'load',
  'port',
  'fan',
  'traffic',
];

const known = (m: Member): boolean => !['unavailable', 'unknown', ''].includes(m.st.state);
const pct = (m: Member): boolean => m.st.attributes?.unit_of_measurement === '%';
const words = (id: string): string[] => id.split(/[^a-z0-9]+/);
/** `thor_max_cpu` is the size of the thing, not a reading of it. */
const capacity = (m: Member): boolean => words(m.id).some((w) => CAPACITY_WORDS.includes(w));
export const byId = (a: { id: string }, b: { id: string }): number =>
  a.id.length - b.id.length || a.id.localeCompare(b.id);

/**
 * The entity that says the device is up: a status sensor of its own first (a Proxmox node's `thor_status`), then a tracker, a connectivity or running sensor, a link sensor, a problem
 * sensor, a lone switch, a status text. Never a port or an update.
 */
export function primaryOf(members: readonly Member[]): Member | undefined {
  const switches = members.filter((m) => m.role === 'state' && domainOf(m.id) === 'switch');
  const score = (m: Member): number | undefined => {
    if (m.role !== 'state') return undefined;
    const domain = domainOf(m.id);
    const cls = m.st.attributes?.device_class;
    if (domain === 'device_tracker') return 1;
    if (domain === 'binary_sensor') {
      if (words(m.id).some((w) => STATUS_WORDS.includes(w))) return 0;
      if (cls === 'connectivity') return 2;
      if (cls === 'running' || words(m.id).some((w) => LINK_WORDS.includes(w))) return 3;
      return cls === 'problem' ? 5 : 4;
    }
    if (domain === 'switch') return switches.length === 1 ? 6 : undefined;
    return domain === 'sensor' ? 7 : undefined;
  };
  return members
    .flatMap((m) => {
      const s = score(m);
      return s === undefined ? [] : [{ m, s }];
    })
    .sort((a, b) => a.s - b.s || byId(a.m, b.m))[0]?.m;
}

/** One entity per useful role (a reading before a capacity, known readings first, a percent sensor before another, then the shortest id), and a port set when it is small enough to show a true count. */
export function extrasOf(members: readonly Member[], primary: Member | undefined): Member[] {
  const rest = members.filter((m) => m !== primary);
  const out: Member[] = [];
  for (const role of EXTRA_ROLES) {
    const of = rest.filter((m) => m.role === role);
    if (role === 'port') {
      const ports = of.filter((m) => ['binary_sensor', 'switch'].includes(domainOf(m.id)));
      if (ports.length && ports.length <= PORT_BUDGET) out.push(...ports.sort(byId));
      continue;
    }
    const best = of
      .filter((m) => domainOf(m.id) === 'sensor')
      .sort(
        (a, b) =>
          Number(capacity(a)) - Number(capacity(b)) ||
          Number(known(b)) - Number(known(a)) ||
          Number(pct(b)) - Number(pct(a)) ||
          byId(a, b),
      )[0];
    if (best) out.push(best);
  }
  return out.slice(0, MAX_GEAR_ENTITIES);
}
