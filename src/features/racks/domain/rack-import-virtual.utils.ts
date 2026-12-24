// Virtual machines, containers and storages are not rack equipment: a Proxmox guest has a device, a status and a CPU like a server does, but it runs ON one. This finds the guests among
// the groups of a scan, takes them out of the equipment list and turns each into a SERVICE of the host that runs it (`Item.services`). A host is a node of a virtualisation integration;
// which node runs a guest comes from the registry (`HaDevice.viaDeviceId`, the parent device the integration sets), never from a guess. Pure; names only.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { HaDevice, HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group } from './rack-import-group.utils';
import { extrasOf, primaryOf } from './rack-import-link.utils';
import { labelOf } from './rack-import-name.utils';
import type { ImportCandidate } from './rack-import-candidate.utils';
import { MAX_SERVICES, type ServiceKind, type ServiceSpec } from './rack.model';

/** Models a virtualisation integration gives its guests, and the entity words only a guest has (Proxmox: a VM is the one with a snapshot button and a network reading). */
const GUEST_MODEL = /^(vm|lxc|ct|qemu|container|virtual machine|storage)$/;
const GUEST_IDS = /\b(create snapshot|hibernate)\b/;
const CONTAINER_MODEL = /^(lxc|ct|container)$/;
/** What marks a host: the node model, the buttons that act on all its guests, or an integration that only lists hosts and guests. */
const HOST_MODEL = /^(node|host|hypervisor)$/;
const HOST_IDS = /\b(start all|stop all|suspend all)\b/;
const HOST_PLATFORMS: readonly string[] = ['proxmoxve'];
/** The readings of a guest worth showing next to its state. */
const READING_ROLES: readonly string[] = ['cpu', 'memory', 'disk', 'uptime'];

const words = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const idWords = (g: Group): string => words(g.members.map((m) => m.id).join(' '));

export type Guest = {
  /** The service it becomes. */
  service: ServiceSpec;
  /** The registry device of the node that runs it, when the integration says. */
  via?: HaDevice;
  /** True when the integration's own copies of this guest do not agree on the node (a Proxmox storage is listed under each node): the host is unknown then. */
  ambiguous: boolean;
};

export type Split = {
  /** The groups that stay equipment candidates. */
  rest: Group[];
  /** Keys of the groups that are hosts. */
  hosts: Set<string>;
  guests: Guest[];
};

/** The service of one guest group: its status entity, its CPU, memory, disk and uptime readings. */
function serviceOf(g: Group, devs: readonly HaDevice[], models: readonly string[]): ServiceSpec {
  const primary = primaryOf(g.members);
  const kind: ServiceKind = models.some((m) => m === 'storage')
    ? 'storage'
    : models.some((m) => CONTAINER_MODEL.test(m))
      ? 'container'
      : 'vm';
  const readings = extrasOf(g.members, primary)
    .filter((m) => READING_ROLES.includes(m.role))
    .map((m) => m.id);
  return {
    label: labelOf(g, devs, primary),
    kind,
    ...(primary ? { entity: primary.id } : {}),
    ...(readings.length ? { entities: readings } : {}),
  };
}

/** Splits a scan into the groups that can be equipment and the guests running on its hosts. */
export function splitGuests(groups: readonly Group[], registry: HaRegistry | undefined): Split {
  const devices = new Map((registry?.devices ?? []).map((d) => [d.id, d]));
  const out: Split = { rest: [], hosts: new Set(), guests: [] };
  for (const g of groups) {
    const devs = g.deviceIds.flatMap((id) => devices.get(id) ?? []);
    const models = devs.map((d) => words(d.model));
    if (models.some((m) => GUEST_MODEL.test(m)) || GUEST_IDS.test(idWords(g))) {
      const service = serviceOf(g, devs, models);
      // every copy of this guest (the same integration entered twice, each copy under its own node device): they must name the same node, else no node is claimed
      const twins = (registry?.devices ?? []).filter(
        (d) => words(d.name) === words(service.label) && words(d.model) === models[0],
      );
      const nodes = new Set(twins.map((d) => words(devices.get(d.viaDeviceId ?? '')?.name)));
      const via = devs.find((d) => d.viaDeviceId);
      out.guests.push({
        service,
        ...(via?.viaDeviceId && devices.get(via.viaDeviceId)
          ? { via: devices.get(via.viaDeviceId) }
          : {}),
        ambiguous: nodes.size > 1,
      });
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

/** A guest nothing could place: it waits for the owner's answer ("Which machine runs it?"). */
export type LooseService = { key: string; service: ServiceSpec };

/**
 * Hands every guest to the host that runs it. The host is the candidate whose registry devices include the guest's parent node, or one with the very same name (a node entered twice has
 * a twin device the scan folded away). A guest with no parent node goes to the only host there is; otherwise it stays loose. Hosts keep at most 24 services.
 */
export function withServices(
  candidates: readonly ImportCandidate[],
  split: Split,
  groups: ReadonlyMap<string, Group>,
  registry: HaRegistry | undefined,
): { candidates: ImportCandidate[]; loose: LooseService[] } {
  const devices = new Map((registry?.devices ?? []).map((d) => [d.id, d]));
  const hosts = candidates.filter((c) => split.hosts.has(c.key));
  const namesOf = (key: string): Set<string> =>
    new Set(
      (groups.get(key)?.deviceIds ?? []).flatMap((id) => {
        const d = devices.get(id);
        return d ? [words(d.name)] : [];
      }),
    );
  const idsOf = (key: string): Set<string> => new Set(groups.get(key)?.deviceIds ?? []);
  const hostOf = (guest: Guest): ImportCandidate | undefined => {
    if (guest.via && !guest.ambiguous)
      return hosts.find(
        (h) => idsOf(h.key).has(guest.via?.id ?? '') || namesOf(h.key).has(words(guest.via?.name)),
      );
    return !guest.via && hosts.length === 1 ? hosts[0] : undefined;
  };
  const mine = new Map<string, ServiceSpec[]>();
  const loose: LooseService[] = [];
  for (const guest of split.guests) {
    const host = hostOf(guest);
    if (!host) {
      // a storage with no clear node is not worth asking about
      if (guest.service.kind !== 'storage')
        loose.push({ key: `guest:${words(guest.service.label)}`, service: guest.service });
      continue;
    }
    mine.set(host.key, [...(mine.get(host.key) ?? []), guest.service]);
  }
  return {
    candidates: candidates.map((c) => {
      const list = mine.get(c.key);
      // nothing in Home Assistant sees this node on the network (no tracker): where it sits is the owner's to say, so it starts unticked under "not placed"
      const seen = (groups.get(c.key)?.members ?? []).some(
        (m) => domainOf(m.id) === 'device_tracker',
      );
      const only = split.hosts.has(c.key) && !seen;
      return {
        ...c,
        ...(list ? { services: sortServices(list).slice(0, MAX_SERVICES) } : {}),
        ...(only ? { elsewhere: true as const } : {}),
      };
    }),
    loose,
  };
}

const KIND_ORDER: readonly ServiceKind[] = ['vm', 'container', 'app', 'service', 'storage'];
/** By kind (machines first, storages last), then by name. */
export const sortServices = (list: readonly ServiceSpec[]): ServiceSpec[] =>
  [...list].sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.label.localeCompare(b.label),
  );
