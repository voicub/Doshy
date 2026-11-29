// What the mobile Energy flow card draws: the nodes (solar, grid, battery, home, car) with their live watts, which way power runs between them,
// where each sits in the diagram and how a line of a given power looks (thickness, dot gap, speed), plus the self-sufficiency figure, the supply / use
// breakdown for the bar variant and today's bars. All the numbers come from src/features/energy/domain/energy.utils.ts (the same model as the 3D lines); this adds only the layout
// and the words. Pure: no React, no Home Assistant.
import { carSoc } from '@/features/energy/domain/energy-car.utils';
import {
  ENERGY_COLORS,
  batteryState,
  formatKwh,
  gridState,
  sourceStatus,
  type EnergyNow,
  type EnergySources,
  type EStates,
  type SourceKey,
} from '@/features/energy/domain/energy.utils';
import { TONE_COLOR, formatPower, intensity, isIdle } from '@/features/energy/domain/flows.utils';

export type NodeId = SourceKey | 'home';

export type EnergyNode = {
  id: NodeId;
  label: string;
  /** What it is doing in words ("producing", "importing", "charging"): direction must read without motion. */
  words: string;
  /** Charge in whole percent for the battery and the car (when known). */
  level?: number;
  /** Watts, magnitude only ("2.4 kW"); "n/a" when the sensor cannot be read. */
  value: string;
  /** Power in watts (magnitude) for sizing; 0 when unreadable. */
  watts: number;
  /** A #rrggbb data colour. */
  color: string;
  /** The ring around the node, 0..1: battery and car charge, otherwise how strong the power is on the log scale. Undefined = empty track. */
  ring?: number;
  /** The reading can be used: false draws the node dim. */
  ok: boolean;
  /** The sensor behind the node: a tap opens its device card. */
  entity?: string;
};

/** Power runs `from` -> `to`. Idle lines are drawn but do not move. */
export type EnergyEdge = {
  id: SourceKey;
  from: NodeId;
  to: NodeId;
  watts: number;
  color: string;
  active: boolean;
};

export type EnergyModel = {
  nodes: EnergyNode[];
  edges: EnergyEdge[];
  /** Share of what the home and car use that did not come from the grid, 0..100. Undefined without a grid reading or a house figure. */
  sufficiency?: number;
};

export const HOME_COLOR = TONE_COLOR.consumption;
const NAMES: Record<SourceKey, string> = {
  solar: 'Solar',
  grid: 'Grid',
  battery: 'Battery',
  ev: 'Car',
};
const SOURCE_KEYS: SourceKey[] = ['solar', 'grid', 'battery', 'ev'];

/** Share of the home's use (house + car) that was not bought from the grid. Grid power that only charges the battery is not use. */
export function selfSufficiency(now: EnergyNow): number | undefined {
  if (!now.available.grid || now.houseW === undefined) return undefined;
  const use = now.houseW + now.evW;
  if (isIdle(use)) return undefined;
  const bought = Math.min(use, Math.max(0, now.importW - now.batteryChargeW));
  return Math.round((1 - bought / use) * 100);
}

const watts = (kind: SourceKey, n: EnergyNow): number =>
  kind === 'solar'
    ? n.solarW
    : kind === 'grid'
      ? Math.max(n.importW, n.exportW)
      : kind === 'battery'
        ? Math.max(n.batteryChargeW, n.batteryDischargeW)
        : n.evW;

function sourceNode(
  kind: SourceKey,
  id: string,
  now: EnergyNow,
  carPct: number | undefined,
): EnergyNode {
  const w = watts(kind, now);
  const ok = now.available[kind];
  const color =
    kind === 'grid' && now.exportW > now.importW
      ? ENERGY_COLORS.export
      : ENERGY_COLORS[kind === 'grid' ? 'import' : kind];
  const pct = kind === 'battery' ? now.socPct : kind === 'ev' ? carPct : undefined;
  const level = pct === undefined ? undefined : Math.round(pct);
  return {
    id: kind,
    label: NAMES[kind],
    words: sourceStatus(kind, now),
    level,
    value: ok ? formatPower(w) : 'n/a',
    watts: ok ? w : 0,
    color,
    ring: ok ? (pct !== undefined ? pct / 100 : isIdle(w) ? 0 : intensity(w)) : undefined,
    ok,
    entity: id,
  };
}

/** Which way the power runs on the line of a source (real direction, so a renderer can always draw from -> to). */
function edgeOf(kind: SourceKey, now: EnergyNow): EnergyEdge {
  const w = watts(kind, now);
  const color =
    kind === 'grid'
      ? gridState(now) === 'exporting'
        ? ENERGY_COLORS.export
        : ENERGY_COLORS.import
      : ENERGY_COLORS[kind];
  const out =
    (kind === 'grid' && gridState(now) === 'exporting') ||
    (kind === 'battery' && batteryState(now) === 'charging') ||
    kind === 'ev';
  return {
    id: kind,
    from: out ? 'home' : kind,
    to: out ? kind : 'home',
    watts: w,
    color,
    active: !isIdle(w),
  };
}

/**
 * The diagram's nodes and lines. A source gets a node once its sensor is picked (an unreadable one shows "n/a", dim); the home is always there. `carTracker` is the
 * plan's linked car, so the car node can show the car's own charge.
 */
export function energyModel(
  sources: EnergySources,
  now: EnergyNow,
  states: EStates,
  carTracker = '',
): EnergyModel {
  const picked = SOURCE_KEYS.filter((k) => sources[k]);
  const carPct = sources.ev ? carSoc(sources, carTracker, states) : undefined;
  const home: EnergyNode = {
    id: 'home',
    label: 'Home',
    words: 'using now',
    value: now.houseW === undefined ? 'n/a' : formatPower(now.houseW),
    watts: now.houseW ?? 0,
    color: HOME_COLOR,
    ring: undefined,
    ok: now.houseW !== undefined,
  };
  const sufficiency = selfSufficiency(now);
  home.ring = sufficiency === undefined ? undefined : sufficiency / 100;
  return {
    nodes: [...picked.map((k) => sourceNode(k, sources[k] as string, now, carPct)), home],
    edges: picked.filter((k) => now.available[k]).map((k) => edgeOf(k, now)),
    sufficiency,
  };
}

// ---- how a line looks -----------------------------------------------------------------------------------------------------

export type EdgeLook = {
  /** stroke width, px in the diagram's units */
  width: number;
  /** length of one dot and the gap after it; the dash pattern repeats every `dot + gap` */
  dot: number;
  gap: number;
  /** seconds for the pattern to move one period: the dots travel (dot + gap) / dur units per second */
  dur: number;
  /** line opacity */
  alpha: number;
};

/** Thicker, denser and faster with power on the same log scale as the 3D lines; idle is a thin faint line that does not move. */
export function edgeLook(w: number): EdgeLook {
  if (isIdle(w)) return { width: 2, dot: 0.1, gap: 9, dur: 0, alpha: 0.22 };
  const t = intensity(w);
  const gap = 15 - 8 * t;
  const speed = 18 + 52 * t; // units per second
  return {
    width: 2.5 + 3.5 * t,
    dot: 0.1,
    gap,
    dur: Number(((0.1 + gap) / speed).toFixed(2)),
    alpha: 0.5 + 0.4 * t,
  };
}

// ---- layout ---------------------------------------------------------------------------------------------------------------

export type Pt = { x: number; y: number };
/** Space kept above the home when the top corners are cut. */
const TRIM_MARGIN = 26;
export type Layout = {
  w: number;
  h: number;
  centre: Pt;
  centreR: number;
  nodeR: number;
  slots: Record<SourceKey, Pt & { label: 'above' | 'below' }>;
};

/**
 * Sources sit in the corners (solar and grid on the left, battery and car on the right) around the home in the middle; the wide layout stretches that sideways.
 * `trimTop`: nothing sits in the top corners (no solar, no battery), so the empty band above the home is cut instead of drawn.
 */
export function layoutOf(wide: boolean, trimTop = false): Layout {
  const l: Layout = wide
    ? {
        w: 640,
        h: 244,
        centre: { x: 320, y: 122 },
        centreR: 46,
        nodeR: 27,
        slots: {
          solar: { x: 70, y: 64, label: 'above' },
          grid: { x: 70, y: 176, label: 'below' },
          battery: { x: 570, y: 64, label: 'above' },
          ev: { x: 570, y: 176, label: 'below' },
        },
      }
    : {
        w: 320,
        h: 304,
        centre: { x: 160, y: 152 },
        centreR: 46,
        nodeR: 27,
        slots: {
          solar: { x: 56, y: 64, label: 'above' },
          grid: { x: 56, y: 240, label: 'below' },
          battery: { x: 264, y: 64, label: 'above' },
          ev: { x: 264, y: 240, label: 'below' },
        },
      };
  if (!trimTop) return l;
  const cut = l.centre.y - l.centreR - TRIM_MARGIN;
  const up = (p: Pt) => ({ ...p, y: p.y - cut });
  return {
    ...l,
    h: l.h - cut,
    centre: up(l.centre),
    slots: {
      solar: { ...l.slots.solar, ...up(l.slots.solar) },
      grid: { ...l.slots.grid, ...up(l.slots.grid) },
      battery: { ...l.slots.battery, ...up(l.slots.battery) },
      ev: { ...l.slots.ev, ...up(l.slots.ev) },
    },
  };
}

const PAD = 4;
const CURVE = 0.14;
const r1 = (n: number) => Math.round(n * 10) / 10;

export type EdgePath = {
  d: string;
  /** a point 55 % along and the direction there in degrees (SVG, clockwise from the +x axis): where the still arrow goes */
  mid: Pt;
  angle: number;
};

/** The quadratic curve from `a` to `b`, both pulled in by their ring radius (+ a small gap), bowing sideways by `bow` of its length. */
export function edgePath(a: Pt, ra: number, b: Pt, rb: number, bow = CURVE): EdgePath {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const p0 = { x: a.x + ux * (ra + PAD), y: a.y + uy * (ra + PAD) };
  const p1 = { x: b.x - ux * (rb + PAD), y: b.y - uy * (rb + PAD) };
  const c = { x: (p0.x + p1.x) / 2 - uy * len * bow, y: (p0.y + p1.y) / 2 + ux * len * bow };
  const t = 0.55;
  const u = 1 - t;
  const mid = {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
  };
  const dx = 2 * u * (c.x - p0.x) + 2 * t * (p1.x - c.x);
  const dy = 2 * u * (c.y - p0.y) + 2 * t * (p1.y - c.y);
  return {
    d: `M${r1(p0.x)} ${r1(p0.y)}Q${r1(c.x)} ${r1(c.y)} ${r1(p1.x)} ${r1(p1.y)}`,
    mid: { x: r1(mid.x), y: r1(mid.y) },
    angle: r1((Math.atan2(dy, dx) * 180) / Math.PI),
  };
}

/** Which way each line bows (when drawn out of the source): alternating, so neighbouring lines do not look stamped. */
const BOW: Record<SourceKey, number> = { solar: 1, grid: -1, battery: -1, ev: 1 };

/** The path of a line in a layout, from its real source node to its real target node. The bow flips with the direction so a line keeps its shape when the power turns around. */
export function pathOfEdge(e: EnergyEdge, l: Layout): EdgePath {
  const at = (id: NodeId): { p: Pt; r: number } =>
    id === 'home' ? { p: l.centre, r: l.centreR } : { p: l.slots[id], r: l.nodeR };
  const a = at(e.from);
  const b = at(e.to);
  return edgePath(a.p, a.r, b.p, b.r, CURVE * BOW[e.id] * (e.from === 'home' ? -1 : 1));
}

// ---- breakdowns -----------------------------------------------------------------------------------------------------------

export type Seg = {
  id: string;
  label: string;
  watts: number;
  /** 0..1 of the whole */ share: number;
  color: string;
};

function segs(parts: { id: string; label: string; watts: number; color: string }[]): Seg[] {
  const used = parts.filter((p) => !isIdle(p.watts));
  const total = used.reduce((n, p) => n + p.watts, 0);
  return total > 0
    ? used.map((p) => ({ ...p, share: p.watts / total })).sort((a, b) => b.watts - a.watts)
    : [];
}

/** Where the power comes from right now and where it goes (the bar variant): each a whole of 100 %. Empty when nothing moves. */
export function breakdown(now: EnergyNow): { supply: Seg[]; use: Seg[] } {
  return {
    supply: segs([
      { id: 'solar', label: 'Solar', watts: now.solarW, color: ENERGY_COLORS.solar },
      {
        id: 'battery',
        label: 'Battery',
        watts: now.batteryDischargeW,
        color: ENERGY_COLORS.battery,
      },
      { id: 'grid', label: 'Grid', watts: now.importW, color: ENERGY_COLORS.import },
    ]),
    use: segs([
      { id: 'home', label: 'Home', watts: now.houseW ?? 0, color: HOME_COLOR },
      { id: 'ev', label: 'Car', watts: now.evW, color: ENERGY_COLORS.ev },
      {
        id: 'battery',
        label: 'Battery charging',
        watts: now.batteryChargeW,
        color: ENERGY_COLORS.battery,
      },
      { id: 'grid', label: 'To the grid', watts: now.exportW, color: ENERGY_COLORS.export },
    ]),
  };
}

export type DayTotals = { solarKwh?: number; importKwh?: number; exportKwh?: number };
export type DayBar = {
  id: 'solar' | 'import' | 'export' | 'home';
  label: string;
  kwh: number;
  text: string;
  /** 0..1 of the biggest bar */ share: number;
  color: string;
};

/**
 * Today's bars: solar made, bought from the grid, sent to the grid and, when all three counters exist, what the home used (solar + bought - sent: a
 * battery's own swing is not in the counters, so it is "about"). Counters that are not set are left out.
 */
export function dayBars(day: DayTotals): DayBar[] {
  const rows: Omit<DayBar, 'text' | 'share'>[] = [];
  const add = (id: DayBar['id'], label: string, kwh: number | undefined, color: string) => {
    if (kwh !== undefined && Number.isFinite(kwh))
      rows.push({ id, label, kwh: Math.max(0, kwh), color });
  };
  add('solar', 'Solar made', day.solarKwh, ENERGY_COLORS.solar);
  add('import', 'Bought from the grid', day.importKwh, ENERGY_COLORS.import);
  add('export', 'Sent to the grid', day.exportKwh, ENERGY_COLORS.export);
  if (day.solarKwh !== undefined && day.importKwh !== undefined && day.exportKwh !== undefined)
    add('home', 'Home used (about)', day.solarKwh + day.importKwh - day.exportKwh, HOME_COLOR);
  const top = Math.max(0, ...rows.map((r) => r.kwh));
  return rows.map((r) => ({ ...r, text: formatKwh(r.kwh), share: top > 0 ? r.kwh / top : 0 }));
}

/** A source in words for a screen reader: "Battery 800 W, charging, 64 percent" ("not readable" when its sensor is). */
export const nodeText = (n: EnergyNode): string =>
  `${n.label} ${n.ok ? `${n.value}, ${n.words}${n.level === undefined ? '' : `, ${n.level} percent`}` : 'not readable'}`;

/** One sentence for a screen reader: what the home uses and where it comes from. */
export function energySummary(m: EnergyModel): string {
  const home = m.nodes.find((n) => n.id === 'home');
  const suff = m.sufficiency === undefined ? '' : ` ${m.sufficiency} percent self-sufficient.`;
  return `The home uses ${home?.value ?? 'n/a'}.${suff} ${m.nodes
    .filter((n) => n.id !== 'home')
    .map(nodeText)
    .join('. ')}.`.trim();
}
