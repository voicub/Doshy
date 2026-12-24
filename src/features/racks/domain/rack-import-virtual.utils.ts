// Virtual machines are not rack equipment: a Proxmox VM has a device, a status and a CPU like a server does, but it runs ON one. This finds the guests among the groups of a scan,
// takes them out of the equipment list and names them under the host that runs them (shown as "VMs", informational). A host is a node of a virtualisation integration. Pure; names only.
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group } from './rack-import-group.utils';
import { primaryOf } from './rack-import-link.utils';
import { labelOf } from './rack-import-name.utils';
import type { ImportCandidate } from './rack-import-candidate.utils';

/** Models a virtualisation integration gives its guests, and the entity words only a guest has (Proxmox: a VM is the one with a snapshot button and a network reading). */
const GUEST_MODEL = /^(vm|lxc|ct|qemu|container|virtual machine)$/;
const GUEST_IDS = /\b(create snapshot|hibernate)\b/;
/** What marks a host: the node model, the buttons that act on all its guests, or an integration that only lists hosts and guests. */
const HOST_MODEL = /^(node|host|hypervisor)$/;
const HOST_IDS = /\b(start all|stop all|suspend all)\b/;
const HOST_PLATFORMS: readonly string[] = ['proxmoxve'];
/** At most this many guest names are listed under a host. */
const MAX_GUESTS = 12;

const words = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const idWords = (g: Group): string => words(g.members.map((m) => m.id).join(' '));

export type Guest = { name: string; area?: string };

export type Split = {
  /** The groups that stay equipment candidates. */
  rest: Group[];
  /** Keys of the groups that are hosts. */
  hosts: Set<string>;
  guests: Guest[];
};

/** Splits a scan into the groups that can be equipment and the virtual machines running on its hosts. */
export function splitGuests(groups: readonly Group[], registry: HaRegistry | undefined): Split {
  const devices = new Map((registry?.devices ?? []).map((d) => [d.id, d]));
  const areaName = (id: string | null | undefined): string | undefined =>
    id ? registry?.areas.find((a) => a.id === id)?.name : undefined;
  const out: Split = { rest: [], hosts: new Set(), guests: [] };
  for (const g of groups) {
    const devs = g.deviceIds.flatMap((id) => devices.get(id) ?? []);
    const models = devs.map((d) => words(d.model));
    if (models.some((m) => GUEST_MODEL.test(m)) || GUEST_IDS.test(idWords(g))) {
      const area = areaName(
        devs.find((d) => d.areaId)?.areaId ?? g.members.find((m) => m.reg?.areaId)?.reg?.areaId,
      );
      out.guests.push({ name: labelOf(g, devs, primaryOf(g.members)), ...(area ? { area } : {}) });
      continue;
    }
    out.rest.push(g);
    const platforms = g.members.map((m) => m.reg?.platform ?? '');
    if (
      models.some((m) => HOST_MODEL.test(m)) ||
      HOST_IDS.test(idWords(g)) ||
      platforms.some((p) => HOST_PLATFORMS.includes(p))
    )
      out.hosts.add(g.key);
  }
  return out;
}

/** Names the guests under their host: all of them under the only host, else the ones in the host's area. A guest no host claims is only dropped. */
export function withGuests(
  candidates: readonly ImportCandidate[],
  split: Split,
): ImportCandidate[] {
  const hosts = candidates.filter((c) => split.hosts.has(c.key));
  return candidates.map((c) => {
    if (!split.hosts.has(c.key)) return c;
    const mine = split.guests.filter((g) => hosts.length === 1 || (!!g.area && g.area === c.area));
    const names = [...new Set(mine.map((g) => g.name))].sort().slice(0, MAX_GUESTS);
    if (!names.length) return c;
    return { ...c, guests: names };
  });
}
