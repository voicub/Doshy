// Step one of "Import from Home Assistant": which entities belong to one device. By registry device when Home Assistant has one, else by the stem of the entity id
// (`sensor.usw_24_poe_power` and `switch.usw_24_poe_port_3_poe` are both "usw_24_poe"). Pure; names only, no values.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type {
  HaDevice,
  HaRegEntity,
  HaRegistry,
} from '@/features/twin-sync/domain/twin-registry.model';
import { DETACH_IDS } from './rack-import-kinds.constants';
import { collapseGroups } from './rack-import-merge.utils';
import { entityRole, type EntityRole } from './rack-readout.utils';
import { ROLE_WORDS } from './rack-role-words.constants';

/** Only these domains can be part of a piece of rack equipment. Lights, people, weather, cameras, media players and the like never become candidates. */
export const IMPORT_DOMAINS: readonly string[] = [
  'sensor',
  'binary_sensor',
  'device_tracker',
  'switch',
  'update',
  'button',
  'number',
  'select',
  'fan',
];

export type Member = { id: string; st: HAState; role: EntityRole; reg?: HaRegEntity };
/** `deviceIds` holds every registry device the group stands for (several when Home Assistant shows one thing as more devices); `deviceId` is the main one and gives the key. */
export type Group = {
  key: string;
  deviceId?: string;
  deviceIds: string[];
  stem: string;
  members: Member[];
  /** The name of the device these entities were taken from (a UPS read by the phone app of a Mac): friendly names start with it, a candidate's name does not. */
  via?: string;
};

const tokens = (id: string): string[] =>
  id
    .slice(domainOf(id).length + 1)
    .split('_')
    .filter(Boolean);

/** Words that start the part of an id that says WHAT is measured, so what comes before is the device. */
const STOP = new Set([...ROLE_WORDS.flatMap((r) => r.words), 'input', 'output', 'update', 'led']);

/** The leading words of an id up to the first measure word (never cutting at the very first word). */
function stemOf(id: string): string[] {
  const t = tokens(id);
  const cut = t.findIndex((w, i) => i > 0 && STOP.has(w));
  return cut < 0 ? t : t.slice(0, cut);
}

const startsWith = (long: readonly string[], short: readonly string[]): boolean =>
  short.length < long.length && short.every((w, i) => long[i] === w);

/** Stems that only extend another stem belong to it (`truenas_installer` joins `truenas`, `pi_hole_ads_blocked_today` joins `pi_hole`). */
function rootStems(stems: readonly string[][]): Map<string, string> {
  const keys = [...new Set(stems.map((s) => s.join('_')))].sort(
    (a, b) => a.split('_').length - b.split('_').length || a.localeCompare(b),
  );
  const root = new Map<string, string>();
  for (const key of keys) {
    const t = key.split('_');
    const parent = keys
      .filter((k) => startsWith(t, k.split('_')))
      .sort((a, b) => b.split('_').length - a.split('_').length)[0];
    root.set(key, parent ? (root.get(parent) ?? parent) : key);
  }
  return root;
}

/** A UPS reported by the phone app of the Mac it is plugged into is not the Mac: an entity that names a UPS leaves a device that is not one. */
const attached = (m: Member): boolean => DETACH_IDS.test(m.id.slice(domainOf(m.id).length + 1));
const detached = (m: Member, device: HaDevice | undefined): boolean =>
  attached(m) && !(device && DETACH_IDS.test(snake(device.name)));
const snake = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/**
 * Groups the states of the importable domains. Entities Home Assistant marks disabled or as settings are left out. Copies of an entity (`_2`) and devices that carry the same name
 * are folded into one group (rack-import-merge.utils.ts). Deterministic: sorted by id.
 */
export function groupEntities(
  states: readonly HAState[],
  registry: HaRegistry | undefined,
): Group[] {
  const regById = new Map((registry?.entities ?? []).map((e) => [e.id, e]));
  const devices = new Map(
    (registry?.devices ?? []).filter((d) => !d.disabled).map((d) => [d.id, d]),
  );
  const members: Member[] = states
    .filter((st) => IMPORT_DOMAINS.includes(domainOf(st.entity_id)))
    .sort((a, b) => a.entity_id.localeCompare(b.entity_id))
    .flatMap((st) => {
      const reg = regById.get(st.entity_id);
      if (reg?.disabled || reg?.category === 'config') return [];
      return [{ id: st.entity_id, st, role: entityRole(st.entity_id, st), reg }];
    });

  const deviceOf = (m: Member): string | undefined => {
    const id = m.reg?.deviceId;
    return id && devices.has(id) && !detached(m, devices.get(id)) ? id : undefined;
  };
  const loose = members.filter((m) => !deviceOf(m));
  // an attached thing never folds into the shorter stem of the device that reports it (`macbook_smart_ups_1500` into `macbook`)
  const roots = [attached, (m: Member) => !attached(m)].map((own) =>
    rootStems(loose.filter(own).map((m) => stemOf(m.id))),
  );
  const groups = new Map<string, Group>();
  for (const m of members) {
    const deviceId = deviceOf(m);
    const own = stemOf(m.id).join('_');
    const stem = deviceId ? '' : (roots[attached(m) ? 0 : 1].get(own) ?? own);
    const key = deviceId ? `dev:${deviceId}` : `stem:${stem}`;
    const group = groups.get(key) ?? {
      key,
      ...(deviceId ? { deviceId } : {}),
      deviceIds: deviceId ? [deviceId] : [],
      stem,
      members: [],
    };
    group.members.push(m);
    const via = deviceId ? undefined : devices.get(m.reg?.deviceId ?? '')?.name;
    if (via && !group.via) group.via = via;
    groups.set(key, group);
  }
  return collapseGroups([...groups.values()], devices);
}
