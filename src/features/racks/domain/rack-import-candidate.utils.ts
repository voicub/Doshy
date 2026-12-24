// Step two of "Import from Home Assistant": one group of entities becomes a candidate piece of rack equipment (rack-import.utils.ts offers them and places them).
// Which kind it is comes from the table (rack-import-table.constants.ts); which entities to link comes from what each entity IS (`entityRole`). Pure; names only, no state value is returned.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group, Member } from './rack-import-group.utils';
import { extrasOf, primaryOf } from './rack-import-link.utils';
import { labelOf, plainName } from './rack-import-name.utils';
import {
  HOMELAB_AREA_WORDS,
  NETWORK_BRANDS,
  type Confidence,
  type KindRule,
} from './rack-import-kinds.constants';
import { KIND_RULES } from './rack-import-table.constants';
import type { EntityRole } from './rack-role-words.constants';
import type { RackWidth, ServiceSpec } from './rack.model';

export type ImportCandidate = {
  /** `dev:<registry device id>` or `stem:<entity id stem>`: stable between scans. */
  key: string;
  name: string;
  /** The name Home Assistant gives the device when the table renamed it ("Dream Machine Professional" for "Dream Machine Pro"). */
  was?: string;
  manufacturer?: string;
  model?: string;
  area?: string;
  /** The guessed catalog kind (a `rg_*` id), its height in U and its row width. */
  kind: string;
  u: number;
  width: RackWidth;
  /** Equipment that is fixed at the rear (a vertical PDU). */
  face?: 'front' | 'rear';
  confidence: Confidence;
  /** One plain sentence: "UniFi Dream Machine Pro, 1U router". */
  why: string;
  /** The entity that says whether the device is up (becomes `Item.entity`). */
  primary?: string;
  /** The most useful other entities, best first, at most `MAX_GEAR_ENTITIES` (becomes `Item.entities`). */
  extras: string[];
  /** The other entities of the device the owner can still add. */
  unlinked: string[];
  alreadyLinked: boolean;
  /** What runs on this device (Proxmox guests, TrueNAS apps and services): becomes `Item.services`. Set by rack-import-virtual.utils.ts and rack-import-truenas.utils.ts. */
  services?: ServiceSpec[];
  /** The scan cannot say the machine sits in a rack: a Proxmox node that only the integration knows, or a TrueNAS in a virtual machine. Offered under "Also found: not placed", unticked. */
  elsewhere?: true;
  /** A machine that is a virtual machine (TrueNAS in a Proxmox guest): ticking it mounts a stand-in for it. */
  virtual?: true;
};

const MAX_UNLINKED = 80;
export const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

const norm = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The highest port number among the device's port entities (`port_24` -> 24): a hint for the switch size when the name has none. */
const maxPortOf = (members: readonly Member[]): number =>
  Math.max(
    0,
    ...members
      .filter((m) => m.role === 'port')
      .map((m) => Number(/port_(\d+)/.exec(m.id)?.[1] ?? 0)),
  );

type Ctx = {
  maker: string;
  name: string;
  ids: string;
  homelab: boolean;
  brand: boolean;
  roles: Set<EntityRole>;
  domains: Set<string>;
  /** Entities that say on or off by themselves (outlets, ports): switches. */
  outlets: number;
};

/** The confidence a rule earns on a device, or undefined when it does not fit. */
function fits(rule: KindRule, c: Ctx): Confidence | undefined {
  const gate = rule.gate;
  if (gate === 'area' && !c.homelab) return undefined;
  if (gate === 'brand' && !c.brand) return undefined;
  if (gate === 'either' && !c.homelab && !c.brand) return undefined;
  if (rule.minOutlets !== undefined && c.outlets < rule.minOutlets) return undefined;
  if (rule.maxOutlets !== undefined && c.outlets > rule.maxOutlets) return undefined;
  if (rule.needs && !rule.needs.every((r) => c.roles.has(r))) return undefined;
  if (
    rule.needsAny &&
    !rule.needsAny.some((r) => c.roles.has(r)) &&
    !rule.orDomains?.some((d) => c.domains.has(d))
  )
    return undefined;
  if (!rule.ident && !rule.ids) return 'low';
  const hits: Confidence[] = [];
  if (rule.ident?.test(c.maker)) hits.push(rule.byMaker);
  if (rule.ident?.test(c.name)) hits.push(rule.byName);
  if (rule.ids?.test(c.ids)) hits.push(rule.byIds);
  return hits.sort((a, b) => RANK[b] - RANK[a])[0];
}

const mostCommon = (names: readonly string[]): string | undefined => {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
};

export function candidateOf(
  group: Group,
  registry: HaRegistry | undefined,
  linked: ReadonlySet<string>,
): ImportCandidate | undefined {
  const devices = group.deviceIds.flatMap((id) => registry?.devices.find((d) => d.id === id) ?? []);
  const maker = devices.find((d) => d.manufacturer)?.manufacturer;
  const model = devices.find((d) => d.model)?.model;
  const areaName = (id: string | null | undefined): string | undefined =>
    id ? registry?.areas.find((a) => a.id === id)?.name : undefined;
  const area =
    areaName(devices.find((d) => d.areaId)?.areaId) ??
    mostCommon(group.members.flatMap((m) => areaName(m.reg?.areaId) ?? []));
  const primary = primaryOf(group.members);
  const extras = extrasOf(group.members, primary);
  const label = labelOf(group, devices, primary);
  const { name, was } = plainName(label);

  const platforms = group.members.map((m) => m.reg?.platform ?? '').join(' ');
  const ctx: Ctx = {
    maker: norm(devices.map((d) => `${d.manufacturer ?? ''} ${d.model ?? ''}`).join(' ')),
    name: norm(`${label} ${group.stem.replace(/_/g, ' ')} ${platforms}`),
    ids: norm(
      group.members.map((m) => `${m.id} ${m.st.attributes?.friendly_name ?? ''}`).join(' '),
    ),
    homelab: norm(area)
      .split(' ')
      .some((w) => HOMELAB_AREA_WORDS.includes(w)),
    brand: NETWORK_BRANDS.test(norm(devices.map((d) => d.manufacturer).join(' '))),
    roles: new Set(group.members.map((m) => m.role)),
    domains: new Set(group.members.map((m) => domainOf(m.id))),
    outlets: group.members.filter((m) => m.role === 'state' && domainOf(m.id) === 'switch').length,
  };
  const hit = KIND_RULES.map((rule) => ({ rule, conf: fits(rule, ctx) })).find((h) => h.conf);
  if (!hit?.conf) return undefined;
  const { rule } = hit;
  const ports = maxPortOf(group.members);
  const sized = rule.size?.(`${ctx.maker} ${ctx.name}${ports ? ` ports ${ports}` : ''}`) ?? {};
  const u = sized.u ?? rule.u;
  const noun = sized.noun ?? rule.noun;
  const face = sized.face ?? rule.face;
  const title = was ? `${name} (${was})` : name;
  const shown = [primary?.id, ...extras.map((m) => m.id)];
  return {
    key: group.key,
    name,
    ...(was ? { was } : {}),
    ...(maker ? { manufacturer: maker } : {}),
    ...(model ? { model } : {}),
    ...(area ? { area } : {}),
    kind: sized.kind ?? rule.kind,
    u,
    width: sized.width ?? rule.width,
    ...(face ? { face } : {}),
    confidence: hit.conf,
    why:
      hit.conf === 'low'
        ? `${title}${area ? ` in ${area}` : ''}, maybe a ${u}U ${noun}`
        : `${title}, ${u ? `${u}U ` : ''}${noun}`,
    ...(primary ? { primary: primary.id } : {}),
    extras: extras.map((m) => m.id),
    unlinked: group.members
      .map((m) => m.id)
      .filter((id) => !shown.includes(id))
      .slice(0, MAX_UNLINKED),
    alreadyLinked: shown.some((id) => !!id && linked.has(id)),
  };
}
