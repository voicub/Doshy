import { expect, test } from 'vitest';
import {
  sankeyLayout,
  type SankeyInput,
} from '@/features/lovelace/domain/lovelace-energy-flow-sankey.utils';

const input = (o: Partial<SankeyInput> = {}): SankeyInput => ({
  width: 400,
  height: 300,
  gutter: 60,
  columns: [
    [
      { id: 'solar', w: 3000 },
      { id: 'grid', w: 1000 },
    ],
    [
      { id: 'home', w: 3500 },
      { id: 'export', w: 500 },
    ],
  ],
  links: [
    { id: 'solar>home', from: 'solar', to: 'home', w: 2500 },
    { id: 'solar>export', from: 'solar', to: 'export', w: 500 },
    { id: 'grid>home', from: 'grid', to: 'home', w: 1000 },
  ],
  ...o,
});

test('bars: columns left to right inside the gutters, height follows power', () => {
  const l = sankeyLayout(input());
  const bar = (id: string) => l.bars.find((b) => b.id === id)!;
  expect(bar('solar').x).toBe(60);
  expect(bar('home').x).toBe(400 - 60 - 12);
  expect(bar('solar').h / bar('grid').h).toBeCloseTo(3);
  expect(bar('solar').h + bar('grid').h).toBeLessThanOrEqual(300);
  expect(l.scale).toBeGreaterThan(0);
});

test('bands: thickness follows power and stays inside both bars', () => {
  const l = sankeyLayout(input());
  const band = (id: string) => l.bands.find((b) => b.id === id)!;
  expect(band('solar>home').thickness / band('grid>home').thickness).toBeCloseTo(2.5);
  for (const b of l.bands) {
    const from = l.bars.find((x) => x.id === b.from)!;
    const to = l.bars.find((x) => x.id === b.to)!;
    expect(b.thickness).toBeLessThanOrEqual(Math.min(from.h, to.h) + 1e-9);
    expect(b.d.startsWith('M')).toBe(true);
    expect(b.area.endsWith('Z')).toBe(true);
    expect(b.y0).toBeGreaterThanOrEqual(from.y);
    expect(b.y1).toBeLessThanOrEqual(to.y + to.h);
  }
});

test('bands leaving one bar do not overlap each other', () => {
  const l = sankeyLayout(input());
  const out = l.bands.filter((b) => b.from === 'solar').sort((a, b) => a.y0 - b.y0);
  expect(out[0].y0 + out[0].thickness / 2).toBeLessThanOrEqual(
    out[1].y0 - out[1].thickness / 2 + 1e-9,
  );
});

test('nodes and links without power are left out; no power at all gives nothing', () => {
  const l = sankeyLayout(
    input({
      columns: [
        [
          { id: 'solar', w: 0 },
          { id: 'grid', w: 1000 },
        ],
        [{ id: 'home', w: 1000 }],
      ],
      links: [
        { id: 'g', from: 'grid', to: 'home', w: 1000 },
        { id: 's', from: 'solar', to: 'home', w: 0 },
      ],
    }),
  );
  expect(l.bars.map((b) => b.id).sort()).toEqual(['grid', 'home']);
  expect(l.bands).toHaveLength(1);
  const empty = sankeyLayout(
    input({ columns: [[{ id: 'a', w: 0 }], [{ id: 'b', w: 0 }]], links: [] }),
  );
  expect(empty.bars).toEqual([]);
  expect(empty.bands).toEqual([]);
});

test('links to unknown nodes are ignored; a tiny flow still gets a visible band and bar', () => {
  const l = sankeyLayout(
    input({
      links: [
        { id: 'x', from: 'nope', to: 'home', w: 10 },
        { id: 'tiny', from: 'grid', to: 'export', w: 1 },
      ],
    }),
  );
  expect(l.bands.map((b) => b.id)).toEqual(['tiny']);
  expect(l.bands[0].thickness).toBeGreaterThanOrEqual(1.5);
  const tinyBars = sankeyLayout(
    input({
      columns: [
        [
          { id: 'big', w: 10000 },
          { id: 'tiny', w: 1 },
        ],
        [{ id: 'sink', w: 10001 }],
      ],
      links: [],
    }),
  );
  expect(tinyBars.bars.find((b) => b.id === 'tiny')!.h).toBeGreaterThanOrEqual(4);
});

test('three columns: the middle one sits between; a single column sits at the left gutter', () => {
  const l = sankeyLayout(
    input({ columns: [[{ id: 'a', w: 1 }], [{ id: 'b', w: 1 }], [{ id: 'c', w: 1 }]], links: [] }),
  );
  const xs = l.bars.map((b) => b.x);
  expect(xs[1]).toBeCloseTo((xs[0] + xs[2]) / 2);
  const one = sankeyLayout(input({ columns: [[{ id: 'a', w: 1 }]], links: [] }));
  expect(one.bars[0].x).toBe(60);
});

test('bars are centred vertically in their column', () => {
  const l = sankeyLayout(
    input({ columns: [[{ id: 'a', w: 100 }], [{ id: 'b', w: 100 }]], links: [], height: 200 }),
  );
  const a = l.bars[0];
  expect(a.y + a.h / 2).toBeCloseTo(100);
});
