// What a candidate is called in "Import from Home Assistant": the registry name of its device (the most readable one when several devices were merged), else the friendly name of its
// tracker or lone switch, else the words every friendly name of the group starts with ("Smart-UPS 1500 FW:653 Level" and "... State" are "Smart-UPS 1500"), else its id stem.
// Then the plain names a maker's product gets (`NAME_RULES`). Pure; names only.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { HaDevice } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group, Member } from './rack-import-group.utils';
import { NAME_RULES } from './rack-import-kinds.constants';
import { MAX_LABEL } from './rack.model';

const ACRONYMS = ['ups', 'nas', 'pve', 'usw', 'udm', 'poe', 'pdu', 'cpu', 'ap', 'kvm', 'vm'];
/** The firmware tail of a model name ("FW:653.18.I") and the cable it is read over start where the product name ends. */
const TAIL = /^(?:fw:?|firmware|usb$)/i;

export const pretty = (stem: string): string =>
  stem
    .split('_')
    .filter(Boolean)
    .map((w) => (ACRONYMS.includes(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');

/** The leading words all the friendly names of a group share, without a firmware tail; undefined for a single entity or names with nothing in common. */
function commonName(members: readonly Member[], via?: string): string | undefined {
  const names = members.flatMap((m) => {
    const n = m.st.attributes?.friendly_name?.trim();
    return n ? [n.split(/\s+/)] : [];
  });
  if (names.length < 2) return undefined;
  const shared: string[] = [];
  for (const [i, w] of names[0].entries()) {
    if (!names.every((n) => n[i]?.toLowerCase() === w.toLowerCase())) break;
    shared.push(w);
  }
  const lead = via ? via.toLowerCase().split(/\s+/) : [];
  const own =
    lead.length && lead.every((w, i) => shared[i]?.toLowerCase() === w)
      ? shared.slice(lead.length)
      : shared;
  const cut = own.findIndex((w, i) => i > 0 && TAIL.test(w));
  const name = (cut < 0 ? own : own.slice(0, cut)).join(' ');
  return name || undefined;
}

/** The registry name of the devices a group stands for: the first with a capital letter (`Thor` beats `thor`), else the first. */
const deviceName = (devices: readonly HaDevice[]): string | undefined =>
  devices.map((d) => d.name).find((n) => n && n !== n.toLowerCase()) ?? devices[0]?.name;

/** The readable name of a group, before any `NAME_RULES` (the merge compares these). `primary` is the entity that says the device is up. */
export function labelOf(
  group: Group,
  devices: readonly HaDevice[],
  primary: Member | undefined,
): string {
  const friendly = (m: Member | undefined): string | undefined =>
    m?.st.attributes?.friendly_name?.trim();
  const tracker = group.members.find((m) => domainOf(m.id) === 'device_tracker');
  const own =
    friendly(tracker) ||
    (primary && domainOf(primary.id) === 'switch' ? friendly(primary) : undefined);
  return (deviceName(devices) || own || commonName(group.members, group.via) || pretty(group.stem))
    .replace(/\s+/g, ' ')
    .slice(0, MAX_LABEL);
}

/** The name the owner sees, and the maker's own name when a rule changed it. */
export function plainName(label: string): { name: string; was?: string } {
  const rule = NAME_RULES.find((r) => r.match.test(label));
  return rule ? { name: rule.name, was: label } : { name: label };
}
