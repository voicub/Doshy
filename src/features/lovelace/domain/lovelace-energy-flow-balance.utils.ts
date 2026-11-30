import { settle } from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';

// The power balance of a house: from what is measured (any subset of solar, grid, battery, home) which flows go where. Conservation: solar + grid + battery = home, with grid
// positive = import and battery positive = discharge. One unreadable node is solved from the others; a node that is not there counts as zero (grid and home are derived when
// the rest is known). Sources fill the home first, then the battery, then the grid (solar), the battery gives to the home before the grid, the grid fills the home before the
// battery. Pure.

/** A reading: a number, null (the node exists but reports nothing), or undefined (the node is not part of the system). */
export type Reading = number | null | undefined;

export type BalanceInput = {
  solar: Reading;
  grid: Reading;
  battery: Reading;
  home: Reading;
  /** measured power of each separate consumer (EV, heat pump, devices), in order */ consumers: {
    id: string;
    w: Reading;
  }[];
  /** the home reading already contains the consumers (Home Assistant's way); false: the home reading is the rest of the house and the total is home plus consumers */ consumersInHome: boolean;
  /** readings under this many watts are zero */ idleW: number;
};

export type NodeValue = {
  w: number;
  /** worked out from the others, not measured */ derived: boolean;
  /** the reading was missing and treated as zero */ guessed: boolean;
};

export type Flow = { id: string; from: string; to: string; w: number };

export type Balance = {
  solar?: NodeValue;
  grid?: NodeValue;
  battery?: NodeValue;
  home: NodeValue;
  consumers: { id: string; w: number }[];
  flows: Flow[];
  /** share of the home use that comes from solar and battery, 0..1; null while the home uses nothing */ selfSufficiency:
    number | null;
  /** share of the solar energy that stays in the house (home or battery), 0..1; null without solar production */ selfConsumption:
    number | null;
  /** import positive, export negative */ gridNet: number;
};

const pos = (v: number): number => Math.max(0, v);
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const ratio = (a: number, b: number): number | null =>
  b > 0 ? Math.min(1, Math.max(0, a / b)) : null;

type Slot = { w: number; known: boolean; present: boolean; derived: boolean };

function slot(r: Reading, idleW: number, clampPositive: boolean): Slot {
  if (r === undefined) return { w: 0, known: true, present: false, derived: false };
  if (r === null || !Number.isFinite(r))
    return { w: 0, known: false, present: true, derived: false };
  const w = settle(clampPositive ? pos(r) : r, idleW);
  return { w, known: true, present: true, derived: false };
}

/** Fill unknown slots from the conservation law (solar + grid + battery = home). */
function solve(s: Slot, g: Slot, b: Slot, h: Slot, idleW: number): void {
  // absent grid and absent home can be derived from the rest
  const unknown = [s, g, b, h].filter((x) => !x.known);
  if (unknown.length === 1) {
    const u = unknown[0];
    if (u === s) s.w = pos(h.w - g.w - b.w);
    else if (u === g) g.w = h.w - s.w - b.w;
    else if (u === b) b.w = h.w - s.w - g.w;
    else h.w = pos(s.w + g.w + b.w);
    u.known = true;
    u.derived = true;
    return;
  }
  if (unknown.length > 1) {
    // too little to solve: unreadable sources count as zero, an unreadable home is what the sources give
    for (const x of [s, g, b]) if (!x.known) x.known = true;
    if (!h.known) {
      h.w = pos(s.w + g.w + b.w);
      h.known = true;
      h.derived = true;
    }
    return;
  }
  if (!h.present) {
    h.w = pos(s.w + g.w + b.w);
    h.derived = true;
  } else if (!g.present && s.present && h.known) {
    const rest = settle(h.w - s.w - b.w, idleW);
    if (rest !== 0) {
      g.w = rest;
      g.derived = true;
    }
  }
}

export function resolveBalance(input: BalanceInput): Balance {
  const { idleW } = input;
  const consumers = input.consumers.map((c) => ({
    id: c.id,
    w: c.w === null || c.w === undefined || !Number.isFinite(c.w) ? 0 : settle(pos(c.w), idleW),
  }));
  const consumed = sum(consumers.map((c) => c.w));
  const s = slot(input.solar, idleW, true);
  const g = slot(input.grid, idleW, false);
  const b = slot(input.battery, idleW, false);
  const h = slot(input.home, idleW, true);
  // the balance works on the whole house: when the reading is the rest of the house, the consumers are added
  if (h.known && h.present && !input.consumersInHome) h.w += consumed;
  const wasKnown = [s.known, g.known, b.known, h.known];
  solve(s, g, b, h, idleW);
  const guessed = [s, g, b, h].map((x, i) => !wasKnown[i] && !x.derived);
  // the total is never below what the consumers draw
  const home = Math.max(h.w, consumed);

  const solar = s.w;
  const importW = pos(g.w);
  const exportW = pos(-g.w);
  const discharge = pos(b.w);
  const charge = pos(-b.w);

  const solarHome = Math.min(solar, home);
  const solarBattery = Math.min(solar - solarHome, charge);
  const solarGrid = Math.min(solar - solarHome - solarBattery, exportW);
  const batteryHome = Math.min(discharge, home - solarHome);
  const batteryGrid = Math.min(discharge - batteryHome, exportW - solarGrid);
  const gridHome = Math.min(importW, home - solarHome - batteryHome);
  const gridBattery = Math.min(importW - gridHome, charge - solarBattery);

  const flows: Flow[] = [
    { id: 'solar>home', from: 'solar', to: 'home', w: solarHome },
    { id: 'solar>battery', from: 'solar', to: 'battery', w: solarBattery },
    { id: 'solar>grid', from: 'solar', to: 'grid', w: solarGrid },
    { id: 'battery>home', from: 'battery', to: 'home', w: batteryHome },
    { id: 'battery>grid', from: 'battery', to: 'grid', w: batteryGrid },
    { id: 'grid>home', from: 'grid', to: 'home', w: gridHome },
    { id: 'grid>battery', from: 'grid', to: 'battery', w: gridBattery },
    ...consumers.map((c) => ({ id: `home>${c.id}`, from: 'home', to: c.id, w: c.w })),
  ];

  const toValue = (x: Slot, i: number, w: number): NodeValue | undefined =>
    x.present || x.derived ? { w, derived: x.derived, guessed: guessed[i] } : undefined;
  return {
    solar: toValue(s, 0, solar),
    grid: toValue(g, 1, g.w),
    battery: toValue(b, 2, b.w),
    home: { w: home, derived: h.derived, guessed: guessed[3] },
    consumers,
    flows,
    selfSufficiency: ratio(solarHome + batteryHome, home),
    selfConsumption: ratio(solarHome + solarBattery, solar),
    gridNet: g.w,
  };
}

export type GridState = 'import' | 'export' | 'balanced';
export const gridState = (gridNet: number): GridState =>
  gridNet > 0 ? 'import' : gridNet < 0 ? 'export' : 'balanced';
export type BatteryState = 'charging' | 'discharging' | 'idle';
export const batteryState = (w: number): BatteryState =>
  w > 0 ? 'discharging' : w < 0 ? 'charging' : 'idle';
