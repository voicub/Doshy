// TrueNAS in "Import from Home Assistant" (the `truenas_link` integration). Its five devices (System, Datasets, Disks, Services, Apps) are ONE machine, not five NAS boxes, and the apps and
// system services it reports are the SERVICES that machine runs. This pulls them out of the equipment list: the machine becomes one candidate named after the Proxmox guest it is
// (`Nasty`) when it is a virtual machine, carrying its apps and services. Pure; names only, no state value is read.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { ImportCandidate } from './rack-import-candidate.utils';
import type { Group } from './rack-import-group.utils';
import { pretty } from './rack-import-name.utils';
import { nasSize } from './rack-import-size.utils';
import { sortServices, type Guest } from './rack-import-virtual.utils';
import type { ServiceKind, ServiceSpec } from './rack.model';

const PLATFORM = 'truenas_link';
/** Models a hypervisor gives its default machine: a TrueNAS that reports one runs in a virtual machine. */
const VIRTUAL_MODEL = /\b(standard pc|qemu|kvm|virtual|vmware|virtualbox|i440fx)\b/i;
/** A virtual machine called like a NAS is the one the TrueNAS runs in. */
const NAS_GUEST = /nas/i;
/** What TrueNAS calls its system services, in the words people use for them. */
const SERVICE_NAMES: Readonly<Record<string, string>> = {
  cifs: 'SMB',
  nfs: 'NFS',
  ssh: 'SSH',
  ftp: 'FTP',
  snmp: 'SNMP',
  ups: 'UPS',
  iscsitarget: 'iSCSI',
  nvmet: 'NVMe over fabrics',
};
const words = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export type TruenasSplit = {
  rest: Group[];
  /** The one machine, when TrueNAS devices were found. */
  machine?: Group;
  /** The Proxmox guest it runs in, when it is virtual. */
  guest?: Guest;
  /** True for a TrueNAS in a virtual machine: not equipment of its own. */
  virtual: boolean;
  apps: ServiceSpec[];
  services: ServiceSpec[];
};

/** `Apps sonarr` is `Sonarr`; an id suffix is the fallback. */
function labelOf(st: HAState, device: string, suffix: string): string {
  const friendly = st.attributes?.friendly_name?.trim() ?? '';
  const own = friendly.toLowerCase().startsWith(`${device.toLowerCase()} `)
    ? friendly.slice(device.length + 1).trim()
    : friendly;
  const text = own || pretty(suffix.replace(/-/g, '_'));
  return text[0].toUpperCase() + text.slice(1);
}

/** The status entities of the Apps and Services devices of the integration, as services. */
function statusServices(
  states: readonly HAState[],
  registry: HaRegistry,
): { apps: ServiceSpec[]; services: ServiceSpec[] } {
  const devices = new Map(registry.devices.map((d) => [d.id, d]));
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const apps: ServiceSpec[] = [];
  const services: ServiceSpec[] = [];
  for (const e of registry.entities) {
    const st = byId.get(e.id);
    const dev = e.deviceId ? devices.get(e.deviceId) : undefined;
    if (e.platform !== PLATFORM || e.disabled || !st || !e.id.startsWith('binary_sensor.'))
      continue;
    const kind = words(dev?.name);
    if (kind !== 'apps' && kind !== 'services') continue;
    const isApp = kind === 'apps';
    const suffix = e.id.split(`_${kind}_`)[1] ?? e.id.split('.')[1];
    const type: ServiceKind = isApp ? 'app' : 'service';
    (isApp ? apps : services).push({
      label: (!isApp && SERVICE_NAMES[suffix]) || labelOf(st, dev?.name ?? '', suffix),
      kind: type,
      entity: e.id,
    });
  }
  return { apps, services };
}

/** Takes the TrueNAS groups out of the scan. Nothing changes when the integration is not there. */
export function splitTruenas(
  rest: readonly Group[],
  states: readonly HAState[],
  registry: HaRegistry | undefined,
  guests: readonly Guest[],
): TruenasSplit {
  const isMine = (g: Group): boolean => g.members.some((m) => m.reg?.platform === PLATFORM);
  const mine = rest.filter(isMine);
  if (!registry || mine.length === 0)
    return { rest: [...rest], virtual: false, apps: [], services: [] };
  const devices = new Map(registry.devices.map((d) => [d.id, d]));
  const nameOf = (g: Group): string => words(devices.get(g.deviceId ?? '')?.name);
  // the machine is the System device; the Apps, Services, Datasets and Disks devices only add readings and services
  const system = mine.find((g) => nameOf(g) === 'system') ?? mine[0];
  const model = devices.get(system.deviceId ?? '')?.model;
  const vms = guests.filter((g) => g.service.kind === 'vm' && NAS_GUEST.test(g.service.label));
  const guest = vms.length === 1 ? vms[0] : undefined;
  const virtual = VIRTUAL_MODEL.test(model ?? '') || !!guest;
  const { apps, services } = statusServices(states, registry);
  return {
    rest: rest.filter((g) => !isMine(g)),
    machine: { ...system, members: system.members.filter((m) => m.reg?.platform === PLATFORM) },
    ...(guest ? { guest } : {}),
    virtual,
    apps,
    services,
  };
}

/** The TrueNAS machine as a candidate: it carries the apps and services; a virtual one is not equipment of its own and starts unticked ("not placed"). */
export function truenasCandidate(base: ImportCandidate, split: TruenasSplit): ImportCandidate {
  const { virtual } = split;
  const name = split.guest?.service.label ?? 'TrueNAS';
  const primary = split.guest?.service.entity ?? base.primary;
  const list = sortServices([...split.apps, ...split.services]);
  const sized = nasSize(name.toLowerCase());
  return {
    ...base,
    name,
    kind: sized.kind ?? base.kind,
    u: sized.u ?? base.u,
    ...(primary ? { primary } : {}),
    extras: base.extras.filter((id) => id !== primary),
    why: `${name}, TrueNAS${virtual ? ' in a virtual machine' : ''}`,
    ...(list.length ? { services: list } : {}),
    ...(virtual ? { virtual: true as const, elsewhere: true as const } : {}),
  };
}
