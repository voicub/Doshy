import { expect, test } from 'vitest';
import {
  allocateFlows,
  splitDevices,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';
import {
  buildSankey,
  nodeValues,
  supplyOf,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey.utils';
import {
  layoutSankey,
  orderColumns,
  ribbonPath,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey-layout.utils';

const flows = allocateFlows({
  solar: 10,
  gridImport: 5,
  gridExport: 3,
  batteryIn: 4,
  batteryOut: 2,
}); // home 10
const devices = [
  { id: 'hp', name: 'Heat pump', value: 4 },
  { id: 'dr', name: 'Dryer', value: 1 },
];

test('the graph has the right nodes, columns and flows', () => {
  const g = buildSankey(flows, splitDevices(devices, flows.home));
  expect(g.nodes.map((n) => n.id).sort()).toEqual(
    ['batteryIn', 'battery', 'dev:dr', 'dev:hp', 'export', 'grid', 'home', 'other', 'solar'].sort(),
  );
  const col = (id: string) => g.nodes.find((n) => n.id === id)?.column;
  expect([col('solar'), col('grid'), col('battery')]).toEqual([0, 0, 0]);
  expect(col('home')).toBe(1);
  expect([col('dev:hp'), col('other'), col('export'), col('batteryIn')]).toEqual([2, 2, 2, 2]);
  const v = (s: string, t: string) => g.links.find((l) => l.source === s && l.target === t)?.value;
  expect(v('solar', 'home')).toBe(5);
  expect(v('grid', 'home')).toBe(5);
  expect(v('solar', 'batteryIn')).toBe(4);
  expect(v('solar', 'export')).toBe(1);
  expect(v('battery', 'export')).toBe(2);
  expect(v('home', 'dev:hp')).toBe(4);
  expect(v('home', 'other')).toBeCloseTo(5, 9);
  expect(v('battery', 'home')).toBeUndefined(); // zero flows are not drawn
});

test('what flows into the home equals what flows out of it, shares are measured against the supply', () => {
  const g = buildSankey(flows, splitDevices(devices, flows.home));
  const inn = g.links.filter((l) => l.target === 'home').reduce((s, l) => s + l.value, 0);
  const out = g.links.filter((l) => l.source === 'home').reduce((s, l) => s + l.value, 0);
  expect(inn).toBeCloseTo(out, 9);
  const v = nodeValues(g);
  expect(v.home).toBeCloseTo(10, 9);
  expect(supplyOf(g)).toBeCloseTo(17, 9); // solar 10 + battery 2 + grid 5
});

test('no solar, no battery, no export: only grid, home and devices', () => {
  const f = allocateFlows({ solar: 0, gridImport: 8, gridExport: 0, batteryIn: 0, batteryOut: 0 });
  const g = buildSankey(f, splitDevices([{ id: 'a', name: 'A', value: 8 }], 8));
  expect(g.nodes.map((n) => n.id).sort()).toEqual(['dev:a', 'grid', 'home']);
});

test('hiding a kind removes its nodes and flows', () => {
  const g = buildSankey(flows, splitDevices(devices, flows.home), undefined, [
    'battery',
    'batteryIn',
  ]);
  expect(g.nodes.some((n) => n.id === 'battery' || n.id === 'batteryIn')).toBe(false);
  expect(g.links.every((l) => l.source !== 'battery' && l.target !== 'batteryIn')).toBe(true);
});

test('hairline flows are not drawn, and an empty home gives an empty graph', () => {
  const g = buildSankey({ ...flows, solarToGrid: 0.0001 }, splitDevices([], flows.home));
  expect(g.links.some((l) => l.target === 'export' && l.source === 'solar')).toBe(false);
  const e = buildSankey(
    allocateFlows({ solar: 0, gridImport: 0, gridExport: 0, batteryIn: 0, batteryOut: 0 }),
    splitDevices([], 0),
  );
  expect(e.nodes).toEqual([]);
  expect(e.links).toEqual([]);
});

// ---- layout -----------------------------------------------------------------------------------------------------------------------

const box = { width: 600, height: 300 };
const graph = () => buildSankey(flows, splitDevices(devices, flows.home));

test('layout: nodes stay inside the box and never overlap inside a column', () => {
  const l = layoutSankey(graph(), box, { gap: 10 });
  for (const n of l.nodes) {
    expect(n.y).toBeGreaterThanOrEqual(-0.001);
    expect(n.y + n.h).toBeLessThanOrEqual(box.height + 0.001);
    expect(n.x).toBeGreaterThanOrEqual(0);
    expect(n.x + n.w).toBeLessThanOrEqual(box.width + 0.001);
  }
  for (const c of [0, 1, 2]) {
    const col = l.nodes.filter((n) => n.column === c).sort((a, b) => a.y - b.y);
    col.slice(1).forEach((n, i) => expect(n.y).toBeGreaterThanOrEqual(col[i].y + col[i].h - 0.001));
  }
});

test('layout: columns sit left, middle and right', () => {
  const l = layoutSankey(graph(), box);
  const x = (id: string) => l.nodes.find((n) => n.id === id)!.x;
  expect(x('solar')).toBe(0);
  expect(x('home')).toBeGreaterThan(x('solar'));
  expect(x('export')).toBeGreaterThan(x('home'));
  expect(x('export') + 12).toBeCloseTo(box.width, 6);
});

test('layout: band widths are proportional to their values (above the minimum)', () => {
  const l = layoutSankey(graph(), box, { minBand: 0.5 });
  const w = (s: string, t: string) => l.links.find((k) => k.source === s && k.target === t)!.width;
  expect(w('grid', 'home') / w('home', 'dev:dr')).toBeCloseTo(5, 6);
  expect(w('solar', 'batteryIn') / w('solar', 'export')).toBeCloseTo(4, 6);
  expect(l.scale).toBeGreaterThan(0);
});

test('layout: a tiny flow still gets the minimum band thickness', () => {
  const f = allocateFlows({
    solar: 1000,
    gridImport: 3,
    gridExport: 0,
    batteryIn: 0,
    batteryOut: 0,
  });
  const l = layoutSankey(buildSankey(f, splitDevices([], f.home), undefined), box, { minBand: 3 });
  const grid = l.links.find((k) => k.source === 'grid');
  expect(grid?.width).toBeGreaterThanOrEqual(3);
});

test('layout: the bands leaving a node fit inside it, and ports do not overlap', () => {
  const l = layoutSankey(graph(), box);
  for (const n of l.nodes) {
    const outs = l.links.filter((k) => k.source === n.id).sort((a, b) => a.y0 - b.y0);
    const ins = l.links.filter((k) => k.target === n.id).sort((a, b) => a.y1 - b.y1);
    if (outs.length) {
      expect(outs[0].y0).toBeGreaterThanOrEqual(n.y - 0.001);
      expect(outs[outs.length - 1].y0 + outs[outs.length - 1].width).toBeLessThanOrEqual(
        n.y + n.h + 0.001,
      );
      outs
        .slice(1)
        .forEach((k, i) => expect(k.y0).toBeGreaterThanOrEqual(outs[i].y0 + outs[i].width - 0.001));
    }
    if (ins.length) {
      expect(ins[0].y1).toBeGreaterThanOrEqual(n.y - 0.001);
      expect(ins[ins.length - 1].y1 + ins[ins.length - 1].width).toBeLessThanOrEqual(
        n.y + n.h + 0.001,
      );
    }
  }
});

test('layout: many devices are squeezed to fit instead of overflowing', () => {
  const many = Array.from({ length: 14 }, (_, i) => ({
    id: `d${i}`,
    name: `Device ${i}`,
    value: 0.5 + i * 0.1,
  }));
  const f = allocateFlows({ solar: 0, gridImport: 20, gridExport: 0, batteryIn: 0, batteryOut: 0 });
  const l = layoutSankey(
    buildSankey(f, splitDevices(many, f.home)),
    { width: 400, height: 200 },
    { minNode: 20, gap: 8 },
  );
  expect(Math.max(...l.nodes.map((n) => n.y + n.h))).toBeLessThanOrEqual(200.01);
  expect(Math.min(...l.nodes.map((n) => n.y))).toBeGreaterThanOrEqual(-0.01);
});

test('layout: margins reserve room for labels', () => {
  const l = layoutSankey(graph(), box, { marginLeft: 80, marginRight: 90, marginTop: 30 });
  expect(Math.min(...l.nodes.map((n) => n.x))).toBe(80);
  expect(Math.max(...l.nodes.map((n) => n.x + n.w))).toBeCloseTo(box.width - 90, 6);
  expect(Math.min(...l.nodes.map((n) => n.y))).toBeGreaterThanOrEqual(30 - 0.001);
});

test('ordering removes a crossing a fixed order would have', () => {
  const g = {
    nodes: [
      { id: 'a', kind: 'solar' as const, label: 'a', column: 0 as const, rank: 0 },
      { id: 'b', kind: 'grid' as const, label: 'b', column: 0 as const, rank: 1 },
      { id: 'x', kind: 'device' as const, label: 'x', column: 2 as const, rank: 0 },
      { id: 'y', kind: 'device' as const, label: 'y', column: 2 as const, rank: 1 },
    ],
    links: [
      { source: 'a', target: 'y', value: 3, kind: 'solar' as const },
      { source: 'b', target: 'x', value: 3, kind: 'grid' as const },
    ],
  };
  const cols = orderColumns(g);
  expect(cols[2].map((n) => n.id)).toEqual(['y', 'x']);
  expect(cols[0].map((n) => n.id)).toEqual(['a', 'b']);
});

test('ordering is stable when nothing pulls: devices keep their biggest first order', () => {
  const cols = orderColumns(graph());
  const devs = cols[2].filter((n) => n.kind === 'device').map((n) => n.id);
  expect(devs).toEqual(['dev:hp', 'dev:dr']);
});

test('empty and unlinked graphs lay out to nothing', () => {
  expect(layoutSankey({ nodes: [], links: [] }, box)).toEqual({ nodes: [], links: [], scale: 0 });
});

test('ribbon path: starts at the source edge, ends closed, with two cubic curves', () => {
  const p = ribbonPath(10, 20, 110, 80, 6);
  expect(p.startsWith('M10 20C60 20 60 80 110 80V86C60 86 60 26 10 26Z')).toBe(true);
  expect(p.match(/C/g)).toHaveLength(2);
});
