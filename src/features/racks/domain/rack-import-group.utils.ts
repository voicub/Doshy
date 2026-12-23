// Step one of "Import from Home Assistant": which entities belong to one device. By registry device when Home Assistant has one, else by the stem of the entity id
// (`sensor.usw_24_poe_power` and `switch.usw_24_poe_port_3_poe` are both "usw_24_poe"). Pure; names only, no values.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { HaRegEntity, HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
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
export type Group = { key: string; deviceId?: string; stem: string; members: Member[] };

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

/** Groups the states of the importable domains. Entities Home Assistant marks disabled or as settings are left out. Deterministic: sorted by id. */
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

  const loose = members.filter((m) => !(m.reg?.deviceId && devices.has(m.reg.deviceId)));
  const root = rootStems(loose.map((m) => stemOf(m.id)));
  const groups = new Map<string, Group>();
  for (const m of members) {
    const deviceId = m.reg?.deviceId && devices.has(m.reg.deviceId) ? m.reg.deviceId : undefined;
    const stem = deviceId ? '' : (root.get(stemOf(m.id).join('_')) ?? stemOf(m.id).join('_'));
    const key = deviceId ? `dev:${deviceId}` : `stem:${stem}`;
    const group = groups.get(key) ?? { key, ...(deviceId ? { deviceId } : {}), stem, members: [] };
    group.members.push(m);
    groups.set(key, group);
  }
  return [...groups.values()];
}
