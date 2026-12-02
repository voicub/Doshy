// Occupancy, step two: one confidence per room. Every sensor reading is turned into a belief that somebody is there (its weight), and the beliefs are combined with a
// noisy OR: confidence = 1 - product of (1 - weight). A sensor that reads "on" gives its full weight; one that went "off" gives that weight times 0.5 to the power of
// (minutes since / half-life), which is how a quiet room keeps its figure for a while (a PIR cannot see a person sitting still, a radar can). The numbers are the knob a
// real house needs; `hold` scales every half-life (settings: short, normal, long). Pure; documented in docs/occupancy.md.
import { OCCUPIED_AT, type Evidence, type RoomOccupancy } from './occupancy.model';
import type { RoomSignals, Signal, SignalKind } from './occupancy-signals.utils';

/** What each kind of sensor makes us believe while it says "somebody" (weight) and how fast that fades once it stops (half-life, seconds). */
export const MODEL: Record<SignalKind, { weight: number; halfLifeS: number }> = {
  target: { weight: 0.97, halfLifeS: 8 }, // a radar sees a body at a position: near certain, gone with it
  presence: { weight: 0.95, halfLifeS: 15 }, // mmWave / occupancy sensor: sees still people, drops out for a moment now and then
  motion: { weight: 0.8, halfLifeS: 120 }, // PIR: only sees movement, so somebody who sits still is missed for minutes
  door: { weight: 0.2, halfLifeS: 45 }, // a door that moved a moment ago: somebody passed, nothing more
};

/** "just now", "40 s", "3 min", "2 h": a duration in words (no "ago": the caller adds what fits). */
export function span(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 10) return 'a moment';
  if (s < 90) return `${s} s`;
  if (s < 90 * 60) return `${Math.round(s / 60)} min`;
  return `${Math.round(s / 3600)} h`;
}

/** The belief one signal gives right now, after its decay. */
export function weightOf(s: Signal, now: number, hold: number): number {
  const m = MODEL[s.kind];
  if (s.on) return m.weight;
  const ageS = Math.max(0, (now - s.at) / 1000);
  return m.weight * 0.5 ** (ageS / (m.halfLifeS * hold));
}

function textOf(s: Signal, now: number): string {
  const age = span(now - s.at);
  switch (s.kind) {
    case 'target':
      return `${s.name} sees ${s.count === 1 ? 'one person' : `${s.count} people`} here`;
    case 'door':
      return `${s.name} ${s.open ? 'opened' : 'closed'} ${age} ago`;
    case 'motion':
      return s.on ? `${s.name} sees movement` : `${s.name} saw movement ${age} ago`;
    case 'presence':
      return s.on ? `${s.name} has been on for ${age}` : `${s.name} went off ${age} ago`;
  }
}

const MIN_WEIGHT = 0.02;
const MAX_EVIDENCE = 6;

/** The fused answer for one room. `count` is the most people any sensor suggests, and at least one once the room counts as occupied. */
export function fuseRoom(
  roomId: string,
  r: RoomSignals | undefined,
  now: number,
  hold: number,
): RoomOccupancy {
  if (!r) return { roomId, confidence: 0, count: 0, evidence: [], targets: [] };
  const evidence: Evidence[] = [];
  let none = 1;
  let lastSeen: number | undefined;
  for (const s of r.signals) {
    const weight = weightOf(s, now, hold);
    if (weight < MIN_WEIGHT) continue;
    none *= 1 - weight;
    if (s.kind !== 'door') lastSeen = Math.max(lastSeen ?? 0, s.on ? now : s.at);
    evidence.push({ text: textOf(s, now), entity: s.entity, weight, since: s.at });
  }
  const confidence = 1 - none;
  evidence.sort((a, b) => b.weight - a.weight);
  const seen = r.signals.reduce((n, s) => (s.kind === 'target' ? n + (s.count ?? 0) : n), 0);
  const count = Math.max(r.targets.length, seen, r.reported, confidence >= OCCUPIED_AT ? 1 : 0);
  return {
    roomId,
    confidence,
    count: confidence >= OCCUPIED_AT ? count : 0,
    evidence: evidence.slice(0, MAX_EVIDENCE),
    targets: r.targets,
    anchor: r.anchor,
    lastSeen,
  };
}
