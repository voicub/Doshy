import type {
  DeviceSplit,
  Flows,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';

// The Sankey diagram as a graph: which nodes there are (solar, grid and battery on the left, the home in the middle, devices, other, grid export and battery charge on the
// right) and which flow connects which pair, with the value of each flow. Pure; the layout is lovelace-energy-stats-sankey-layout.utils.ts.

export type SankeyKind =
  'solar' | 'grid' | 'battery' | 'home' | 'export' | 'batteryIn' | 'device' | 'other';
export type SankeyColumn = 0 | 1 | 2;

export type SankeyNode = {
  id: string;
  kind: SankeyKind;
  label: string;
  column: SankeyColumn;
  /** the starting position inside the column (low = high up); the layout improves on it */ rank: number;
};
export type SankeyLink = {
  source: string;
  target: string;
  value: number;
  /** which colour the band takes: the kind of its source, or of the device it feeds */ kind: SankeyKind;
};
export type SankeyGraph = { nodes: SankeyNode[]; links: SankeyLink[] };

export type SankeyLabels = Record<
  'solar' | 'grid' | 'battery' | 'home' | 'export' | 'batteryIn' | 'other',
  string
>;
export const DEFAULT_LABELS: SankeyLabels = {
  solar: 'Solar',
  grid: 'Grid',
  battery: 'Battery',
  home: 'Home',
  export: 'To grid',
  batteryIn: 'To battery',
  other: 'Other',
};

/** Flows below this share of the biggest one are not drawn (a hairline of 0.01 kWh is noise). */
export const NEGLIGIBLE = 0.002;

/** The graph of a set of flows and devices; `hide` leaves a kind out (hide the battery, the export). */
export function buildSankey(
  flows: Flows,
  split: DeviceSplit,
  labels: SankeyLabels = DEFAULT_LABELS,
  hide: readonly SankeyKind[] = [],
): SankeyGraph {
  const raw: SankeyLink[] = [
    { source: 'solar', target: 'home', value: flows.solarToHome, kind: 'solar' },
    { source: 'battery', target: 'home', value: flows.batteryToHome, kind: 'battery' },
    { source: 'grid', target: 'home', value: flows.gridToHome, kind: 'grid' },
    { source: 'solar', target: 'batteryIn', value: flows.solarToBattery, kind: 'solar' },
    { source: 'solar', target: 'export', value: flows.solarToGrid, kind: 'solar' },
    { source: 'battery', target: 'export', value: flows.batteryToGrid, kind: 'battery' },
    { source: 'grid', target: 'batteryIn', value: flows.gridToBattery, kind: 'grid' },
    ...split.devices.map((d): SankeyLink => ({
      source: 'home',
      target: `dev:${d.id}`,
      value: d.value,
      kind: 'device',
    })),
    { source: 'home', target: 'other', value: split.other, kind: 'other' },
  ];
  const biggest = Math.max(0, ...raw.map((l) => l.value));
  const hidden = new Set<string>(hide);
  const kindOfId = (id: string): string => (id.startsWith('dev:') ? 'device' : id);
  const links = raw.filter(
    (l) =>
      Number.isFinite(l.value) &&
      l.value > biggest * NEGLIGIBLE &&
      l.value > 0 &&
      !hidden.has(kindOfId(l.source)) &&
      !hidden.has(kindOfId(l.target)),
  );
  const used = new Set(links.flatMap((l) => [l.source, l.target]));
  const candidates: SankeyNode[] = [
    { id: 'solar', kind: 'solar', label: labels.solar, column: 0, rank: 0 },
    { id: 'battery', kind: 'battery', label: labels.battery, column: 0, rank: 1 },
    { id: 'grid', kind: 'grid', label: labels.grid, column: 0, rank: 2 },
    { id: 'home', kind: 'home', label: labels.home, column: 1, rank: 0 },
    ...split.devices.map((d, i): SankeyNode => ({
      id: `dev:${d.id}`,
      kind: 'device',
      label: d.name,
      column: 2,
      rank: i,
    })),
    { id: 'other', kind: 'other', label: labels.other, column: 2, rank: split.devices.length },
    {
      id: 'export',
      kind: 'export',
      label: labels.export,
      column: 2,
      rank: split.devices.length + 1,
    },
    {
      id: 'batteryIn',
      kind: 'batteryIn',
      label: labels.batteryIn,
      column: 2,
      rank: split.devices.length + 2,
    },
  ];
  return { nodes: candidates.filter((n) => used.has(n.id)), links };
}

/** What the nodes carry: the bigger of what flows in and what flows out. */
export function nodeValues(g: SankeyGraph): Record<string, number> {
  const inn: Record<string, number> = {};
  const out: Record<string, number> = {};
  for (const l of g.links) {
    out[l.source] = (out[l.source] ?? 0) + l.value;
    inn[l.target] = (inn[l.target] ?? 0) + l.value;
  }
  return Object.fromEntries(g.nodes.map((n) => [n.id, Math.max(inn[n.id] ?? 0, out[n.id] ?? 0)]));
}

/** The total supply the shares are measured against: what the left column carries. */
export function supplyOf(g: SankeyGraph): number {
  const v = nodeValues(g);
  return g.nodes.filter((n) => n.column === 0).reduce((s, n) => s + (v[n.id] ?? 0), 0);
}
