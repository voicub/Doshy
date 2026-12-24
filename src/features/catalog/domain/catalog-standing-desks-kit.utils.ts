// Builder of the height adjustable (sit-stand) desks of catalog-standing-desks.utils.ts: telescoping legs, desktop, rails, crossbar, motors, keypad, cable tray.
// Every part is drawn with the desktop at its LOWEST height (`lift.lo`); a part with `rise` follows the desktop up by `rise` times the extra height (Part.rise).
// Coordinates are metres local to the footprint centre, front +z, y = part centre above the floor.
import type { Def, Part } from './catalog.utils';
import { b, BLACK_METAL, cy, GLOSS, MATT, PLASTIC, RUBBER, STEEL, WOOD } from './parts-kit.utils';

export type DeskShape = 'rect' | 'l-right' | 'l-left';

export type DeskSpec = {
  label: string;
  brand: 'IKEA' | 'Generic';
  tags: string;
  /** Footprint of the whole desktop. */
  w: number;
  d: number;
  /** L shapes: depth of the long arm and width of the return that runs towards the front along one side. */
  arm?: { depth: number; width: number };
  shape?: DeskShape;
  /** Lowest and highest desktop height. */
  lo: number;
  hi: number;
  /** Leg stages: an outer tube plus one (2) or two (3) sliding tubes. */
  stages: 2 | 3;
  /** One motor in the middle of the crossbar, or one in each leg. */
  motors: 1 | 2;
  top: string;
  frame: string;
  /** Distance of the legs from the centre line, for a top that rests on pedestals at its ends (default: 12 cm in from each end). */
  legX?: number;
  /** Distance of the keypad from the centre line (default: 26 cm in from the end). */
  padX?: number;
};

/** Desktop thickness. */
export const TOP_T = 0.025;
const BRACKET_T = 0.015; // the plate under the desktop each leg's inner tube is fixed to
const FOOT_H = 0.05; // the foot bar the outer tube stands on
const TUBES = [0.07, 0.062, 0.054]; // square section of the outer, middle and inner tube (each slides inside the one before)
/** How far a sliding tube stays inside the one it slides out of, at full height (m). Two stage legs are short, so they get less. */
const OVERLAP: Record<2 | 3, number> = { 2: 0.04, 3: 0.07 };
const KEYPAD = { w: 0.13, h: 0.032, d: 0.06 };
const BRACKET_COL = '#6e7279';
const KEY_GREY = '#9ea2a8';

/** The sliding tubes of one leg, outer to inner, as heights above the floor at the lowest pose (the tests check each stays inside the one below it at full height). */
export function legTubes(spec: Pick<DeskSpec, 'lo' | 'hi' | 'stages'>) {
  const under = spec.lo - TOP_T; // underside of the desktop
  const outerTop = under - BRACKET_T;
  const sliders = spec.stages - 1;
  const len = (spec.hi - spec.lo) / sliders + OVERLAP[spec.stages];
  return Array.from({ length: sliders }, (_, i) => {
    const top = i === sliders - 1 ? under - BRACKET_T / 2 : outerTop - 0.01;
    return { top, bottom: top - len, rise: (i + 1) / sliders, section: TUBES[i + 1] };
  });
}

/** Length of a leg's foot bar front to back: a long arm's depth less a margin, never longer than 0.72 m. */
const footLenOf = (s: DeskSpec) => Math.min(0.72, (s.arm ? s.arm.depth : s.d) - 0.08);

/** Leg positions (x, z): two at the ends of the long arm, one more at the free end of an L's return. */
export function legSpots(s: DeskSpec): [number, number][] {
  const zMain = s.arm ? -s.d / 2 + s.arm.depth / 2 : 0;
  const lx = s.legX ?? s.w / 2 - 0.12;
  const spots: [number, number][] = [
    [-lx, zMain],
    [lx, zMain],
  ];
  if (s.arm) {
    const sgn = s.shape === 'l-left' ? -1 : 1;
    spots.push([sgn * (s.w / 2 - s.arm.width / 2), s.d / 2 - 0.04 - footLenOf(s) / 2]);
  }
  return spots;
}

function leg(x: number, z: number, s: DeskSpec, footLen: number): Part[] {
  const under = s.lo - TOP_T;
  const outerTop = under - BRACKET_T;
  const parts: Part[] = [
    b(x, FOOT_H / 2 - 0.005, z, 0.07, FOOT_H - 0.01, footLen, s.frame, {
      ...BLACK_METAL,
      bevel: 0.012,
    }),
    ...[-1, 1].map((e) =>
      cy(x, 0.006, z + (e * (footLen - 0.08)) / 2, 0.04, 0.012, '#17181b', {
        ...RUBBER,
        detail: 2,
      }),
    ),
    b(
      x,
      (FOOT_H + outerTop) / 2 - 0.005,
      z,
      TUBES[0],
      outerTop - FOOT_H + 0.01,
      TUBES[0],
      s.frame,
      {
        ...BLACK_METAL,
        bevel: 0.008,
      },
    ),
    ...legTubes(s).map((t) =>
      b(x, (t.top + t.bottom) / 2, z, t.section, t.top - t.bottom, t.section, '#a9adb3', {
        ...STEEL,
        bevel: 0.004,
        rise: t.rise,
      }),
    ),
    b(x, under - BRACKET_T / 2, z, 0.1, BRACKET_T, 0.1, BRACKET_COL, {
      ...BLACK_METAL,
      bevel: 0.004,
      rise: 1,
    }),
  ];
  if (s.motors === 2)
    parts.push(
      b(x, under - BRACKET_T - 0.03, z, 0.095, 0.06, 0.095, s.frame, {
        ...PLASTIC,
        bevel: 0.01,
        rise: 1,
      }),
    );
  return parts;
}

/** Centre of the keypad's front face at the lowest pose: under the front edge of the long arm, towards the open end. */
function keypadAt(s: DeskSpec): [number, number, number] {
  const sgn = s.shape === 'l-right' ? -1 : 1;
  const zFront = s.arm ? -s.d / 2 + s.arm.depth : s.d / 2;
  return [sgn * (s.padX ?? s.w / 2 - 0.26), s.lo - TOP_T - KEYPAD.h / 2, zFront];
}

function keypad(s: DeskSpec): Part[] {
  const [x, y, zf] = keypadAt(s);
  const pad = (dx: number, w: number, dz: number, c: string, o: Partial<Part>): Part =>
    b(x + dx, y + 0.002, zf + dz, w, 0.014, 0.004, c, { bevel: 0.002, rise: 1, detail: 2, ...o });
  return [
    b(x, y, zf - KEYPAD.d / 2, KEYPAD.w, KEYPAD.h, KEYPAD.d, '#1b1c1f', {
      ...PLASTIC,
      bevel: 0.006,
      rise: 1,
    }),
    pad(-0.035, 0.04, 0.002, '#0f2a33', GLOSS), // display
    pad(-0.035, 0.026, 0.0035, '#7fe3ff', {}), // the figures on it
    pad(0.02, 0.018, 0.002, KEY_GREY, PLASTIC), // up
    pad(0.046, 0.018, 0.002, KEY_GREY, PLASTIC), // down
  ];
}

/** The desktop: one board, or an L made of the long arm and the return. */
function topBoards(s: DeskSpec): Part[] {
  const y = s.lo - TOP_T / 2;
  const o = { ...WOOD, ...MATT, bevel: 0.006, rise: 1, m: true as const };
  if (!s.arm) return [b(0, y, 0, s.w, TOP_T, s.d, s.top, o)];
  const { depth, width } = s.arm;
  const sgn = s.shape === 'l-left' ? -1 : 1;
  const back = -s.d / 2;
  return [
    b(0, y, back + depth / 2, s.w, TOP_T, depth, s.top, o),
    b(
      sgn * (s.w / 2 - width / 2),
      y,
      back + depth + (s.d - depth) / 2,
      width,
      TOP_T,
      s.d - depth,
      s.top,
      o,
    ),
  ];
}

/** Everything under the desktop that rides with it: crossbar, motor, rails, cable tray, cable grommet. */
function underside(s: DeskSpec): Part[] {
  const under = s.lo - TOP_T;
  const spots = legSpots(s);
  const [lx, zMain] = spots[1];
  const rail = (x: number, z: number, sx: number, sz: number, detail?: 1): Part =>
    b(x, under - 0.04, z, sx, 0.035, sz, s.frame, {
      ...BLACK_METAL,
      bevel: 0.004,
      rise: 1,
      ...(detail ? { detail } : {}),
    });
  const parts: Part[] = [rail(0, zMain, 2 * lx - 0.06, 0.04)];
  if (s.motors === 1)
    parts.push(
      b(0, under - 0.05, zMain, 0.24, 0.07, 0.09, '#2a2c30', { ...PLASTIC, bevel: 0.01, rise: 1 }),
    );
  if (s.arm) {
    const [wx, wz] = spots[2];
    parts.push(rail(wx, (zMain + wz) / 2, 0.04, Math.abs(wz - zMain) - 0.06));
  }
  const depth = s.arm ? s.arm.depth : s.d;
  parts.push(
    b(0, under - 0.07, -s.d / 2 + 0.07, Math.min(0.9, s.w * 0.55), 0.05, 0.08, '#2b2d31', {
      ...BLACK_METAL,
      bevel: 0.004,
      rise: 1,
      detail: 1,
    }), // cable tray
    ...[-1, 1].map((e) => rail(e * s.w * 0.3, zMain, 0.03, depth - 0.3, 1)), // front to back rails
    cy(s.w * 0.28, s.lo + 0.0008, -s.d / 2 + 0.16, 0.06, 0.0015, '#17181b', {
      ...RUBBER,
      rise: 1,
      detail: 2,
    }), // cable grommet
  );
  return parts;
}

/** A height adjustable desk: parts at the lowest pose, the `lift` range, tall as its highest pose. */
export function standingDesk(s: DeskSpec): Def {
  const footLen = footLenOf(s);
  return {
    label: s.label,
    brand: s.brand,
    cat: 'Office',
    w: s.w,
    d: s.d,
    h: s.hi,
    parts: [
      ...legSpots(s).flatMap(([x, z]) => leg(x, z, s, footLen)),
      ...topBoards(s),
      ...underside(s),
      ...keypad(s),
    ],
    lift: { lo: s.lo, hi: s.hi, pad: keypadAt(s) },
    tags: s.tags,
  };
}
