// Heat leaking out through open windows and doors. Pure: no React, no store, no clock.
//
// Model (single-sided ventilation through each open opening, a standard textbook estimate, good to a factor of about 2):
//   per opening   Q = Cd * A / 3 * sqrt(g * H * dT / Tmean) + 0.025 * A * wind      [m3/s]
//   Cd = 0.6 (discharge coefficient), A = openFraction * width * height [m2], H = opening height [m],
//   g = 9.81 m/s2, dT = max(0, tIn - tOut) [K], Tmean = (tIn + tOut) / 2 in kelvin, wind in m/s.
//   The first term is buoyancy (warm air leaves at the top, cold comes in at the bottom), the second is wind.
//   flow  = sum of Q over the open openings * ventScale (a user calibration factor).
//   Cap: the air change rate ach = flow * 3600 / volume never exceeds MAX_ACH = 20 per hour; a tiny room cannot be
//   exchanged faster than that, so the flow is cut down to MAX_ACH * volume / 3600.
//   watts = 1200 * flow * dT   (1200 J per m3 and K is the volumetric heat capacity of air).
// Assumptions: no heat is counted when it is not warmer inside than outside (dT <= 0) or when the volume is unknown;
// the incoming air is taken at the outdoor temperature; nothing is recovered by the room's walls or furniture; and
// the result is an estimate shown as such. `openFraction` (how wide it is open, default 0.5), `windMs` (default 2)
// and `ventScale` (default 1) come from the plan's thermal settings.
// Energy over a range: the instantaneous watts are held and summed over steps at every change of an opening or a
// temperature plus a 5 minute grid; Wh = watts * step hours; only steps with tIn > tOut contribute.
import { servedOnLevel } from '@/features/thermal/domain/opening-room.utils';
import { roomRects } from '@/features/daylight/domain/daylight-run.utils';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { DEFAULT_LEAK } from '@/features/thermal/domain/thermal.model';
import { onIntervals, type Interval, type Series } from '@/features/live/domain/stats.utils';
import { overlapMs, unionIntervals, valueAt } from '@/features/thermal/domain/series-math.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import type { ResolvedThermal } from '@/features/thermal/domain/thermal.model';

export const MAX_ACH = 20;
const CD = 0.6;
const G = 9.81;
const WIND_COEF = 0.025;
const AIR_J_PER_M3K = 1200;
const GRID_MS = 5 * 60_000;
const MAX_ARROW_M = 2.5;

export type LeakOpening = {
  openingId: string;
  roomId: string;
  entity: string;
  type: 'window' | 'door';
  width: number;
  height: number;
  x: number;
  y: number;
  level?: string;
};

/** Exterior openings with a contact sensor or cover entity, tied to the first (root) room they serve. */
export function leakOpenings(plan: Plan): LeakOpening[] {
  const out: LeakOpening[] = [];
  for (const o of plan.openings) {
    if (!o.entity) continue;
    const { rooms, exterior } = servedOnLevel(plan, o);
    const wall = plan.walls.find((w) => w.id === o.wallId);
    if (!exterior || !rooms[0] || !wall) continue;
    out.push({
      openingId: o.id,
      roomId: rooms[0].id,
      entity: o.entity,
      type: o.type,
      width: o.width,
      height: o.height,
      x: wall.a.x + (wall.b.x - wall.a.x) * o.t,
      y: wall.a.y + (wall.b.y - wall.a.y) * o.t,
      level: o.level,
    });
  }
  return out;
}

const OPEN: Record<string, true> = {
  on: true,
  open: true,
  opening: true,
  tilted: true,
  tilt: true,
};
/** Open for heat loss: like isOpenState (devices) plus a tilted window. */
export const isLeakOpen = (state: string | undefined): boolean =>
  state !== undefined && OPEN[state.toLowerCase()] === true;

export type LeakInput = {
  tIn: number;
  tOut: number;
  volume: number;
  openings: { area: number; height: number }[];
  windMs?: number;
  openFraction?: number;
  ventScale?: number;
};

const ZERO = { flow: 0, ach: 0, watts: 0 };

/** Air flow (m3/s), air changes per hour and heat power (W) through the open openings. See the header for the formulas. */
export function leakPower(input: LeakInput): { flow: number; ach: number; watts: number } {
  const dT = Math.max(0, input.tIn - input.tOut);
  if (dT <= 0 || !input.openings.length || !(input.volume > 0)) return ZERO;
  const frac = input.openFraction ?? DEFAULT_LEAK.openFraction;
  const wind = input.windMs ?? DEFAULT_LEAK.windMs;
  const tMean = (input.tIn + input.tOut) / 2 + 273.15;
  let flow = 0;
  for (const o of input.openings) {
    const a = frac * o.area;
    flow += ((CD * a) / 3) * Math.sqrt((G * o.height * dT) / tMean) + WIND_COEF * a * wind;
  }
  flow = Math.min(
    flow * (input.ventScale ?? DEFAULT_LEAK.ventScale),
    (MAX_ACH * input.volume) / 3600,
  );
  return { flow, ach: (flow * 3600) / input.volume, watts: AIR_J_PER_M3K * flow * dT };
}

/** Room volume in m3: floor area of the room and its alcoves (>= 0.5 m2) times the level height. */
export function roomVolume(plan: Plan, room: Room): number {
  const area = roomRects(plan.rooms, room).reduce((s, r) => s + r.w * r.h, 0);
  const id = levelIdOf(plan, room);
  return area * (plan.levels?.find((l) => l.id === id)?.height ?? WALL_H);
}

export type LeakRoom = {
  roomId: string;
  roomName: string;
  watts: number;
  ach: number;
  openings: LeakOpening[];
  heating: boolean;
};

const byRoom = (list: LeakOpening[]): Record<string, LeakOpening[]> => {
  const out: Record<string, LeakOpening[]> = {};
  for (const o of list) (out[o.roomId] ??= []).push(o);
  return out;
};

const areaOf = (o: LeakOpening) => ({ area: o.width * o.height, height: o.height });
const settingsOf = (s: ResolvedThermal) => ({
  windMs: s.leak.windMs,
  openFraction: s.leak.openFraction,
  ventScale: s.leak.ventScale,
});

/** Right now: the open leak openings grouped by room, with the room's indoor temperature. Rooms without one, or no outdoor temperature, are skipped. */
export function leakNow(
  plan: Plan,
  states: Record<string, HAState>,
  ctx: {
    tOutOf: () => number | undefined;
    tInOf: (roomId: string) => number | undefined;
    roomHeating: (roomId: string) => boolean;
    settings: ResolvedThermal;
  },
): LeakRoom[] {
  const tOut = ctx.tOutOf();
  if (tOut === undefined) return [];
  const open = leakOpenings(plan).filter((o) => isLeakOpen(states[o.entity]?.state));
  const out: LeakRoom[] = [];
  for (const [roomId, list] of Object.entries(byRoom(open))) {
    const room = plan.rooms.find((r) => r.id === roomId);
    const tIn = ctx.tInOf(roomId);
    if (!room || tIn === undefined) continue;
    const p = leakPower({
      tIn,
      tOut,
      volume: roomVolume(plan, room),
      openings: list.map(areaOf),
      ...settingsOf(ctx.settings),
    });
    out.push({
      roomId,
      roomName: room.name,
      watts: p.watts,
      ach: p.ach,
      openings: list,
      heating: ctx.roomHeating(roomId),
    });
  }
  return out.sort((a, b) => b.watts - a.watts);
}

export type LeakHistory = {
  rooms: {
    roomId: string;
    kwh: number;
    openMs: number;
    peakWatts: number;
    events: { start: number; end: number; kwh: number }[];
  }[];
  totalKwh: number;
  cost?: number;
};

/** Sorted unique step boundaries in [from, to]: ends, the 5 minute grid, and every given time inside. */
function breakpoints(from: number, to: number, extra: number[]): number[] {
  const set = new Set<number>([from, to]);
  for (let t = Math.ceil(from / GRID_MS) * GRID_MS; t < to; t += GRID_MS) set.add(t);
  for (const t of extra) if (t > from && t < to) set.add(t);
  return [...set].sort((a, b) => a - b);
}

const openIntervals = (s: Series | undefined, from: number, to: number): Interval[] =>
  s?.kind === 'state' ? onIntervals(s.changes, from, to, isLeakOpen) : [];

const changeTimes = (s: Series | undefined): number[] =>
  !s ? [] : s.kind === 'num' ? s.t : s.changes.map((c) => c.t);

const covers = (iv: readonly Interval[], t: number) => iv.some((i) => t >= i.start && t < i.end);

/** Energy lost through the open openings between `from` and `to`, from the history series. See the header for the method. */
export function leakOverRange(args: {
  plan: Plan;
  from: number;
  to: number;
  series: Record<string, Series | undefined>;
  tInEntity: (roomId: string) => string | undefined;
  tOutEntity?: string;
  fallbackTOut?: number;
  settings: ResolvedThermal;
}): LeakHistory {
  const { plan, from, to, series, settings } = args;
  const outSeries = args.tOutEntity ? series[args.tOutEntity] : undefined;
  const rooms: LeakHistory['rooms'] = [];
  for (const [roomId, list] of Object.entries(byRoom(leakOpenings(plan)))) {
    const room = plan.rooms.find((r) => r.id === roomId);
    const inEntity = args.tInEntity(roomId);
    const inSeries = inEntity ? series[inEntity] : undefined;
    const perOpening = list.map((o) => ({ o, iv: openIntervals(series[o.entity], from, to) }));
    const union = unionIntervals(perOpening.map((p) => p.iv));
    if (!room || !union.length) continue;
    const volume = roomVolume(plan, room);
    const times = breakpoints(from, to, [
      ...union.flatMap((i) => [i.start, i.end]),
      ...changeTimes(inSeries),
      ...changeTimes(outSeries),
    ]);
    const events = union.map((i) => ({ start: i.start, end: i.end, kwh: 0 }));
    let peakWatts = 0;
    for (let k = 0; k + 1 < times.length; k++) {
      const a = times[k];
      const ev = events.find((e) => a >= e.start && a < e.end);
      const tIn = valueAt(inSeries, a);
      const tOut = valueAt(outSeries, a) ?? args.fallbackTOut;
      if (!ev || tIn === undefined || tOut === undefined) continue;
      const open = perOpening.filter((p) => covers(p.iv, a)).map((p) => areaOf(p.o));
      const { watts } = leakPower({ tIn, tOut, volume, openings: open, ...settingsOf(settings) });
      ev.kwh += (watts * (times[k + 1] - a)) / 3.6e9;
      peakWatts = Math.max(peakWatts, watts);
    }
    const kwh = events.reduce((s, e) => s + e.kwh, 0);
    rooms.push({ roomId, kwh, openMs: overlapMs(union, from, to), peakWatts, events });
  }
  rooms.sort((a, b) => b.kwh - a.kwh);
  const totalKwh = rooms.reduce((s, r) => s + r.kwh, 0);
  const price = settings.leak.pricePerKwh;
  return { rooms, totalKwh, ...(price !== undefined ? { cost: totalKwh * price } : {}) };
}

export type DraftArrow = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  watts: number;
  roomId: string;
};

/** Illustration only: from each open opening toward the room centre, longer for a bigger loss (sqrt scale, capped, never past the centre). */
export function draftArrows(plan: Plan, leaks: LeakRoom[]): DraftArrow[] {
  const out: DraftArrow[] = [];
  for (const l of leaks) {
    const room = plan.rooms.find((r) => r.id === l.roomId);
    if (!room) continue;
    const cx = room.x + room.w / 2;
    const cy = room.y + room.h / 2;
    for (const o of l.openings) {
      const dx = cx - o.x;
      const dy = cy - o.y;
      const dist = Math.hypot(dx, dy);
      const len = Math.min(MAX_ARROW_M, 0.3 + 0.04 * Math.sqrt(l.watts), dist);
      const k = dist > 0 ? len / dist : 0;
      out.push({
        from: { x: o.x, y: o.y },
        to: { x: o.x + dx * k, y: o.y + dy * k },
        watts: l.watts,
        roomId: l.roomId,
      });
    }
  }
  return out;
}

function openLabel(openings: LeakOpening[]): string {
  const plural = openings.length > 1 ? 's' : '';
  const win = openings.some((o) => o.type === 'window');
  const door = openings.some((o) => o.type === 'door');
  if (win && door) return 'window and door open';
  return `${win ? 'window' : 'door'}${plural} open`;
}

/** One plain sentence: "Living room: window open, about 2.1 kW of heat is leaving (estimated)." */
export function leakSentence(l: LeakRoom): string {
  const power = l.watts >= 1000 ? `${(l.watts / 1000).toFixed(1)} kW` : `${Math.round(l.watts)} W`;
  const heat = l.heating ? ' while the heating is on' : '';
  return `${l.roomName}: ${openLabel(l.openings)}, about ${power} of heat is leaving${heat} (estimated).`;
}
