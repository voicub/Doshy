// The door of a rack can be linked to a contact sensor (a binary sensor, or any open/closed entity). This is the model behind it: the state, the angle the 3D door swings to,
// the words on the label, how long it has been open, the 24 hour strip, the Twin health alert and the sensor Doshy suggests. Pure; the clock comes in as `now`.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { spanText, type States } from './rack-reading.utils';

export type DoorState = 'open' | 'closed' | 'unknown';
export type DoorReading = { state: DoorState; /** ms epoch of the last change */ since?: number };

const MIN_MS = 60_000;
const HOUR_MS = 60 * MIN_MS;

/** `opening` counts as open and `closing` as closed: the door is already moving. Anything else (unavailable, unknown, missing) is unknown. */
export function doorKind(raw: string | undefined): DoorState {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'on' || s === 'open' || s === 'opening') return 'open';
  if (s === 'off' || s === 'closed' || s === 'closing') return 'closed';
  return 'unknown';
}

/** The device classes of a contact sensor that can be a rack door: the picker lists these first, every other binary sensor sits behind "Show all". */
export const DOOR_CONTACT_CLASSES: readonly string[] = ['door', 'window', 'opening', 'garage_door'];

/** A binary sensor whose device class says it watches something opening (door, window, opening, garage door). */
export const isDoorContact = (st: HAState): boolean =>
  domainOf(st.entity_id) === 'binary_sensor' &&
  DOOR_CONTACT_CLASSES.includes(String(st.attributes.device_class ?? ''));

/** The door contact's state and when it last changed. A missing entity or a state of unavailable is `unknown`. */
export function doorStateOf(entityId: string | undefined, states: States): DoorReading {
  const st: HAState | undefined = entityId ? states[entityId] : undefined;
  if (!st) return { state: 'unknown' };
  const t = st.last_changed ? Date.parse(st.last_changed) : NaN;
  return { state: doorKind(st.state), ...(Number.isFinite(t) ? { since: t } : {}) };
}

/**
 * The label under the door toggle. `sensor` is undefined when no sensor is linked. The view toggle only previews: with a sensor
 * that says closed the label still says the door is open in the view.
 */
export function doorLabel(sensor: DoorState | undefined, viewOpen: boolean): string {
  if (sensor === 'open') return 'Door open (sensor)';
  if (viewOpen) return 'Door open (view)';
  if (sensor === 'unknown') return 'Door unknown';
  return 'Door closed';
}

export type DoorAngle = { angle: number; source: 'sensor' | 'view' | 'none' };

/**
 * The angle the 3D door is drawn at. A sensor that says open opens it fully; a sensor that says closed (or nothing) keeps it shut and only the view toggle previews it open.
 * With no sensor linked the view toggle drives it. `source` says who decided: the sensor, the view toggle, or nobody (shut, nothing linked).
 */
export function doorAngle(
  sensor: DoorState | undefined,
  viewOpen: boolean,
  maxDeg: number,
): DoorAngle {
  const max = Number.isFinite(maxDeg) ? Math.max(0, maxDeg) : 0;
  if (sensor === 'open') return { angle: max, source: 'sensor' };
  if (viewOpen) return { angle: max, source: 'view' };
  return { angle: 0, source: sensor ? 'sensor' : 'none' };
}

/** "open for 12 min" / "closed for 3 h"; undefined when the state or its time is not known. */
export function doorSince(
  entityId: string | undefined,
  states: States,
  now: number,
): string | undefined {
  const { state, since } = doorStateOf(entityId, states);
  if (state === 'unknown' || since === undefined || now < since) return undefined;
  return `${state} for ${spanText(now - since)}`;
}

/** True when the door has been open for at least `minutes` (the Twin health finding). A non-positive or missing limit never fires. */
export function doorOpenTooLong(
  entityId: string | undefined,
  states: States,
  now: number,
  minutes: number | undefined,
): boolean {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) return false;
  const { state, since } = doorStateOf(entityId, states);
  return state === 'open' && since !== undefined && now - since >= minutes * MIN_MS;
}

/** One state change as Home Assistant's history layer returns it (`StateSeries.changes` in src/features/live/domain/stats.utils.ts). */
export type DoorSample = { t: number; s: string };
export type DoorCell = { open: boolean; unknown: boolean };
export type DoorStrip = { cells: DoorCell[]; openMinutes: number };

/**
 * The last `hoursBack` hours as `buckets` cells, oldest first. A cell is `open` when the door was open for any part of it, and `unknown` when it was mostly unknown
 * (no sensor reading yet, or unavailable) and never open. The state before the window comes from the last sample at or before its start; before the very first sample it is unknown.
 */
export function doorHistoryStrip(
  samples: readonly DoorSample[],
  nowMs: number,
  hoursBack = 24,
  buckets = 48,
): DoorStrip {
  const count = Math.max(1, Math.floor(buckets));
  const span = Math.max(1, hoursBack) * HOUR_MS;
  const start = nowMs - span;
  const width = span / count;
  const ordered = samples
    .filter((p) => Number.isFinite(p.t) && p.t <= nowMs)
    .sort((a, b) => a.t - b.t);

  // the step function as segments [from, to) clipped to the window
  const segs: { from: number; to: number; state: DoorState }[] = [];
  let cursor = start;
  let state: DoorState = 'unknown';
  for (const p of ordered) {
    if (p.t <= start) {
      state = doorKind(p.s);
      continue;
    }
    segs.push({ from: cursor, to: p.t, state });
    cursor = p.t;
    state = doorKind(p.s);
  }
  segs.push({ from: cursor, to: nowMs, state });

  const openMs = new Array<number>(count).fill(0);
  const unknownMs = new Array<number>(count).fill(0);
  for (const seg of segs) {
    if (seg.state === 'closed') continue;
    const into = seg.state === 'open' ? openMs : unknownMs;
    const first = Math.max(0, Math.floor((seg.from - start) / width));
    const last = Math.min(count - 1, Math.floor((seg.to - 1 - start) / width));
    for (let b = first; b <= last; b++) {
      const lo = Math.max(seg.from, start + b * width);
      const hi = Math.min(seg.to, start + (b + 1) * width);
      if (hi > lo) into[b] += hi - lo;
    }
  }
  const cells = openMs.map((o, b) => ({
    open: o > 0,
    unknown: o === 0 && unknownMs[b] > width / 2,
  }));
  const total = openMs.reduce((a, b) => a + b, 0);
  return { cells, openMinutes: Math.round(total / MIN_MS) };
}

/** A candidate sensor for the suggestion: what the registry or the states list knows of an entity. */
export type DoorCandidate = {
  entity_id: string;
  name?: string;
  area?: string;
  device_class?: string;
};
export type DoorSuggestion = { entity_id: string; score: number };

/** How much each kind of contact is worth as a rack door; a plain window sensor is the weakest. */
const CLASS_SCORE: Readonly<Record<string, number>> = {
  door: 20,
  opening: 18,
  garage_door: 10,
  window: 8,
};
/** Phrases (words joined by a space) that name a rack's door, best first. The rack's own label is worth the most and is added at run time. */
export const DOOR_PHRASES: readonly { phrase: string; score: number }[] = [
  { phrase: 'rack door', score: 50 },
  { phrase: 'server cabinet door', score: 45 },
  { phrase: 'cabinet door', score: 40 },
  { phrase: 'homelab door', score: 40 },
  { phrase: 'server room door', score: 30 },
  { phrase: 'rack', score: 20 },
  { phrase: 'cabinet', score: 12 },
  { phrase: 'homelab', score: 12 },
  { phrase: 'server room', score: 20 },
];
const LABEL_SCORE = 40;
const AREA_SCORE = 15;
const COVER_SCORE = 6;

const norm = (s: string | undefined): string =>
  ` ${(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/**
 * The best door contact for a rack, or null. An opening sensor (`door`, `opening`, `window`) or a cover counts when its name, id or area mentions a rack door
 * ("rack door", "server cabinet door", "homelab door", "server room door") or the rack's own label; a sensor that says nothing of the kind (the front door) is never offered.
 */
export function suggestDoorSensor(
  rack: { name?: string; area?: string },
  entities: readonly DoorCandidate[],
): DoorSuggestion | null {
  const label = norm(rack.name);
  const rackArea = norm(rack.area);
  let best: DoorSuggestion | null = null;
  for (const e of entities) {
    const domain = domainOf(e.entity_id);
    const cls = (e.device_class ?? '').toLowerCase();
    const base =
      domain === 'binary_sensor' ? CLASS_SCORE[cls] : domain === 'cover' ? COVER_SCORE : undefined;
    if (base === undefined) continue;
    const text = norm(`${e.name ?? ''} ${e.entity_id.slice(domain.length + 1)}`);
    const area = norm(e.area);
    let hit = 0;
    for (const { phrase, score } of DOOR_PHRASES)
      if (text.includes(` ${phrase} `) || area.includes(` ${phrase} `)) hit = Math.max(hit, score);
    if (label.trim().length >= 3 && text.includes(label)) hit = Math.max(hit, LABEL_SCORE);
    if (!hit) continue;
    const sameArea = rackArea.trim() !== '' && area === rackArea ? AREA_SCORE : 0;
    const score = base + hit + sameArea;
    if (!best || score > best.score || (score === best.score && e.entity_id < best.entity_id))
      best = { entity_id: e.entity_id, score };
  }
  return best;
}
