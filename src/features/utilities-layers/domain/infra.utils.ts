// Reads `plan.infra` from untrusted JSON (storage, the server, a file) into something safe, and the one place the edits write it back. Pure.
import { isRecord } from '@/core/utils/guards.utils';
import {
  AMPS_RANGE,
  DBM_RANGE,
  LIMITS,
  type Circuit,
  type Infra,
  type NetLink,
  type NetworkData,
  type SurveySample,
  type WifiBand,
} from './infra.model';

const ID = /^[A-Za-z0-9_-]{1,60}$/;
const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const BANDS: readonly WifiBand[] = ['2.4', '5', '6'];
const LINK_KINDS = ['ethernet', 'powerline', 'fibre'] as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

function idList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids = [...new Set(raw.filter((v): v is string => typeof v === 'string' && ID.test(v)))];
  return ids.length ? ids.slice(0, LIMITS.refs) : undefined;
}

export function circuitOf(raw: unknown): Circuit | undefined {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !ID.test(raw.id)) return undefined;
  const name = text(raw.name, LIMITS.name) || 'Circuit';
  const amps =
    typeof raw.amps === 'number' && Number.isFinite(raw.amps)
      ? clamp(Math.round(raw.amps), AMPS_RANGE.min, AMPS_RANGE.max)
      : undefined;
  const items = idList(raw.items);
  const rooms = idList(raw.rooms);
  return {
    id: raw.id,
    name,
    ...(amps ? { amps } : {}),
    ...(typeof raw.entity === 'string' && ENTITY.test(raw.entity) ? { entity: raw.entity } : {}),
    ...(typeof raw.panel === 'string' && ID.test(raw.panel) ? { panel: raw.panel } : {}),
    ...(typeof raw.color === 'string' && COLOR.test(raw.color) ? { color: raw.color } : {}),
    ...(items ? { items } : {}),
    ...(rooms ? { rooms } : {}),
  };
}

function circuitsOf(raw: unknown): Circuit[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: Circuit[] = [];
  for (const r of raw) {
    const c = circuitOf(r);
    if (!c || seen.has(c.id) || out.length >= LIMITS.circuits) continue;
    seen.add(c.id);
    out.push(c);
  }
  // an item or a room is on one circuit: the first one that names it keeps it
  const taken = { items: new Set<string>(), rooms: new Set<string>() };
  const clean = out.map((c) => {
    const items = c.items?.filter((i) => !taken.items.has(i));
    const rooms = c.rooms?.filter((i) => !taken.rooms.has(i));
    items?.forEach((i) => taken.items.add(i));
    rooms?.forEach((i) => taken.rooms.add(i));
    const { items: _i, rooms: _r, ...rest } = c;
    return { ...rest, ...(items?.length ? { items } : {}), ...(rooms?.length ? { rooms } : {}) };
  });
  return clean.length ? clean : undefined;
}

function linkOf(raw: unknown): NetLink | undefined {
  if (!isRecord(raw)) return undefined;
  const { a, b, kind } = raw;
  if (typeof a !== 'string' || typeof b !== 'string' || !ID.test(a) || !ID.test(b) || a === b)
    return undefined;
  const k = LINK_KINDS.find((x) => x === kind);
  return { a, b, ...(k ? { kind: k } : {}) };
}

export function sampleOf(raw: unknown): SurveySample | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, x, y, level, band, dbm } = raw;
  const b = BANDS.find((v) => v === band);
  if (
    typeof id !== 'string' ||
    !ID.test(id) ||
    !b ||
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof dbm !== 'number' ||
    !Number.isFinite(x + y + dbm) ||
    Math.abs(x) > LIMITS.coord ||
    Math.abs(y) > LIMITS.coord
  )
    return undefined;
  return {
    id,
    x: round(x),
    y: round(y),
    band: b,
    dbm: clamp(Math.round(dbm), DBM_RANGE.min, DBM_RANGE.max),
    ...(typeof level === 'string' && ID.test(level) ? { level } : {}),
  };
}

function networkOf(raw: unknown): NetworkData | undefined {
  if (!isRecord(raw)) return undefined;
  const seen = new Set<string>();
  const links: NetLink[] = [];
  if (Array.isArray(raw.links))
    for (const r of raw.links) {
      const l = linkOf(r);
      const key = l && [l.a, l.b].sort().join('|');
      if (!l || !key || seen.has(key) || links.length >= LIMITS.links) continue;
      seen.add(key);
      links.push(l);
    }
  const ids = new Set<string>();
  const survey: SurveySample[] = [];
  if (Array.isArray(raw.survey))
    for (const r of raw.survey) {
      const s = sampleOf(r);
      if (!s || ids.has(s.id) || survey.length >= LIMITS.samples) continue;
      ids.add(s.id);
      survey.push(s);
    }
  return links.length || survey.length
    ? { ...(links.length ? { links } : {}), ...(survey.length ? { survey } : {}) }
    : undefined;
}

/** `plan.infra` from untrusted JSON; undefined when nothing is left. */
export function sanitizeInfra(raw: unknown): Infra | undefined {
  if (!isRecord(raw)) return undefined;
  const circuits = circuitsOf(raw.circuits);
  const network = networkOf(raw.network);
  return circuits || network
    ? { ...(circuits ? { circuits } : {}), ...(network ? { network } : {}) }
    : undefined;
}

/** A plan loaded from anywhere gets a valid `infra`. The same object when it already is; a plan without stays without. */
export function withInfra<P extends { infra?: Infra }>(plan: P): P {
  if (plan.infra === undefined) return plan;
  const clean = sanitizeInfra(plan.infra);
  if (JSON.stringify(clean) === JSON.stringify(plan.infra)) return plan;
  const { infra: _dropped, ...rest } = plan;
  return (clean ? { ...rest, infra: clean } : rest) as P;
}

/** The plan with `infra` replaced (removed when it is empty). The same plan back when nothing changed. */
export function setInfra<P extends { infra?: Infra }>(plan: P, infra: Infra | undefined): P {
  const clean = sanitizeInfra(infra);
  if (JSON.stringify(clean) === JSON.stringify(plan.infra)) return plan;
  const { infra: _old, ...rest } = plan;
  return (clean ? { ...rest, infra: clean } : rest) as P;
}
