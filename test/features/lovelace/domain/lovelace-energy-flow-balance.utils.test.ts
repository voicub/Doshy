import { expect, test } from 'vitest';
import {
  batteryState,
  gridState,
  resolveBalance,
  type BalanceInput,
  type Flow,
} from '@/features/lovelace/domain/lovelace-energy-flow-balance.utils';

const base: BalanceInput = {
  solar: undefined,
  grid: undefined,
  battery: undefined,
  home: undefined,
  consumers: [],
  consumersInHome: true,
  idleW: 10,
};
const run = (o: Partial<BalanceInput>) => resolveBalance({ ...base, ...o });
const flow = (flows: Flow[], id: string): number => flows.find((f) => f.id === id)?.w ?? -1;

test('sunny day: solar fills the home, charges the battery, the rest is exported', () => {
  const b = run({ solar: 3800, grid: -1900, battery: -500, home: 1400 });
  expect(flow(b.flows, 'solar>home')).toBe(1400);
  expect(flow(b.flows, 'solar>battery')).toBe(500);
  expect(flow(b.flows, 'solar>grid')).toBe(1900);
  expect(flow(b.flows, 'grid>home')).toBe(0);
  expect(b.selfSufficiency).toBe(1);
  expect(b.selfConsumption).toBeCloseTo(0.5);
  expect(b.gridNet).toBe(-1900);
});

test('night: battery then grid supply the home', () => {
  const b = run({ grid: 400, battery: 500, home: 900 });
  expect(flow(b.flows, 'battery>home')).toBe(500);
  expect(flow(b.flows, 'grid>home')).toBe(400);
  expect(b.selfSufficiency).toBeCloseTo(500 / 900);
  expect(b.selfConsumption).toBeNull();
  expect(b.solar).toBeUndefined();
});

test('the grid charges the battery after filling the home', () => {
  const b = run({ solar: 0, grid: 3000, battery: -1000, home: 2000 });
  expect(flow(b.flows, 'grid>home')).toBe(2000);
  expect(flow(b.flows, 'grid>battery')).toBe(1000);
  expect(b.selfSufficiency).toBe(0);
});

test('a battery that discharges more than the home needs exports the rest', () => {
  const b = run({ battery: 3000, grid: -1000, home: 2000 });
  expect(flow(b.flows, 'battery>home')).toBe(2000);
  expect(flow(b.flows, 'battery>grid')).toBe(1000);
});

test('solar charges the battery before the grid does', () => {
  const b = run({ solar: 600, grid: 1400, battery: -800, home: 1200 });
  expect(flow(b.flows, 'solar>home')).toBe(600);
  expect(flow(b.flows, 'grid>home')).toBe(600);
  expect(flow(b.flows, 'grid>battery')).toBe(800);
  expect(flow(b.flows, 'solar>battery')).toBe(0);
});

test('sign conventions: grid positive is import, battery positive is discharge', () => {
  expect(gridState(5)).toBe('import');
  expect(gridState(-5)).toBe('export');
  expect(gridState(0)).toBe('balanced');
  expect(batteryState(5)).toBe('discharging');
  expect(batteryState(-5)).toBe('charging');
  expect(batteryState(0)).toBe('idle');
});

test('one unreadable node is solved from the others', () => {
  const s = run({ solar: null, grid: -1000, battery: 0, home: 500 });
  expect(s.solar).toEqual({ w: 1500, derived: true, guessed: false });
  const g = run({ solar: 2000, grid: null, battery: 0, home: 500 });
  expect(g.grid?.w).toBe(-1500);
  expect(g.grid?.derived).toBe(true);
  const bt = run({ solar: 0, grid: 1000, battery: null, home: 1500 });
  expect(bt.battery?.w).toBe(500);
  const h = run({ solar: 1000, grid: 500, battery: 0, home: null });
  expect(h.home).toEqual({ w: 1500, derived: true, guessed: false });
});

test('a missing home is worked out, a missing grid is derived when it carries something', () => {
  const h = run({ solar: 1000, grid: 500 });
  expect(h.home.w).toBe(1500);
  expect(h.home.derived).toBe(true);
  const g = run({ solar: 2000, home: 500 });
  expect(g.grid).toEqual({ w: -1500, derived: true, guessed: false });
  expect(flow(g.flows, 'solar>grid')).toBe(1500);
  const none = run({ solar: 500, home: 500 });
  expect(none.grid).toBeUndefined();
});

test('with two or more unknowns the unreadable sources count as zero and are marked guessed', () => {
  const b = run({ solar: null, grid: null, home: 1000 });
  expect(b.solar?.w).toBe(0);
  expect(b.solar?.guessed).toBe(true);
  expect(b.grid?.guessed).toBe(true);
  expect(b.selfSufficiency).toBe(0);
  const nothing = run({ solar: null, grid: null, battery: null, home: null });
  expect(nothing.home.w).toBe(0);
  expect(nothing.home.derived).toBe(true);
});

test('NaN and infinite readings are unknown', () => {
  expect(run({ solar: NaN, grid: -1000, home: 500 }).solar?.w).toBe(1500);
  expect(run({ solar: Infinity, grid: -1000, home: 500 }).solar?.derived).toBe(true);
});

test('consumers: inside the home reading, or on top of it', () => {
  const inside = run({
    grid: 1000,
    home: 1000,
    consumers: [{ id: 'ev', w: 400 }],
    consumersInHome: true,
  });
  expect(inside.home.w).toBe(1000);
  expect(flow(inside.flows, 'home>ev')).toBe(400);
  const outside = run({
    grid: 1400,
    home: 1000,
    consumers: [{ id: 'ev', w: 400 }],
    consumersInHome: false,
  });
  expect(outside.home.w).toBe(1400);
  expect(flow(outside.flows, 'grid>home')).toBe(1400);
});

test('the home total is never below what its consumers draw', () => {
  const b = run({ grid: 300, home: 300, consumers: [{ id: 'ev', w: 500 }] });
  expect(b.home.w).toBe(500);
});

test('unreadable and negative consumers count as zero', () => {
  const b = run({
    grid: 100,
    home: 100,
    consumers: [
      { id: 'a', w: null },
      { id: 'b', w: -50 },
      { id: 'c', w: undefined },
    ],
  });
  expect(b.consumers.map((c) => c.w)).toEqual([0, 0, 0]);
});

test('idle threshold and negative solar', () => {
  const b = run({ solar: 5, grid: 8, home: 9, idleW: 10 });
  expect(b.solar?.w).toBe(0);
  expect(b.grid?.w).toBe(0);
  expect(b.home.w).toBe(0);
  expect(run({ solar: -50, grid: 100, home: 100 }).solar?.w).toBe(0);
});

test('self figures are null without a base and clamped to 1', () => {
  expect(run({ solar: 0, home: 0 }).selfSufficiency).toBeNull();
  expect(run({ solar: 5000, grid: -4900, home: 100 }).selfConsumption).toBeCloseTo(0.02);
  expect(run({ solar: 100, home: 100 }).selfSufficiency).toBe(1);
});

test('flows never exceed the power of their ends', () => {
  const b = run({ solar: 1000, grid: -3000, battery: -100, home: 500 });
  const out = b.flows.filter((f) => f.from === 'solar').reduce((a, f) => a + f.w, 0);
  expect(out).toBeLessThanOrEqual(1000);
  expect(b.flows.every((f) => f.w >= 0)).toBe(true);
});
