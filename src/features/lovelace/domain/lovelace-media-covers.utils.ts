import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// The logic of the covers card: what a cover can do (the `supported_features` bitmask), what kind of cover it is (blind, shutter, garage...), where it is and whether it is moving,
// the numbers a drag turns into, and the shapes of the picture that previews it (a blind lowering, a curtain closing, a garage door rising). Pure.

/** Home Assistant's `CoverEntityFeature` bits. */
export const COVER_FEATURE = {
  OPEN: 1,
  CLOSE: 2,
  SET_POSITION: 4,
  STOP: 8,
  OPEN_TILT: 16,
  CLOSE_TILT: 32,
  STOP_TILT: 64,
  SET_TILT_POSITION: 128,
} as const;

export type CoverCaps = {
  open: boolean;
  close: boolean;
  position: boolean;
  stop: boolean;
  tiltButtons: boolean;
  tilt: boolean;
};

/** What a cover supports. The bitmask decides when Home Assistant sent one; without it the attributes do (a position or tilt value means it can be set). */
export function coverCaps(st: HassEntity | undefined): CoverCaps {
  const f = st?.attributes.supported_features;
  if (typeof f === 'number' && Number.isFinite(f)) {
    const has = (bit: number) => (Math.trunc(f) & bit) !== 0;
    return {
      open: has(COVER_FEATURE.OPEN),
      close: has(COVER_FEATURE.CLOSE),
      position: has(COVER_FEATURE.SET_POSITION),
      stop: has(COVER_FEATURE.STOP),
      tiltButtons: has(COVER_FEATURE.OPEN_TILT) && has(COVER_FEATURE.CLOSE_TILT),
      tilt: has(COVER_FEATURE.SET_TILT_POSITION),
    };
  }
  return {
    open: true,
    close: true,
    position: typeof st?.attributes.current_position === 'number',
    stop: false,
    tiltButtons: false,
    tilt: typeof st?.attributes.current_tilt_position === 'number',
  };
}

export type CoverKind = 'blind' | 'shutter' | 'shade' | 'curtain' | 'garage' | 'awning' | 'gate';
export const COVER_KINDS: readonly CoverKind[] = [
  'blind',
  'shutter',
  'shade',
  'curtain',
  'garage',
  'awning',
  'gate',
];

const BY_CLASS: Record<string, CoverKind> = {
  blind: 'blind',
  shutter: 'shutter',
  shade: 'shade',
  curtain: 'curtain',
  garage: 'garage',
  awning: 'awning',
  gate: 'gate',
  door: 'garage',
  window: 'blind',
  damper: 'shade',
};

/** The kind of a cover: the person's choice, else its device class, else a blind. */
export function coverKind(deviceClass: unknown, choice?: unknown): CoverKind {
  const wanted = typeof choice === 'string' ? COVER_KINDS.find((k) => k === choice) : undefined;
  return wanted ?? BY_CLASS[typeof deviceClass === 'string' ? deviceClass : ''] ?? 'blind';
}

export type CoverMotion = 'opening' | 'closing' | null;
export type CoverPose = {
  /** 0 closed .. 100 open, null when the state says nothing */ open: number | null;
  /** the position is a real reading, not guessed from open or closed */ exact: boolean;
  motion: CoverMotion;
  state: 'open' | 'closed' | 'opening' | 'closing' | 'unavailable';
};

const reading = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 100) : null;

/** Where the cover is. `invert` is for covers that report 100 when closed. A cover without a position is 0 or 100 from its state, and 50 while it moves. */
export function coverPose(st: HassEntity | undefined, invert = false): CoverPose {
  const raw = st?.state;
  const state =
    raw === 'open' || raw === 'closed' || raw === 'opening' || raw === 'closing'
      ? raw
      : 'unavailable';
  const motion: CoverMotion = state === 'opening' || state === 'closing' ? state : null;
  const pos = reading(st?.attributes.current_position);
  if (pos !== null) return { open: invert ? 100 - pos : pos, exact: true, motion, state };
  if (state === 'unavailable') return { open: null, exact: false, motion: null, state };
  return { open: motion ? 50 : state === 'open' ? 100 : 0, exact: false, motion, state };
}

/** The tilt 0..100 (100 = open), or null when the cover has none. */
export const tiltOf = (st: HassEntity | undefined): number | null =>
  reading(st?.attributes.current_tilt_position);

/** `Closed`, `Open`, `70% open`, `Opening`, `Closing, 40%`. */
export function poseText(p: CoverPose): string {
  const pct = p.exact && p.open !== null ? Math.round(p.open) : null;
  if (p.state === 'unavailable') return 'Unavailable';
  if (p.motion)
    return `${p.motion === 'opening' ? 'Opening' : 'Closing'}${pct !== null ? `, ${pct}%` : ''}`;
  if (pct === null) return p.state === 'open' ? 'Open' : 'Closed';
  return pct === 0 ? 'Closed' : pct === 100 ? 'Open' : `${pct}% open`;
}

/** The position (whole percent, 0 closed .. 100 open, `invert` flips it back for covers that count the other way) a slider fraction stands for. */
export const positionFor = (fraction: number, invert = false): number => {
  const p = Math.round(clamp(fraction, 0, 1) * 100);
  return invert ? 100 - p : p;
};

export type DragAxis = 'vertical' | 'horizontal';
/** Which way a cover is dragged: the person's choice, else curtains and gates slide sideways and everything else moves up and down. */
export function dragAxis(kind: CoverKind, choice: unknown): DragAxis {
  if (choice === 'vertical' || choice === 'horizontal') return choice;
  return kind === 'curtain' || kind === 'gate' ? 'horizontal' : 'vertical';
}

export type Shape =
  | { k: 'rect'; x: number; y: number; w: number; h: number; cls: string; r?: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; cls: string };

/** The window opening the covers are drawn in, in a 100 unit square. */
export const OPENING = { x: 10, y: 10, w: 80, h: 80 } as const;
const rnd = (n: number): number => Math.round(n * 100) / 100;
const rect = (x: number, y: number, w: number, h: number, cls: string, r = 0): Shape => ({
  k: 'rect',
  x: rnd(x),
  y: rnd(y),
  w: rnd(w),
  h: rnd(h),
  cls,
  r,
});

/**
 * The covering layer of a cover at `open` (0..1) in the 100 unit square: blind slats that tilt with `tilt` (0..1, 1 open), a shutter, a roller shade, two curtain panels, the
 * sections of a garage door, awning stripes, a sliding gate. The less open, the more it covers; fully open draws (almost) nothing, fully closed fills the opening.
 */
export function coverShapes(kind: CoverKind, open: number, tilt: number | null = null): Shape[] {
  const o = Number.isFinite(open) ? clamp(open, 0, 1) : 1;
  const closed = 1 - o;
  const { x, y, w, h } = OPENING;
  const drop = closed * h;
  switch (kind) {
    case 'blind':
    case 'shutter': {
      if (drop < 0.5) return [rect(x - 2, y - 5, w + 4, 4, 'rail', 2)];
      const pitch = kind === 'shutter' ? 6 : 5;
      const t = tilt === null || !Number.isFinite(tilt) ? 0.25 : clamp(tilt, 0, 1);
      const slatH = kind === 'shutter' ? pitch - 0.6 : pitch - 3.6 * t;
      const out: Shape[] = [rect(x - 2, y - 5, w + 4, 4, 'rail', 2)];
      for (let at = 0; at < drop - 0.01; at += pitch)
        out.push(
          rect(
            x,
            y + at,
            w,
            Math.min(slatH, drop - at),
            kind === 'shutter' ? 'shutter' : 'slat',
            1,
          ),
        );
      out.push(rect(x, y + drop - 2.4, w, 2.4, 'rail', 1));
      return out;
    }
    case 'shade':
      return [
        rect(x - 2, y - 5, w + 4, 5, 'tube', 2.5),
        ...(drop > 0.5
          ? [rect(x, y, w, drop, 'fabric', 1), rect(x, y + drop - 2.4, w, 2.4, 'rail', 1)]
          : []),
      ];
    case 'curtain': {
      const panel = (closed * w) / 2;
      const out: Shape[] = [rect(x - 3, y - 5, w + 6, 2.6, 'rail', 1.3)];
      if (panel < 0.5)
        return [...out, rect(x, y, 5, h, 'fabric', 2), rect(x + w - 5, y, 5, h, 'fabric', 2)];
      out.push(rect(x, y, panel, h, 'fabric', 2), rect(x + w - panel, y, panel, h, 'fabric', 2));
      for (let at = 4; at < panel - 1; at += 4)
        out.push(
          { k: 'line', x1: rnd(x + at), y1: y, x2: rnd(x + at), y2: y + h, cls: 'fold' },
          { k: 'line', x1: rnd(x + w - at), y1: y, x2: rnd(x + w - at), y2: y + h, cls: 'fold' },
        );
      return out;
    }
    case 'garage': {
      const out: Shape[] = [];
      const section = h / 4;
      for (let i = 0; i < 4 && i * section < drop - 0.01; i++)
        out.push(
          rect(x, y + i * section, w, Math.min(section - 0.8, drop - i * section), 'section', 1.5),
        );
      if (drop > section * 3.2) out.push(rect(x + w / 2 - 8, y + drop - 8, 16, 3, 'grip', 1.5));
      return out;
    }
    case 'awning': {
      const out: Shape[] = [rect(x - 2, y - 5, w + 4, 4, 'rail', 2)];
      if (drop < 0.5) return out;
      for (let i = 0; i < 8; i++)
        out.push(rect(x + i * 10, y, 10, drop, i % 2 ? 'stripeb' : 'stripea', i === 0 ? 1.5 : 0));
      return out;
    }
    case 'gate': {
      const panel = closed * w;
      const out: Shape[] = [rect(x - 2, y + h - 2, w + 4, 3, 'rail', 1.5)];
      if (panel < 0.5) return [...out, rect(x - 2, y, 4, h, 'post', 1)];
      out.push(rect(x, y + 2, panel, h - 4, 'gate', 1.5));
      for (let at = 6; at < panel - 1; at += 6)
        out.push({
          k: 'line',
          x1: rnd(x + at),
          y1: y + 4,
          x2: rnd(x + at),
          y2: y + h - 4,
          cls: 'bar',
        });
      return out;
    }
  }
}

export type GroupSummary = { open: number; closed: number; moving: number; total: number };
/** How many covers are open, closed and moving (unavailable ones count only in the total). */
export function groupSummary(poses: readonly CoverPose[]): GroupSummary {
  const s: GroupSummary = { open: 0, closed: 0, moving: 0, total: poses.length };
  for (const p of poses) {
    if (p.motion) s.moving++;
    else if (p.state === 'open') s.open++;
    else if (p.state === 'closed') s.closed++;
  }
  return s;
}

/** `3 open, 1 closed`, `2 moving`; empty when nothing is known. */
export function summaryLine(s: GroupSummary): string {
  return [
    s.open ? `${s.open} open` : '',
    s.closed ? `${s.closed} closed` : '',
    s.moving ? `${s.moving} moving` : '',
  ]
    .filter(Boolean)
    .join(', ');
}
