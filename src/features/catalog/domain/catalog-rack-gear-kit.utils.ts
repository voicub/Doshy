// Builders shared by the rack equipment files (catalog-rack-gear-*.utils.ts): the shell (faceplate with ears, chassis behind it), port strips, drive bays, vents, labels and
// the dark housing under every status LED (positions come from src/features/racks/domain/rack-leds.utils.ts, so the 3D rig's glowing quad always sits on a real part).
// Item frame: footprint centre is the origin, y from 0 (bottom of the box) to h, faceplate at z = +d/2, chassis behind it. Metres.
import type { Def, Part } from './catalog.utils';
import { b, BLACK_METAL, type Opt } from './parts-kit.utils';
import {
  bayCells,
  ledsOf,
  portCells,
  PORT_H,
  PORT_PITCH,
  PORT_W,
  type GearLed,
} from '@/features/racks/domain/rack-leds.utils';
import {
  MINI_RAIL_M,
  RAIL_OPENING_M,
  U_GAP_M,
  U_M,
  type GearSpec,
} from '@/features/racks/domain/rack.model';

export const PLATE_T = 0.003;
export const HALF_W = RAIL_OPENING_M / 2;
const WIDTH_M = { '19': RAIL_OPENING_M, '10': MINI_RAIL_M, half: HALF_W } as const;
export const FACE = '#5a5f67';
export const CHASSIS = '#3e4147';
export const DARK = '#0e0f11';
export const PALE = '#d8dade';
const LED_BASE = '#0c0c0e';
/** Groups of at least this many LEDs in one row share one dark strip instead of one housing each. */
const STRIP_FROM = 4;
const PORTS_PER_BANK = 12;

/** Size of the plate: the rest of the builders place things from its centre. */
export type Ctx = { w: number; h: number; d: number };

export type GearRow = {
  label: string;
  tags: string;
  gear: GearSpec;
  /** Depth in metres (a vertical PDU ignores it). */
  d: number;
  /** A vertical PDU's length. */
  len?: number;
  face?: string;
  /** `full` = faceplate and chassis box (default), `plate` = faceplate only (a shelf draws its own tray), `none` = the row draws everything. */
  shell?: 'full' | 'plate' | 'none';
  parts?: (c: Ctx) => Part[];
};

/** A flat detail on the faceplate: `x`, `y` from the plate's centre, standing `t` m proud of it. */
export const on = (
  c: Ctx,
  x: number,
  y: number,
  sx: number,
  sy: number,
  col: string,
  o?: Opt,
  t = 0.0016,
): Part => b(x, c.h / 2 + y, c.d / 2 + t / 2, sx, sy, t, col, { bevel: 0, ...o });

/** A grille: one dark box (trims) with `n` pale slots (small details). */
export function vent(c: Ctx, x: number, y: number, sx: number, sy: number, n = 0): Part[] {
  const slots = Array.from({ length: n }, (_, i) =>
    on(
      c,
      x - sx / 2 + ((i + 0.5) * sx) / n,
      y,
      (sx / n) * 0.35,
      sy * 0.7,
      '#3d4046',
      { detail: 2 },
      0.0022,
    ),
  );
  return [on(c, x, y, sx, sy, DARK, { detail: 1 }, 0.0012), ...slots];
}

/** A paper label strip. */
export const label = (c: Ctx, x: number, y: number, sx = 0.03): Part =>
  on(c, x, y, sx, 0.006, PALE, { detail: 2 }, 0.0006);

/** Ports of a switch, router or patch panel: a dark cage strip per bank of 12 (trims) and the openings (small details, in pairs above 24 ports to keep the part count down). */
export function ports(c: Ctx, n: number, cage = '#17181b', hole = '#3a3d44'): Part[] {
  const cells = portCells(n, c.w, c.h);
  const pair = n > 24;
  const out: Part[] = [];
  const rows = [...new Set(cells.map((p) => p.y))];
  for (const y of rows) {
    const row = cells.filter((p) => p.y === y);
    for (let i = 0; i < row.length; i += PORTS_PER_BANK) {
      const bank = row.slice(i, i + PORTS_PER_BANK);
      const x0 = bank[0].x - PORT_W / 2 - 0.0015;
      const x1 = bank[bank.length - 1].x + PORT_W / 2 + 0.0015;
      out.push(on(c, (x0 + x1) / 2, y, x1 - x0, PORT_H + 0.002, cage, { detail: 1 }, 0.0008));
    }
    const step = pair ? 2 : 1;
    for (let i = 0; i < row.length; i += step) {
      const g = row.slice(i, i + step);
      const x = (g[0].x + g[g.length - 1].x) / 2;
      out.push(
        on(c, x, y, g.length * PORT_PITCH - 0.0025, PORT_H - 0.003, hole, { detail: 2 }, 0.0014),
      );
    }
  }
  return out;
}

/** Drive bays of a NAS or a server on the left of the plate: one slot per bay (trims), a pale latch each when there are few (small details). */
export function bays(c: Ctx, drives: number): Part[] {
  const { cells, cw, ch } = bayCells(drives, c.w, c.h);
  return cells.flatMap((p) => [
    on(c, p.x, p.y, cw - 0.003, ch - 0.003, '#1b1c1f', { detail: 1 }, 0.0012),
    ...(drives <= 12
      ? [on(c, p.x - cw / 2 + 0.01, p.y, 0.006, ch - 0.01, '#5b5f67', { detail: 2 }, 0.002)]
      : []),
  ]);
}

/** The dark housing under each LED: one box per LED, or one strip for a row of four or more. */
export function housings(c: Ctx, leds: GearLed[]): Part[] {
  const rows = new Map<string, GearLed[]>();
  for (const l of leds) {
    const k = `${l.kind}:${l.p[1].toFixed(4)}`;
    rows.set(k, [...(rows.get(k) ?? []), l]);
  }
  return [...rows.values()].flatMap((row) => {
    const groups = row.length >= STRIP_FROM ? [row] : row.map((l) => [l]);
    return groups.map((g) => {
      const xs = g.map((l) => l.p[0]);
      const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
      const [lw, lh] = g[0].s;
      return b(
        (x0 + x1) / 2,
        g[0].p[1],
        c.d / 2 + 0.00015,
        x1 - x0 + lw + 0.0015,
        lh + 0.0012,
        0.0003,
        LED_BASE,
        { detail: 2, bevel: 0 },
      );
    });
  });
}

/** An equipment kind: `w` by the row width, `h = u * U_M - U_GAP_M`, shell + the row's own parts + the LED housings. */
export function gearDef(r: GearRow): Def {
  const vertical = r.gear.u === 0;
  const w = vertical ? 0.05 : WIDTH_M[r.gear.width];
  const d = vertical ? 0.05 : r.d;
  const h = vertical ? (r.len ?? 1.2) : r.gear.u * U_M - U_GAP_M;
  const c: Ctx = { w, h, d };
  const shell = r.shell ?? 'full';
  const inset = r.gear.width === '19' ? 0.04 : 0.03;
  const plate = b(0, h / 2, d / 2 - PLATE_T / 2, w, h, PLATE_T, r.face ?? FACE, BLACK_METAL);
  const chassis = b(0, h / 2, -PLATE_T / 2, w - inset, h - 0.004, d - PLATE_T, CHASSIS, {
    tex: 'metal',
    rough: 0.6,
  });
  const ears =
    vertical || r.gear.width === 'half'
      ? []
      : [-1, 1].map((s) =>
          on(c, s * (w / 2 - 0.006), 0, 0.004, 0.004, DARK, { detail: 2 }, 0.0004),
        );
  return {
    label: r.label,
    brand: 'Generic',
    cat: 'Rack',
    w,
    d,
    h,
    tags: r.tags,
    parts: [
      ...(shell === 'none' ? [] : [plate]),
      ...(shell === 'full' ? [chassis] : []),
      ...(shell === 'none' ? [] : ears),
      ...(r.parts?.(c) ?? []),
      ...housings(c, ledsOf(r.gear, w, h, d)),
    ],
    gear: r.gear,
  };
}

/** The tray of a shelf: a flat plate behind the faceplate with two low side lips, optionally with dark vent slots across it (trims). It holds a loose item (a mini PC, a modem). */
export function tray(c: Ctx, vented = false): Part[] {
  const len = c.d - PLATE_T;
  const zc = -PLATE_T / 2;
  return [
    b(0, 0.0015, zc, c.w - 0.03, 0.003, len, CHASSIS, BLACK_METAL),
    ...[-1, 1].map((s) =>
      b(s * (c.w / 2 - 0.017), 0.007, zc, 0.003, 0.01, len, CHASSIS, BLACK_METAL),
    ),
    ...(vented
      ? Array.from({ length: 6 }, (_, i) =>
          b(-0.1 + i * 0.04, 0.0032, zc, 0.03, 0.0004, len * 0.7, DARK, { detail: 1, bevel: 0 }),
        )
      : []),
  ];
}
