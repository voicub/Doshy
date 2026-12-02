// The geometry of the colour wash the Rooms layer and the overheating layer draw: for every room one flat quad on the floor (Eco, Light, Balanced), or a box with a
// colour that changes from the floor to the ceiling (Detailed, Ultra). One merged buffer per level, so a level costs one draw call. Also the vertical stratification:
// warm air rises, so the top of a room is a little warmer than its floor, and where two rooms stand over each other the colours meet at the slab between them.
// Pure: typed arrays only, no three.js.
import type { Rgb } from '@/features/live/domain/heatmap-palette.utils';

export type Rect = { x: number; y: number; w: number; h: number };
export type WashRoom = {
  rects: readonly Rect[];
  /** 0-255 colour at the floor and at the ceiling (the same colour for a flat wash). */
  bottom: Rgb;
  top: Rgb;
  /** Ceiling height above the floor in metres (volume only). */
  height: number;
};
export type WashBuffers = {
  /** x, y, z per vertex (plan x to scene x, plan y to scene z). */
  positions: Float32Array;
  /** r, g, b, a per vertex, 0..1. */
  colors: Float32Array;
  index: Uint32Array;
};

/** Floor wash lies just above the floor tint, the heat map and the light pools (0.09, see src/features/live/presentation/heat-map.tsx). */
export const WASH_Y = 0.1;
/** Volume: from just above the floor to just under the ceiling. */
const VOLUME_TOP_GAP = 0.08;
/** Opacity at the floor and at the ceiling of a volume: a soft fade, never a solid block. */
const VOLUME_ALPHA: readonly [number, number] = [0.5, 0.14];

/** 0-255 sRGB to the linear 0..1 a three.js vertex colour attribute expects (the renderer converts back for the screen). */
const lin = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const to01 = (c: Rgb): [number, number, number] => [lin(c[0]), lin(c[1]), lin(c[2])];

type Quad = { p: [number, number, number][]; c: Rgb[]; a: number[] };

function floorQuad(r: Rect, c: Rgb): Quad {
  const y = WASH_Y;
  return {
    p: [
      [r.x, y, r.y],
      [r.x + r.w, y, r.y],
      [r.x + r.w, y, r.y + r.h],
      [r.x, y, r.y + r.h],
    ],
    c: [c, c, c, c],
    a: [1, 1, 1, 1],
  };
}

/** The five faces of a box (floor, ceiling and four sides) as quads, colour and opacity running from the floor to the ceiling. */
function boxQuads(r: Rect, bottom: Rgb, top: Rgb, height: number): Quad[] {
  const y0 = WASH_Y;
  const y1 = Math.max(y0 + 0.2, height - VOLUME_TOP_GAP);
  const [a0, a1] = VOLUME_ALPHA;
  const x1 = r.x + r.w;
  const z1 = r.y + r.h;
  const side = (ax: number, az: number, bx: number, bz: number): Quad => ({
    p: [
      [ax, y0, az],
      [bx, y0, bz],
      [bx, y1, bz],
      [ax, y1, az],
    ],
    c: [bottom, bottom, top, top],
    a: [a0, a0, a1, a1],
  });
  return [
    { ...floorQuad(r, bottom), a: [a0, a0, a0, a0] },
    {
      p: [
        [r.x, y1, r.y],
        [x1, y1, r.y],
        [x1, y1, z1],
        [r.x, y1, z1],
      ],
      c: [top, top, top, top],
      a: [a1, a1, a1, a1],
    },
    side(r.x, r.y, x1, r.y),
    side(x1, r.y, x1, z1),
    side(x1, z1, r.x, z1),
    side(r.x, z1, r.x, r.y),
  ];
}

/** Merged buffers for the rooms: `volume` makes boxes, otherwise flat floor quads. */
export function washGeometry(rooms: readonly WashRoom[], volume: boolean): WashBuffers {
  const quads: Quad[] = [];
  for (const room of rooms)
    for (const r of room.rects) {
      if (!(r.w > 0 && r.h > 0)) continue;
      if (volume) quads.push(...boxQuads(r, room.bottom, room.top, room.height));
      else quads.push(floorQuad(r, room.bottom));
    }
  const positions = new Float32Array(quads.length * 12);
  const colors = new Float32Array(quads.length * 16);
  const index = new Uint32Array(quads.length * 6);
  quads.forEach((q, i) => {
    for (let k = 0; k < 4; k++) {
      positions.set(q.p[k], i * 12 + k * 3);
      colors.set([...to01(q.c[k]), q.a[k]], i * 16 + k * 4);
    }
    index.set(
      [0, 1, 2, 0, 2, 3].map((n) => i * 4 + n),
      i * 6,
    );
  });
  return { positions, colors, index };
}

// ---- vertical stratification ---------------------------------------------------------------------------------------------------------------------

/** Degrees per metre the air is warmer higher up in a heated room (a typical 0.5 to 1 K per m; the lower value keeps the picture honest). */
export const STRATIFICATION_K_PER_M = 0.5;
/** A room's top or bottom colour never departs from its own reading by more than this, whatever its neighbours say. */
const MAX_SPREAD = 1.5;

export type StratRoom = {
  id: string;
  level: number;
  rects: readonly Rect[];
  /** The room's reading (degrees). */
  value: number;
  height: number;
};
export type Strat = { bottom: number; top: number };

const overlap = (a: readonly Rect[], b: readonly Rect[]): number => {
  let n = 0;
  for (const p of a)
    for (const q of b) {
      const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
      const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      if (w > 0 && h > 0) n += w * h;
    }
  return n;
};
const area = (r: readonly Rect[]) => r.reduce((s, x) => s + x.w * x.h, 0);

/**
 * Temperature at the floor and at the ceiling of every room. Alone, a room is `k * height / 2` colder at the floor and warmer at the ceiling than its reading.
 * When a room has another room above it (they share at least a third of the smaller footprint) the two meet in the middle at the slab: the ceiling of the lower
 * and the floor of the upper take the mean of the two readings. The spread is capped at 1.5 K so a cold cellar under a warm hall does not paint a rainbow.
 */
export function stratify(
  rooms: readonly StratRoom[],
  k = STRATIFICATION_K_PER_M,
): Record<string, Strat> {
  const out: Record<string, Strat> = {};
  for (const r of rooms) {
    const g = Math.min(MAX_SPREAD, (k * r.height) / 2);
    out[r.id] = { bottom: r.value - g, top: r.value + g };
  }
  for (const lo of rooms) {
    const above = rooms
      .filter((u) => u.level === lo.level + 1)
      .map((u) => ({
        u,
        share: overlap(lo.rects, u.rects) / Math.max(0.01, Math.min(area(lo.rects), area(u.rects))),
      }))
      .filter((c) => c.share >= 1 / 3)
      .sort((a, b) => b.share - a.share)[0]?.u;
    if (!above) continue;
    const slab = (lo.value + above.value) / 2;
    const clamp = (r: StratRoom, v: number) =>
      Math.min(r.value + MAX_SPREAD, Math.max(r.value - MAX_SPREAD, v));
    out[lo.id] = { ...out[lo.id], top: clamp(lo, slab) };
    out[above.id] = { ...out[above.id], bottom: clamp(above, slab) };
  }
  return out;
}
