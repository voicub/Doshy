// Step one and a half of "Import from Home Assistant": Home Assistant often shows ONE physical thing as several groups. A Proxmox host entered twice has every entity again with a
// `_2` suffix; a Dream Machine Pro has a UniFi Network device and a UniFi Protect device; a coordinator has its own device and a tracker device. This drops the twins and merges the
// groups that carry the same name (same maker family, same area when both know one). Deterministic; names only.
import type { HaDevice } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group, Member } from './rack-import-group.utils';
import { primaryOf } from './rack-import-link.utils';
import { labelOf } from './rack-import-name.utils';

/** A copy of an entity is `<id>_2`, `<id>_3` ...; the original keeps the plain id. */
const COPY = /_[2-9]\d*$/;
const baseOf = (id: string): string => id.replace(COPY, '');
const words = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * The entities of a group that are copies of an entity of another group (the same integration entered twice) leave the group; a group left with nothing but copies is dropped.
 * A copy has the very same friendly name as the original: `switch.plug_2` called "Plug 2" is the second outlet, not a copy.
 */
function dropCopies(groups: readonly Group[]): Group[] {
  const byId = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, { g, m }] as const)));
  const name = (m: Member): string => words(m.st.attributes?.friendly_name);
  const copyOf = (m: Member): string | undefined => {
    const base = byId.get(baseOf(m.id));
    return base && base.m !== m && name(base.m) && name(base.m) === name(m)
      ? base.g.key
      : undefined;
  };
  return groups.flatMap((g) => {
    const members = g.members.filter((m) => copyOf(m) !== g.key);
    const twin = members.every((m) => copyOf(m) !== undefined);
    return members.length && !twin ? [{ ...g, members }] : [];
  });
}

type Info = { g: Group; devs: HaDevice[]; label: string; family?: string; area?: string };

/** Compatible when equal or when one side does not know. */
const same = (a: string | undefined, b: string | undefined): boolean => !a || !b || a === b;

/** Groups with the same readable name that cannot be told apart by maker family or area become one (the one with most entities names it). */
function mergeNamed(groups: readonly Group[], devices: ReadonlyMap<string, HaDevice>): Group[] {
  const infos: Info[] = groups.map((g) => {
    const devs = g.deviceIds.flatMap((id) => devices.get(id) ?? []);
    const area =
      devs.find((d) => d.areaId)?.areaId ?? g.members.find((m) => m.reg?.areaId)?.reg?.areaId;
    return {
      g,
      devs,
      label: words(labelOf(g, devs, primaryOf(g.members))),
      family: words(devs.find((d) => d.manufacturer)?.manufacturer).split(' ')[0] || undefined,
      ...(area ? { area } : {}),
    };
  });
  const clusters: Info[][] = [];
  for (const info of [...infos].sort(
    (a, b) => b.g.members.length - a.g.members.length || a.g.key.localeCompare(b.g.key),
  )) {
    const home = info.label
      ? clusters.find((c) =>
          c.every(
            (x) => x.label === info.label && same(x.family, info.family) && same(x.area, info.area),
          ),
        )
      : undefined;
    if (home) home.push(info);
    else clusters.push([info]);
  }
  const first = new Map(groups.map((g, i) => [g.key, i] as const));
  return clusters
    .map((c): Group => {
      const [main] = c;
      return {
        key: main.g.key,
        ...(main.g.deviceId ? { deviceId: main.g.deviceId } : {}),
        deviceIds: c.flatMap((x) => x.g.deviceIds),
        stem: main.g.stem,
        members: c.flatMap((x) => x.g.members).sort((a, b) => a.id.localeCompare(b.id)),
        ...(c.some((x) => x.g.via) ? { via: c.find((x) => x.g.via)?.g.via } : {}),
      };
    })
    .sort((a, b) => (first.get(a.key) ?? 0) - (first.get(b.key) ?? 0));
}

export const collapseGroups = (
  groups: readonly Group[],
  devices: ReadonlyMap<string, HaDevice>,
): Group[] => mergeNamed(dropCopies(groups), devices);
