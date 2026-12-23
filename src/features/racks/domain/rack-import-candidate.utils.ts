// Step two of "Import from Home Assistant": one group of entities becomes a candidate piece of rack equipment (rack-import.utils.ts offers them and places them).
// Which kind it is comes from the table (rack-import-table.constants.ts); which entities to link comes from what each entity IS (`entityRole`). Pure; names only, no state value is returned.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { Group, Member } from './rack-import-group.utils';
import {
  HOMELAB_AREA_WORDS,
  NETWORK_BRANDS,
  PORT_BUDGET,
  type Confidence,
  type KindRule,
} from './rack-import-kinds.constants';
import { KIND_RULES } from './rack-import-table.constants';
import type { EntityRole } from './rack-role-words.constants';
import { MAX_GEAR_ENTITIES, MAX_LABEL, type RackWidth } from './rack.model';

export type ImportCandidate = {
  /** `dev:<registry device id>` or `stem:<entity id stem>`: stable between scans. */
  key: string;
  name: string;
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
};

const MAX_UNLINKED = 80;
export const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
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
const ACRONYMS = ['ups', 'nas', 'pve', 'usw', 'udm', 'poe', 'pdu', 'cpu', 'ap', 'kvm', 'vm'];

const norm = (s: string | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const known = (m: Member): boolean => !['unavailable', 'unknown', ''].includes(m.st.state);
const pct = (m: Member): boolean => m.st.attributes?.unit_of_measurement === '%';
const byId = (a: { id: string }, b: { id: string }): number =>
  a.id.length - b.id.length || a.id.localeCompare(b.id);

const pretty = (stem: string): string =>
  stem
    .split('_')
    .filter(Boolean)
    .map((w) => (ACRONYMS.includes(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');

/** The entity that says the device is up: a tracker first, then a connectivity, running or problem sensor, a lone switch, a status text. Never a port or an update. */
function primaryOf(members: readonly Member[]): Member | undefined {
  const switches = members.filter((m) => m.role === 'state' && domainOf(m.id) === 'switch');
  const score = (m: Member): number | undefined => {
    if (m.role !== 'state') return undefined;
    const domain = domainOf(m.id);
    const cls = m.st.attributes?.device_class;
    if (domain === 'device_tracker') return 0;
    if (domain === 'binary_sensor')
      return cls === 'connectivity' ? 1 : cls === 'running' ? 2 : cls === 'problem' ? 3 : 4;
    if (domain === 'switch') return switches.length === 1 ? 5 : undefined;
    return domain === 'sensor' ? 6 : undefined;
  };
  return members
    .flatMap((m) => {
      const s = score(m);
      return s === undefined ? [] : [{ m, s }];
    })
    .sort((a, b) => a.s - b.s || byId(a.m, b.m))[0]?.m;
}

/** One entity per useful role (known readings first, a percent sensor before another, then the shortest id), and a port set when it is small enough to show a true count. */
function extrasOf(members: readonly Member[], primary: Member | undefined): Member[] {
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
          Number(known(b)) - Number(known(a)) || Number(pct(b)) - Number(pct(a)) || byId(a, b),
      )[0];
    if (best) out.push(best);
  }
  return out.slice(0, MAX_GEAR_ENTITIES);
}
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
};

/** The confidence a rule earns on a device, or undefined when it does not fit. */
function fits(rule: KindRule, c: Ctx): Confidence | undefined {
  const gate = rule.gate;
  if (gate === 'area' && !c.homelab) return undefined;
  if (gate === 'brand' && !c.brand) return undefined;
  if (gate === 'either' && !c.homelab && !c.brand) return undefined;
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
  const device = group.deviceId
    ? registry?.devices.find((d) => d.id === group.deviceId)
    : undefined;
  const areaName = (id: string | null | undefined): string | undefined =>
    id ? registry?.areas.find((a) => a.id === id)?.name : undefined;
  const area =
    areaName(device?.areaId) ??
    mostCommon(group.members.flatMap((m) => areaName(m.reg?.areaId) ?? []));
  const primary = primaryOf(group.members);
  const extras = extrasOf(group.members, primary);
  const friendly = primary?.st.attributes?.friendly_name?.trim();
  // a tracker or a switch carries the device's own name; a status sensor's name is "<device> status"
  const own =
    primary && ['device_tracker', 'switch'].includes(domainOf(primary.id)) ? friendly : undefined;
  const name = (device?.name || own || pretty(group.stem)).replace(/\s+/g, ' ').slice(0, MAX_LABEL);

  const platforms = group.members.map((m) => m.reg?.platform ?? '').join(' ');
  const ctx: Ctx = {
    maker: norm(`${device?.manufacturer ?? ''} ${device?.model ?? ''}`),
    name: norm(`${name} ${group.stem.replace(/_/g, ' ')} ${platforms}`),
    ids: norm(
      group.members.map((m) => `${m.id} ${m.st.attributes?.friendly_name ?? ''}`).join(' '),
    ),
    homelab: norm(area)
      .split(' ')
      .some((w) => HOMELAB_AREA_WORDS.includes(w)),
    brand: NETWORK_BRANDS.test(norm(device?.manufacturer)),
    roles: new Set(group.members.map((m) => m.role)),
    domains: new Set(group.members.map((m) => domainOf(m.id))),
  };
  const hit = KIND_RULES.map((rule) => ({ rule, conf: fits(rule, ctx) })).find((h) => h.conf);
  if (!hit?.conf) return undefined;
  const { rule } = hit;
  const ports = maxPortOf(group.members);
  const sized = rule.size?.(`${ctx.maker} ${ctx.name}${ports ? ` ports ${ports}` : ''}`) ?? {};
  const u = sized.u ?? rule.u;
  const noun = sized.noun ?? rule.noun;
  const face = sized.face ?? rule.face;
  const shown = [primary?.id, ...extras.map((m) => m.id)];
  return {
    key: group.key,
    name,
    ...(device?.manufacturer ? { manufacturer: device.manufacturer } : {}),
    ...(device?.model ? { model: device.model } : {}),
    ...(area ? { area } : {}),
    kind: sized.kind ?? rule.kind,
    u,
    width: sized.width ?? rule.width,
    ...(face ? { face } : {}),
    confidence: hit.conf,
    why:
      hit.conf === 'low'
        ? `${name}${area ? ` in ${area}` : ''}, maybe a ${u}U ${noun}`
        : `${name}, ${u ? `${u}U ` : ''}${noun}`,
    ...(primary ? { primary: primary.id } : {}),
    extras: extras.map((m) => m.id),
    unlinked: group.members
      .map((m) => m.id)
      .filter((id) => !shown.includes(id))
      .slice(0, MAX_UNLINKED),
    alreadyLinked: shown.some((id) => !!id && linked.has(id)),
  };
}
