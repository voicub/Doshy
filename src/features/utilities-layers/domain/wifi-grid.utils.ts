// The coverage picture: the model sampled on a grid inside the rooms of one level (for the heat map wash), and the dead-zone report per room. Pure.
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import type { WifiBand } from './infra.model';
import {
  accessPoints,
  bestAt,
  makeCtx,
  NO_CAL,
  type Ap,
  type Cal,
  type Ctx,
} from './wifi-model.utils';

/** What a signal is good for, dBm thresholds (the usual rule of thumb for phones and laptops). */
export const QUALITY = [
  { min: -55, id: 'excellent', label: 'Excellent', note: 'Everything works, video calls and 4K.' },
  { min: -65, id: 'good', label: 'Good', note: 'Streaming and calls are fine.' },
  { min: -72, id: 'fair', label: 'Fair', note: 'Browsing works; video may stutter.' },
  { min: -80, id: 'weak', label: 'Weak', note: 'Slow and drops out.' },
  { min: -Infinity, id: 'dead', label: 'Dead zone', note: 'Hardly usable.' },
] as const;
export type Quality = (typeof QUALITY)[number]['id'];
export const qualityOf = (dbm: number): Quality => QUALITY.find((q) => dbm >= q.min)?.id ?? 'dead';
export const WEAK_DBM = -72;
export const DEAD_DBM = -80;

/** Colour of a signal for the wash: red (dead) through amber to green (excellent). A data colour, so literal. */
const RAMP: [number, [number, number, number]][] = [
  [-90, [214, 40, 40]],
  [-80, [255, 99, 52]],
  [-72, [255, 176, 46]],
  [-65, [210, 210, 60]],
  [-55, [79, 209, 106]],
  [-45, [39, 224, 190]],
];
export function dbmColor(dbm: number): [number, number, number] {
  if (dbm <= RAMP[0][0]) return RAMP[0][1];
  for (let i = 1; i < RAMP.length; i++) {
    const [d1, c1] = RAMP[i];
    if (dbm <= d1) {
      const [d0, c0] = RAMP[i - 1];
      const f = (dbm - d0) / (d1 - d0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [
        number,
        number,
        number,
      ];
    }
  }
  return RAMP[RAMP.length - 1][1];
}

export type Grid = {
  level: string;
  band: WifiBand;
  x0: number;
  y0: number;
  cell: number;
  nx: number;
  ny: number;
  /** dBm per cell, NaN outside every room. */
  dbm: Float32Array;
  /** Index into the access point list of the strongest AP per cell, -1 outside. */
  ap: Int16Array;
  aps: Ap[];
};

const roomsOn = (plan: Plan, level: string): Room[] =>
  plan.rooms.filter((r) => levelIdOf(plan, r) === level);

/** Cell size that keeps the grid under `maxCells` (a Pi gets a coarse grid) but never finer than 0.25 m. */
export function cellFor(w: number, h: number, maxCells: number): number {
  return Math.max(0.25, Math.sqrt((w * h) / Math.max(1, maxCells)));
}

export function wifiGrid(
  plan: Plan,
  band: WifiBand,
  level: string,
  opts: { maxCells: number; cal?: Cal; ctx?: Ctx; aps?: Ap[] },
): Grid | undefined {
  const rooms = roomsOn(plan, level);
  const aps = opts.aps ?? accessPoints(plan);
  if (!rooms.length || !aps.length) return undefined;
  const x0 = Math.min(...rooms.map((r) => r.x)),
    y0 = Math.min(...rooms.map((r) => r.y));
  const x1 = Math.max(...rooms.map((r) => r.x + r.w)),
    y1 = Math.max(...rooms.map((r) => r.y + r.h));
  const cell = cellFor(x1 - x0, y1 - y0, opts.maxCells);
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)),
    ny = Math.max(1, Math.ceil((y1 - y0) / cell));
  const ctx = opts.ctx ?? makeCtx(plan, band);
  const cal = opts.cal ?? NO_CAL;
  const dbm = new Float32Array(nx * ny).fill(NaN);
  const best = new Int16Array(nx * ny).fill(-1);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * cell,
        y = y0 + (j + 0.5) * cell;
      if (!rooms.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) continue;
      const b = bestAt(ctx, aps, x, y, level, cal);
      if (!b) continue;
      dbm[j * nx + i] = b.dbm;
      best[j * nx + i] = b.ap;
    }
  return { level, band, x0, y0, cell, nx, ny, dbm, ap: best, aps };
}

export type RoomCoverage = {
  room: string;
  name: string;
  /** Weakest cell, mean, and the share of the room under -72 and under -80 dBm. */
  min: number;
  mean: number;
  weakShare: number;
  deadShare: number;
  quality: Quality;
};

/** Per room: how bad the worst corner is and how much of the room is weak. A room too small for a cell is judged at its centre. */
export function coverageReport(plan: Plan, grid: Grid, cal: Cal = NO_CAL): RoomCoverage[] {
  const ctx = makeCtx(plan, grid.band);
  return roomsOn(plan, grid.level)
    .map((r) => {
      const vals: number[] = [];
      const i0 = Math.max(0, Math.floor((r.x - grid.x0) / grid.cell)),
        i1 = Math.min(grid.nx - 1, Math.floor((r.x + r.w - grid.x0) / grid.cell));
      const j0 = Math.max(0, Math.floor((r.y - grid.y0) / grid.cell)),
        j1 = Math.min(grid.ny - 1, Math.floor((r.y + r.h - grid.y0) / grid.cell));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = grid.x0 + (i + 0.5) * grid.cell,
            y = grid.y0 + (j + 0.5) * grid.cell;
          const v = grid.dbm[j * grid.nx + i];
          if (!Number.isNaN(v) && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)
            vals.push(v);
        }
      if (!vals.length) {
        const b = bestAt(ctx, grid.aps, r.x + r.w / 2, r.y + r.h / 2, grid.level, cal);
        if (b) vals.push(b.dbm);
      }
      if (!vals.length) return undefined;
      const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
      const min = Math.min(...vals);
      return {
        room: r.id,
        name: r.name,
        min: Math.round(min),
        mean: Math.round(mean),
        weakShare: vals.filter((v) => v < WEAK_DBM).length / vals.length,
        deadShare: vals.filter((v) => v < DEAD_DBM).length / vals.length,
        quality: qualityOf(mean),
      };
    })
    .filter((r): r is RoomCoverage => !!r)
    .sort((a, b) => b.weakShare - a.weakShare || a.mean - b.mean);
}

/** Rooms where more than a quarter of the floor is weak: the dead-zone list. */
export const deadZones = <T extends RoomCoverage>(report: readonly T[]): T[] =>
  report.filter((r) => r.weakShare > 0.25);
