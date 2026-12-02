// The Wi-Fi model: signal strength (RSSI, dBm) at a point from the access points on the plan.
//
//   RSSI = tx - PL0(band) - 10 n log10(d) - k * (walls crossed) - floors crossed + offset
//
// PL0 is the free-space loss at 1 m (20 log10 f[MHz] - 27.55). `n` is the distance exponent (2 = free space; indoors with the walls counted separately 2.2 is a fair start),
// `k` scales the wall table, `offset` shifts everything (antenna gain, a phone that reads low). n, k and offset are what a signal survey fits (wifi-survey.utils.ts).
// Honest limits: walls are straight lines from the plan with one attenuation per material, doors and windows replace the wall where the line passes through them,
// furniture, people, reflections and the AP's antenna pattern are ignored, and a ray that touches a wall end counts it once. Good for "where is it weak", not for a site report. Pure.
import { elevationOf, levelIdOf, sortedLevels } from '@/features/plans/domain/levels.utils';
import type { Plan, WallStyle } from '@/features/plans/domain/plan.model';
import type { WifiBand } from './infra.model';
import { netRole } from './network.utils';

export const BANDS: readonly WifiBand[] = ['2.4', '5', '6'];
export const BAND_LABEL: Record<WifiBand, string> = {
  '2.4': '2.4 GHz',
  '5': '5 GHz',
  '6': '6 GHz',
};
const MHZ: Record<WifiBand, number> = { '2.4': 2437, '5': 5200, '6': 6000 };
export const DEFAULT_TX = 20; // dBm EIRP, a typical home router or ceiling AP
export const DEFAULT_N = 2.2;
const RX_HEIGHT = 1; // a phone in the hand, metres above the floor
/** One concrete slab between two levels, dB per band. */
export const FLOOR_DB: Record<WifiBand, number> = { '2.4': 13, '5': 17, '6': 19 };

export type Cal = { offset: number; n: number; k: number };
export const NO_CAL: Cal = { offset: 0, n: DEFAULT_N, k: 1 };

/** dB lost per crossing, [2.4, 5, 6 GHz]. Typical published figures for residential building materials; the survey scales them with `k`. */
type Db = readonly [number, number, number];
const PLASTER: Db = [3, 4, 5];
const BRICK: Db = [6, 8, 10];
const CONCRETE: Db = [12, 16, 19];
const STONE: Db = [10, 14, 17];
const WOOD: Db = [3, 4, 5];
const GLASS: Db = [2, 3, 4];
const LIGHT: Db = [1, 1, 2];
const WALL_DB: Partial<Record<WallStyle, Db>> = {
  plaster: PLASTER,
  paint: PLASTER,
  stripes: PLASTER,
  metro: [4, 5, 6],
  brick: BRICK,
  redbrick: BRICK,
  whitebrick: BRICK,
  concrete: CONCRETE,
  wall_block: CONCRETE,
  stone: STONE,
  wall_stone: STONE,
  wall_brick_low: BRICK,
  woodv: WOOD,
  woodh: WOOD,
  batten: WOOD,
  glass: GLASS,
  fence_glass: GLASS,
  hedge: [2, 3, 4],
};
const DOOR_DB: Db = [3, 4, 5];
const WINDOW_DB: Db = [2, 3, 4];
const bandIx = (b: WifiBand) => BANDS.indexOf(b);

export const wallDb = (style: WallStyle, band: WifiBand): number =>
  (WALL_DB[style] ?? (style.startsWith('fence_') ? LIGHT : PLASTER))[bandIx(band)];

export const freeSpaceLoss1m = (band: WifiBand): number => 20 * Math.log10(MHZ[band]) - 27.55;

export type Ap = {
  id: string;
  label: string;
  kind: string;
  entity?: string;
  x: number;
  y: number;
  level: string;
  /** Antenna height above the ground, metres. */
  z: number;
  tx: number;
};

/** The access points of a plan: routers, mesh nodes and ceiling APs. `params.txDbm` overrides the transmit power. */
export function accessPoints(plan: Plan): Ap[] {
  const out: Ap[] = [];
  for (const i of plan.items) {
    const role = netRole(i.kind);
    if (!role?.ap) continue;
    const level = levelIdOf(plan, i);
    const tx = i.params?.txDbm;
    out.push({
      id: i.id,
      label: role.label,
      kind: i.kind,
      ...(i.entity ? { entity: i.entity } : {}),
      x: i.x,
      y: i.y,
      level,
      z: elevationOf(plan, level) + (i.elev ?? 0) + i.h,
      tx:
        typeof tx === 'number' && Number.isFinite(tx) ? Math.min(36, Math.max(0, tx)) : DEFAULT_TX,
    });
  }
  return out;
}

type Seg = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  db: number;
  gaps: { t0: number; t1: number; db: number }[];
};

/** What a level's walls cost on one band: the wall with its openings as intervals along it. */
export type Walls = Seg[];

export function wallsOf(plan: Plan, level: string, band: WifiBand): Walls {
  const bi = bandIx(band);
  return plan.walls
    .filter((w) => levelIdOf(plan, w) === level)
    .map((w) => {
      const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
      const gaps = plan.openings
        .filter((o) => o.wallId === w.id)
        .map((o) => ({
          t0: o.t - o.width / 2 / len,
          t1: o.t + o.width / 2 / len,
          db: (o.type === 'door' ? DOOR_DB : WINDOW_DB)[bi],
        }));
      return { ax: w.a.x, ay: w.a.y, bx: w.b.x, by: w.b.y, db: wallDb(w.style, band), gaps };
    });
}

/** Total wall loss on the straight line from (x0,y0) to (x1,y1): each crossed wall once, an opening in the way replaces the wall. */
export function wallLoss(walls: Walls, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0,
    dy = y1 - y0;
  let loss = 0;
  for (const w of walls) {
    const ex = w.bx - w.ax,
      ey = w.by - w.ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue; // parallel
    const s = ((w.ax - x0) * ey - (w.ay - y0) * ex) / den; // along the ray
    const t = ((w.ax - x0) * dy - (w.ay - y0) * dx) / den; // along the wall
    if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
    const gap = w.gaps.find((g) => t >= g.t0 && t <= g.t1);
    loss += gap ? gap.db : w.db;
  }
  return loss;
}

/** The pieces the model needs for one band, built once per plan or band change. */
export type Ctx = {
  band: WifiBand;
  walls: Map<string, Walls>;
  /** Level id to its index from the bottom: the number of slabs between two levels is the difference. */
  order: Map<string, number>;
  elev: Map<string, number>;
};

export function makeCtx(plan: Plan, band: WifiBand): Ctx {
  const levels = sortedLevels(plan);
  return {
    band,
    walls: new Map(levels.map((l) => [l.id, wallsOf(plan, l.id, band)])),
    order: new Map(levels.map((l, i) => [l.id, i])),
    elev: new Map(levels.map((l) => [l.id, l.elevation])),
  };
}

/** The terms of the model for one access point and one spot: distance, wall loss (unscaled) and floor loss. The survey fit reads these. */
export function terms(ctx: Ctx, ap: Ap, x: number, y: number, level: string) {
  const rz = (ctx.elev.get(level) ?? 0) + RX_HEIGHT;
  const d = Math.max(1, Math.hypot(x - ap.x, y - ap.y, rz - ap.z));
  const slabs = Math.abs((ctx.order.get(level) ?? 0) - (ctx.order.get(ap.level) ?? 0));
  return {
    d,
    walls: wallLoss(ctx.walls.get(level) ?? [], ap.x, ap.y, x, y),
    floors: slabs * FLOOR_DB[ctx.band],
  };
}

/** Signal in dBm at a spot from one access point. */
export function rssiFrom(
  ctx: Ctx,
  ap: Ap,
  x: number,
  y: number,
  level: string,
  cal: Cal = NO_CAL,
): number {
  const t = terms(ctx, ap, x, y, level);
  return (
    ap.tx -
    freeSpaceLoss1m(ctx.band) -
    10 * cal.n * Math.log10(t.d) -
    cal.k * t.walls -
    t.floors +
    cal.offset
  );
}

/** The strongest access point at a spot: its index in `aps` and the signal. None when there are no access points. */
export function bestAt(
  ctx: Ctx,
  aps: readonly Ap[],
  x: number,
  y: number,
  level: string,
  cal: Cal = NO_CAL,
) {
  let ix = -1;
  let dbm = -Infinity;
  aps.forEach((ap, i) => {
    const v = rssiFrom(ctx, ap, x, y, level, cal);
    if (v > dbm) {
      dbm = v;
      ix = i;
    }
  });
  return ix < 0 ? undefined : { ap: ix, dbm };
}
