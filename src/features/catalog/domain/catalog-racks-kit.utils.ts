// Builder of the rack kinds of catalog-racks.utils.ts: floor cabinets, open 4 post and 2 post frames, wall enclosures and 10 inch mini racks.
// Only the static carcass is made of parts (posts, rails with U markers, plinth, top, side panels); the doors are drawn by the rack's 3D rig from `Def.rack.doors` so they can swing.
// Item frame: footprint centre is the origin, front is +z, y is the height above the floor, metres. Equipment faceplates sit at z = rack.front.
import type { Def, Part } from './catalog.utils';
import { b, BLACK_METAL, cy, PLASTIC } from './parts-kit.utils';
import {
  MINI_RAIL_M,
  RAIL_OPENING_M,
  U_M,
  type RackFrame,
  type RackSpec,
} from '@/features/racks/domain/rack.model';

const FRAME = '#25272b';
const RAIL = '#1a1c1f';
const PANEL = '#2d3034';
const MARK = '#c9ccd1';
const RAIL_W = 0.02;
const RAIL_T = 0.012;
/** A gear faceplate is this thick: the rail's front face sits right behind it. */
const PLATE_T = 0.003;
/** A tick on the rails every this many U, counted from U1. */
const MARK_EVERY = 3;

export type RackRow = {
  label: string;
  tags?: string;
  frame: RackFrame;
  u: number;
  w: number;
  d: number;
  base: number;
  top: number;
  maxKg: number;
  doors?: RackSpec['doors'];
};

/** Where the front rail plane is and how deep the rails are apart, by frame (metres from the cabinet's outer front and back). */
function depthOf(frame: RackFrame, d: number): { front: number; depth: number } {
  switch (frame) {
    case 'cabinet': // 3 cm door and a hand of clearance in front, the rear door and cable space behind
      return { front: d / 2 - 0.05, depth: d - 0.13 };
    case 'open4':
      return { front: d / 2 - 0.03, depth: d - 0.06 };
    case 'open2': // equipment hangs off the flange of the two posts: this is how far its body may reach back
      return { front: d / 2 - 0.04, depth: 0.5 };
    case 'wall': // glass door in front, the wall behind
      return { front: d / 2 - 0.045, depth: d - 0.09 };
    case 'mini':
      return { front: d / 2 - 0.02, depth: d - 0.06 };
  }
}

/** One mounting rail: a tall slim box, `railH` high from the bottom of U1. */
const rail = (x: number, z: number, y0: number, railH: number): Part =>
  b(x, y0 + railH / 2, z, RAIL_W, railH, RAIL_T, RAIL, { ...BLACK_METAL, bevel: 0.001 });

/** U ticks on the outer, uncovered 1 cm of a front rail: a pale mark at the bottom of every third U (trims). */
function ticks(x: number, z: number, y0: number, u: number): Part[] {
  const out: Part[] = [];
  for (let n = 0; n < u; n += MARK_EVERY)
    out.push(b(x, y0 + n * U_M + 0.002, z, 0.008, 0.0015, 0.0006, MARK, { detail: 1, bevel: 0 }));
  return out;
}

/** Four rails (two in front, two behind), the front pair carrying the U ticks; an open 2 post frame has the front pair only. */
function rails(r: RackRow, front: number, depth: number): Part[] {
  const rx = r.frame === 'mini' ? MINI_RAIL_M / 2 : RAIL_OPENING_M / 2;
  const railH = r.u * U_M;
  const zf = front - PLATE_T - RAIL_T / 2;
  const zr = front - depth + PLATE_T + RAIL_T / 2;
  const sides = [-rx, rx];
  const tickZ = front - PLATE_T + 0.0003;
  return [
    ...sides.map((x) => rail(x, zf, r.base, railH)),
    ...(r.frame === 'open2' ? [] : sides.map((x) => rail(x, zr, r.base, railH))),
    ...sides.flatMap((x) => ticks(x + Math.sign(x) * 0.005, tickZ, r.base, r.u)),
  ];
}

const sidePanels = (r: RackRow, y0: number, bodyH: number, zc: number, len: number): Part[] =>
  [-1, 1].map((s) =>
    b(s * (r.w / 2 - 0.006), y0 + bodyH / 2, zc, 0.012, bodyH, len, PANEL, {
      m: true,
      tex: 'paint',
      rough: 0.6,
    }),
  );

/** Floor cabinet: plinth with casters, four corner posts, a top with fan cut-outs, removable side panels. The doors are the rig's. */
function cabinet(r: RackRow): Part[] {
  const h = r.base + r.u * U_M + r.top;
  const bodyH = h - r.base - r.top;
  const px = r.w / 2 - 0.02;
  const pz = r.d / 2 - 0.02;
  const posts = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) =>
      b(sx * px, r.base + bodyH / 2, sz * pz, 0.04, bodyH, 0.04, FRAME, BLACK_METAL),
    ),
  );
  const casters = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) =>
      cy(sx * (px - 0.02), 0.03, sz * (pz - 0.02), 0.06, 0.06, '#101113', {
        ...PLASTIC,
        detail: 1,
      }),
    ),
  );
  return [
    b(0, (r.base - 0.02) / 2, 0, r.w - 0.04, r.base - 0.02, r.d - 0.04, '#121315', {
      tex: 'paint',
      rough: 0.8,
    }),
    ...casters,
    b(0, r.base - 0.01, 0, r.w, 0.02, r.d, FRAME, BLACK_METAL),
    ...posts,
    b(0, h - r.top / 2, 0, r.w, r.top, r.d, FRAME, BLACK_METAL),
    ...[-1, 1].map((s) =>
      cy(0, h - 0.0009, s * r.d * 0.25, 0.12, 0.0018, '#0a0a0b', { detail: 1 }),
    ),
    ...(r.doors?.sides ? sidePanels(r, r.base, bodyH, 0, r.d - 0.04) : []),
  ];
}

/** Open 4 post frame: the rails are the posts, tied by a foot frame and a top frame. */
function open4(r: RackRow, front: number): Part[] {
  const h = r.base + r.u * U_M + r.top;
  const x = r.w / 2 - 0.02;
  const bars = (y: number, t: number) => [
    ...[-1, 1].map((s) => b(s * x, y, 0, 0.04, t, r.d, FRAME, BLACK_METAL)),
    b(0, y, front - 0.02, r.w - 0.08, t, 0.04, FRAME, BLACK_METAL),
    b(0, y, -r.d / 2 + 0.04, r.w - 0.08, t, 0.04, FRAME, BLACK_METAL),
  ];
  return [...bars(r.base / 2, r.base), ...bars(h - r.top / 2, r.top)];
}

/** Open 2 post frame: two posts on a pair of floor arms, a bar across the top. */
function open2(r: RackRow, front: number): Part[] {
  const h = r.base + r.u * U_M + r.top;
  const x = RAIL_OPENING_M / 2;
  return [
    ...[-1, 1].map((s) => b(s * x, r.base / 2, 0, 0.05, r.base, r.d, FRAME, BLACK_METAL)),
    b(0, h - r.top / 2, front - PLATE_T - RAIL_T / 2, r.w, r.top, 0.04, FRAME, BLACK_METAL),
  ];
}

/** Wall enclosure: closed box (back plate, bottom and top, side panels); the swing-out glass front is the rig's. */
function wall(r: RackRow): Part[] {
  const h = r.base + r.u * U_M + r.top;
  const bodyH = h - r.base - r.top;
  return [
    b(0, r.base / 2, 0, r.w, r.base, r.d, FRAME, BLACK_METAL),
    b(0, h - r.top / 2, 0, r.w, r.top, r.d, FRAME, BLACK_METAL),
    b(0, h / 2, -r.d / 2 + 0.01, r.w - 0.02, h - 0.02, 0.02, '#111214', {
      tex: 'paint',
      rough: 0.8,
    }),
    ...sidePanels(r, r.base, bodyH, -0.02, r.d - 0.04),
  ];
}

/** 10 inch mini rack: a thin base and top plate on short posts, open on all sides. */
function mini(r: RackRow): Part[] {
  const h = r.base + r.u * U_M + r.top;
  return [
    b(0, r.base / 2, 0, r.w, r.base, r.d, FRAME, BLACK_METAL),
    b(0, h - r.top / 2, 0, r.w, r.top, r.d, FRAME, BLACK_METAL),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        cy(sx * (r.w / 2 - 0.015), 0.006, sz * (r.d / 2 - 0.02), 0.02, 0.012, '#101113', {
          ...PLASTIC,
          detail: 1,
        }),
      ),
    ),
  ];
}

/** A rack kind: sized as base + u * U_M + top, with the rails opening a true 19 inch (or 10 inch) face. */
export function rackDef(r: RackRow): Def {
  const h = r.base + r.u * U_M + r.top;
  const { front, depth } = depthOf(r.frame, r.d);
  const carcass =
    r.frame === 'cabinet'
      ? cabinet(r)
      : r.frame === 'open4'
        ? open4(r, front)
        : r.frame === 'open2'
          ? open2(r, front)
          : r.frame === 'wall'
            ? wall(r)
            : mini(r);
  const rack: RackSpec = {
    u: r.u,
    width: r.frame === 'mini' ? '10' : '19',
    frame: r.frame,
    base: r.base,
    top: r.top,
    depth,
    front,
    ...(r.doors ? { doors: r.doors } : {}),
    maxKg: r.maxKg,
  };
  return {
    label: r.label,
    brand: 'Generic',
    cat: 'Rack',
    w: r.w,
    d: r.d,
    h,
    solid: true,
    tags: r.tags,
    parts: [...rails(r, front, depth), ...carcass],
    rack,
  };
}
