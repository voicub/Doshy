// Finds the health sensors of each person, from any source: the Companion app (Apple Health, motion), Android Health Connect, and integrations such as Withings, Oura, Garmin or
// Health Auto Export. An entity belongs to a person through, best first: the registry device of the person's phone, the phone's name, the person's own name, the sensor's friendly
// name, the name of its device, or being the only person in the house. Matching is by NAME, UNIT and DEVICE_CLASS; the owner can override any choice. Pure: no I/O, no values.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  baseName,
  entityIndex,
  isReadingEntity,
  isUsable,
  normName,
  objectOf,
  parseObjectId,
  weakMetric,
  type Parsed,
} from './health-entity.utils';
import { METRIC_BY_ID } from './health-metrics.constants';
import { unitFits } from './health-units.utils';
import type {
  Confidence,
  HealthDiscovery,
  HealthOverrides,
  HealthRegistry,
  HealthStates,
  MetricId,
  MetricMatch,
  PersonHealth,
  PersonRef,
  Scope,
} from './health.model';

const SCOPE_RANK: Record<Scope, number> = {
  manual: 1,
  device: 1,
  tracker: 0.9,
  name: 0.75,
  friendly: 0.6,
  'device-name': 0.55,
  sole: 0.4,
};

const SCOPE_WORDS: Record<Scope, string> = {
  manual: 'chosen by you',
  device: 'the same device as the phone',
  tracker: "the phone's name",
  name: "the person's name",
  friendly: 'a friendly name that starts with the name',
  'device-name': 'a device named after the person',
  sole: 'the only person in this home',
};

const MAX_UNASSIGNED = 60;

/** `person.*` entities of a states list, by name: what the search starts from when the caller passes no people. */
export function peopleIn(states: HealthStates): PersonRef[] {
  return Object.keys(states)
    .filter((k) => k.startsWith('person.'))
    .map((entity) => ({
      entity,
      name: states[entity].attributes.friendly_name?.trim() || objectOf(entity).replace(/_/g, ' '),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.entity.localeCompare(b.entity));
}

/** The trackers of a person: the entity that last gave its position (`source`) and the list Home Assistant keeps (`device_trackers`). */
export function trackersOf(st: HAState | undefined): string[] {
  const a = st?.attributes;
  const list = [...(Array.isArray(a?.device_trackers) ? a.device_trackers : []), a?.source ?? ''];
  return [...new Set(list.filter((t) => /^device_tracker\.[a-z0-9_]+$/.test(t)))];
}

type Identity = { slugs: string[]; firsts: string[] };

/** The name parts a person's sensors start with. The first word only counts when nobody else shares it. */
function identityOf(p: PersonRef, everyone: readonly PersonRef[]): Identity {
  const id = p.entity.slice(p.entity.indexOf('.') + 1);
  const first = (s: string) => normName(s).split(' ')[0] ?? '';
  const shared = everyone.some((o) => o !== p && first(objectOf(o.entity)) === first(id));
  const slugs = [id, normName(p.name).replace(/ /g, '_')].filter((s) => s.length >= 3);
  const firsts = shared ? [] : [first(id), first(p.name)].filter((s) => s.length >= 3);
  return { slugs: [...new Set(slugs)], firsts: [...new Set(firsts)] };
}

/** `anna`, `anna_popescu`, `annas_iphone` (a possessive "s") all start with the person's name. */
function nameStarts(text: string, who: Identity, sep: string): boolean {
  const norm = text.replace(new RegExp(sep, 'g'), '_');
  if (who.slugs.some((s) => norm === s || norm.startsWith(`${s}_`))) return true;
  const word = norm.split('_')[0] ?? '';
  return who.firsts.some((f) => word === f || word === `${f}s`);
}

type Ctx = {
  states: HealthStates;
  deviceOf: Record<string, string>;
  deviceName: Record<string, string>;
  sole: boolean;
};

type Anchor = {
  trackerBases: string[];
  trackerRaw: string[];
  deviceIds: string[];
  trackers: string[];
  who: Identity;
};

function scopeOf(
  entity: string,
  st: HAState,
  parsed: Parsed | null,
  a: Anchor,
  c: Ctx,
): Scope | null {
  const dev = c.deviceOf[entity];
  if (dev && a.deviceIds.includes(dev)) return 'device';
  const prefix = parsed?.prefix ?? baseName(entity);
  if (a.trackerBases.includes(prefix) || a.trackerRaw.includes(prefix)) return 'tracker';
  if (prefix && nameStarts(prefix, a.who, '_')) return 'name';
  const friendly = st.attributes.friendly_name;
  if (friendly && nameStarts(normName(friendly), a.who, ' ')) return 'friendly';
  const dn = dev ? c.deviceName[dev] : undefined;
  if (dn && nameStarts(normName(dn), a.who, ' ')) return 'device-name';
  return c.sole ? 'sole' : null;
}

function confidenceOf(score: number): Confidence {
  return score >= 0.8 ? 'high' : score >= 0.55 ? 'medium' : 'low';
}

function whyOf(
  parsed: Parsed | null,
  scope: Scope,
  unit: string | undefined,
  weak: boolean,
): string {
  const how = parsed
    ? `its name ends in "${nameOf(parsed)}"`
    : weak
      ? 'its name, unit or class looks like it'
      : '';
  const u = unit ? `, unit ${unit}` : '';
  return `${how}${u}; tied to the person by ${SCOPE_WORDS[scope]}`;
}

const nameOf = (p: Parsed): string => METRIC_BY_ID[p.metric].names[p.nameIdx] ?? p.metric;

/** The match of one entity for one metric and one scope, or null when the unit says it is something else. */
function matchOf(
  entity: string,
  st: HAState,
  parsed: Parsed | null,
  scope: Scope,
): MetricMatch | null {
  const weakDef = parsed ? null : weakMetric(st);
  const def = parsed ? METRIC_BY_ID[parsed.metric] : weakDef;
  if (!def) return null;
  const unit = st.attributes.unit_of_measurement;
  const fits = unitFits(def.base, unit);
  if (!fits && !parsed) return null;
  const nameQ = parsed ? 1 - 0.02 * parsed.nameIdx : 0.45;
  const score = nameQ * (0.55 + 0.45 * SCOPE_RANK[scope]) * (fits ? 1 : 0.4);
  return {
    metric: def.id,
    entity,
    confidence: confidenceOf(score),
    score,
    scope,
    why: whyOf(parsed, scope, unit, !parsed),
    unit,
    available: isUsable(st),
  };
}

/** Best first: a reading beats a silent sensor, then the score, then the sensor whose `_2` index is the phone's, then the id. */
function compare(trackerIdx: number) {
  return (a: MetricMatch, b: MetricMatch): number => {
    const idx = (m: MetricMatch) => (entityIndex(m.entity) === trackerIdx ? 1 : 0);
    return (
      Number(b.available) - Number(a.available) ||
      b.score - a.score ||
      idx(b) - idx(a) ||
      a.entity.localeCompare(b.entity)
    );
  };
}

const manual = (metric: MetricId, entity: string, st: HAState | undefined): MetricMatch => ({
  metric,
  entity,
  confidence: 'manual',
  score: 1,
  scope: 'manual',
  why: 'Chosen by you',
  unit: st?.attributes.unit_of_measurement,
  available: isUsable(st),
});

/**
 * For each person the health metrics found, with the entity, the confidence and the reason in words. `registry` (devices and entities) makes the phone's device exact; without it the
 * phone's name is used. `overrides` are the owner's choices: an entity id wins over everything, `null` switches a metric off. The same entity is never given to two people.
 * `only` looks for just those metrics by name (the person marker asks for `activity` alone, cheaply).
 */
export function discoverHealth(
  states: HealthStates,
  registry?: HealthRegistry,
  persons?: readonly PersonRef[],
  overrides: HealthOverrides = {},
  only?: readonly MetricId[],
): HealthDiscovery {
  const people = persons ?? peopleIn(states);
  const deviceOf: Record<string, string> = {};
  const deviceName: Record<string, string> = {};
  const byDevice: Record<string, string[]> = {};
  for (const e of registry?.entities ?? [])
    if (e.deviceId) {
      deviceOf[e.id] = e.deviceId;
      (byDevice[e.deviceId] ??= []).push(e.id);
    }
  for (const d of registry?.devices ?? []) deviceName[d.id] = d.name;
  const ctx: Ctx = { states, deviceOf, deviceName, sole: people.length === 1 };

  const anchors = people.map((p): Anchor => {
    const trackers = trackersOf(states[p.entity]);
    return {
      trackers,
      trackerBases: trackers.map(baseName),
      trackerRaw: trackers.map((t) => t.slice(t.indexOf('.') + 1)),
      deviceIds: [...new Set(trackers.map((t) => deviceOf[t]).filter((d): d is string => !!d))],
      who: identityOf(p, people),
    };
  });

  const mine: MetricMatch[][] = people.map(() => []);
  const unassigned: MetricMatch[] = [];
  for (const [entity, st] of Object.entries(states)) {
    if (!isReadingEntity(entity)) continue;
    const parsed = parseObjectId(objectOf(entity));
    if (only && (!parsed || !only.includes(parsed.metric))) continue;
    const weak = parsed ? null : weakMetric(st);
    if (!parsed && !weak) continue;
    let top: Scope | null = null;
    let best = -1;
    let owner = -1;
    let tie = false;
    anchors.forEach((a, i) => {
      const scope = scopeOf(entity, st, parsed, a, ctx);
      if (!scope || (!parsed && scope === 'sole')) return;
      if (
        (parsed ? METRIC_BY_ID[parsed.metric] : weak)?.group === 'phone' &&
        (scope === 'sole' || scope === 'device-name')
      )
        return;
      const r = SCOPE_RANK[scope];
      if (r > best) [best, owner, top, tie] = [r, i, scope, false];
      else if (r === best) tie = true;
    });
    if (owner >= 0 && top && !tie) {
      const m = matchOf(entity, st, parsed, top);
      if (m) mine[owner].push(m);
    } else if (
      parsed &&
      METRIC_BY_ID[parsed.metric].group !== 'phone' &&
      unassigned.length < MAX_UNASSIGNED
    ) {
      const m = matchOf(entity, st, parsed, 'sole');
      if (m)
        unassigned.push({
          ...m,
          confidence: 'low',
          why: `${whyOf(parsed, 'sole', m.unit, false).split(';')[0]}; not tied to anybody`,
        });
    }
  }

  return {
    people: people.map((person, i): PersonHealth => {
      const a = anchors[i];
      const trackerIdx = entityIndex(a.trackers[0] ?? '');
      const candidates = mine[i].sort(compare(trackerIdx));
      const metrics: PersonHealth['metrics'] = {};
      for (const m of candidates) metrics[m.metric] ??= m;
      for (const [metric, entity] of Object.entries(overrides[person.entity] ?? {}) as [
        MetricId,
        string | null | undefined,
      ][]) {
        if (!(metric in METRIC_BY_ID)) continue;
        if (entity === null) delete metrics[metric];
        else if (typeof entity === 'string')
          metrics[metric] = manual(metric, entity, states[entity]);
      }
      const prefixes = [
        ...new Set(
          candidates
            .map((m) => parseObjectId(objectOf(m.entity))?.prefix)
            .filter((p): p is string => !!p),
        ),
      ];
      return {
        person,
        metrics,
        candidates,
        trackers: a.trackers,
        deviceIds: a.deviceIds,
        prefixes,
      };
    }),
    unassigned,
  };
}

/** Every candidate for one metric of one person, best first (the editor's list). */
export const candidatesFor = (p: PersonHealth, metric: MetricId): MetricMatch[] =>
  p.candidates.filter((m) => m.metric === metric);

/** The metrics of the table that have nothing for this person (what the empty state lists as missing). */
export const missingMetrics = (p: PersonHealth, ids: readonly MetricId[]): MetricId[] =>
  ids.filter((id) => !p.metrics[id]);
