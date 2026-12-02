// The network layer's data: which catalog kinds are network gear, the cables between them, whether a piece is online, and which clients are attached to which access point. Pure.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { LIMITS, type Infra, type NetLink, type SurveySample, type WifiBand } from './infra.model';
import { setInfra } from './infra.utils';

export type NetRole = { label: string; ap: boolean; kind: 'router' | 'ap' | 'switch' | 'rack' };
const ROLES: Record<string, NetRole> = {
  ap_router: { label: 'Router', ap: true, kind: 'router' },
  ap_router_mesh: { label: 'Mesh node', ap: true, kind: 'ap' },
  ut_wifi_ap: { label: 'Access point', ap: true, kind: 'ap' },
  ut_net_switch: { label: 'Network switch', ap: false, kind: 'switch' },
  lv_network_cabinet: { label: 'Network cabinet', ap: false, kind: 'rack' },
};
export const netRole = (kind: string): NetRole | undefined =>
  Object.hasOwn(ROLES, kind) ? ROLES[kind] : undefined;
export const networkItems = (plan: Pick<Plan, 'items'>): Item[] =>
  plan.items.filter((i) => netRole(i.kind));

type Holder = Pick<Plan, 'items'> & { infra?: Infra };
const linksOf = (plan: Pick<Plan, 'infra'>): NetLink[] => plan.infra?.network?.links ?? [];
export const surveyOf = (plan: Pick<Plan, 'infra'>): SurveySample[] =>
  plan.infra?.network?.survey ?? [];

const write = <P extends Holder>(
  plan: P,
  patch: { links?: NetLink[]; survey?: SurveySample[] },
): P => {
  const net = { ...plan.infra?.network, ...patch };
  return setInfra(plan, { ...plan.infra, network: net });
};

const key = (a: string, b: string) => [a, b].sort().join('|');

/** Cable two network pieces together. Both must exist and be network gear; one cable per pair; a repeat only changes its kind. */
export function addLink<P extends Holder>(plan: P, link: NetLink): P {
  const ok = (id: string) => plan.items.some((i) => i.id === id && netRole(i.kind));
  if (link.a === link.b || !ok(link.a) || !ok(link.b)) return plan;
  const list = linksOf(plan);
  const k = key(link.a, link.b);
  if (!list.some((l) => key(l.a, l.b) === k) && list.length >= LIMITS.links) return plan;
  return write(plan, { links: [...list.filter((l) => key(l.a, l.b) !== k), link] });
}

export function removeLink<P extends Holder>(plan: P, a: string, b: string): P {
  return write(plan, { links: linksOf(plan).filter((l) => key(l.a, l.b) !== key(a, b)) });
}

/** The cables that still join two pieces that exist. */
export const liveLinks = (plan: Holder): NetLink[] =>
  linksOf(plan).filter(
    (l) => plan.items.some((i) => i.id === l.a) && plan.items.some((i) => i.id === l.b),
  );

export function newSampleId(plan: Pick<Plan, 'infra'>, random: () => number = Math.random): string {
  const taken = new Set(surveyOf(plan).map((s) => s.id));
  for (;;) {
    const id = `s-${Math.floor(random() * 0xffffff).toString(36)}`;
    if (!taken.has(id)) return id;
  }
}

/** Record a measured signal. A full list or an invalid reading leaves the plan as it was. */
export function addSample<P extends Holder>(plan: P, s: SurveySample): P {
  const list = surveyOf(plan);
  const dup = list.some((x) => x.id === s.id);
  if (dup || list.length >= LIMITS.samples) return plan;
  const next = write(plan, { survey: [...list, s] });
  return surveyOf(next).length === list.length + 1 ? next : plan;
}

export const removeSample = <P extends Holder>(plan: P, id: string): P =>
  write(plan, { survey: surveyOf(plan).filter((s) => s.id !== id) });

export const clearSurvey = <P extends Holder>(plan: P, band?: WifiBand): P =>
  write(plan, { survey: band ? surveyOf(plan).filter((s) => s.band !== band) : [] });

// ---- state -------------------------------------------------------------------------------------------------------------------------------------------

export type Online = 'online' | 'offline' | 'unknown';

/** Is this piece up? A device_tracker (home), a connectivity or ping binary_sensor (on), a switch or sensor that reads at all. Unavailable or missing is unknown, never "offline". */
export function onlineOf(entity: string | undefined, states: Record<string, HAState>): Online {
  const st = entity ? states[entity] : undefined;
  if (!st || st.state === 'unavailable' || st.state === 'unknown') return 'unknown';
  const d = domainOf(st.entity_id);
  if (d === 'device_tracker')
    return st.state === 'home' ? 'online' : st.state === 'not_home' ? 'offline' : 'unknown';
  if (d === 'binary_sensor' || d === 'switch')
    return st.state === 'on' ? 'online' : st.state === 'off' ? 'offline' : 'unknown';
  return 'online'; // a sensor that reports a value is alive
}

export type Client = { entity: string; name: string };

const norm = (s: string | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Clients attached to an access point, from device_tracker entities that say where they are connected: UniFi and OpenWrt-style trackers carry `ap_mac`, others `connected_to`.
 * An AP is matched by its own entity's `mac` attribute or by its name. Integrations that expose no such attribute give no list (the panel says so).
 */
export function clientsOf(ap: Item, states: Record<string, HAState>): Client[] | undefined {
  const own = ap.entity ? states[ap.entity] : undefined;
  const mac = norm(own?.attributes.mac);
  const names = [norm(own?.attributes.friendly_name), norm(ap.entity?.split('.')[1])].filter(
    Boolean,
  );
  let exposes = false;
  const out: Client[] = [];
  for (const st of Object.values(states)) {
    if (domainOf(st.entity_id) !== 'device_tracker' || st.entity_id === ap.entity) continue;
    const a = st.attributes;
    if (a.ap_mac === undefined && a.connected_to === undefined) continue;
    exposes = true;
    if (st.state !== 'home') continue;
    const hit =
      (mac && norm(a.ap_mac) === mac) ||
      (a.connected_to !== undefined && names.includes(norm(a.connected_to)));
    if (hit) out.push({ entity: st.entity_id, name: a.friendly_name ?? st.entity_id });
  }
  return exposes ? out.sort((x, y) => x.name.localeCompare(y.name)) : undefined;
}
