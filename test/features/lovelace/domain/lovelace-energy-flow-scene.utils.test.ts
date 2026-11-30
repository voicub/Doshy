import { expect, test } from 'vitest';
import { parseFlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  buildScene,
  type SceneEnv,
} from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { Scene } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import { buildNodes } from '@/features/lovelace/domain/lovelace-energy-flow-sources.utils';

const envOf = (
  watts: Record<string, number | null>,
  numbers: Record<string, number> = {},
): SceneEnv => ({
  getWatts: (id) => (id in watts ? watts[id] : null),
  statWatts: () => null,
  getNumber: (id) => (id in numbers ? numbers[id] : null),
});
const scene = (
  cfg: Record<string, unknown>,
  watts: Record<string, number | null>,
  numbers: Record<string, number> = {},
) => {
  const c = parseFlowConfig(cfg);
  return buildScene(c, buildNodes(c, null), envOf(watts, numbers));
};
const node = (s: Scene, key: string) => s.nodes.find((n) => n.key === key);

const DAY = {
  solar: { entity: 's' },
  grid: { entity: 'g' },
  battery: { entity: 'b', soc_entity: 'soc' },
  home: { entity: 'h' },
};

test('a sunny day: signed nodes in the family convention, states, battery level', () => {
  const s = scene(DAY, { s: 3800, g: -1900, b: -500, h: 1400 }, { soc: 62 });
  expect(node(s, 'solar')).toMatchObject({ w: 3800, state: 'active' });
  expect(node(s, 'grid')).toMatchObject({ w: -1900, absW: 1900, state: 'export' });
  expect(node(s, 'battery')).toMatchObject({ w: -500, state: 'charging', soc: 62 });
  expect(node(s, 'home')).toMatchObject({ w: 1400 });
  expect(s.empty).toBe(false);
});

test('inverted sensors flip the sign before anything else', () => {
  const s = scene(
    { ...DAY, grid: { entity: 'g', invert: true }, battery: { entity: 'b', invert: true } },
    { s: 3800, g: 1900, b: 500, h: 1400 },
  );
  expect(node(s, 'grid')?.state).toBe('export');
  expect(node(s, 'battery')?.state).toBe('charging');
});

test('night without solar: no solar node, grid imports, battery discharges', () => {
  const s = scene(
    { grid: DAY.grid, battery: DAY.battery, home: DAY.home },
    { g: 400, b: 500, h: 900 },
  );
  expect(node(s, 'solar')).toBeUndefined();
  expect(node(s, 'grid')?.state).toBe('import');
  expect(node(s, 'battery')?.state).toBe('discharging');
});

test('levels: idle is 0, a busy flow has a higher level than a quiet one', () => {
  const s = scene({ ...DAY, ev: { entity: 'e' } }, { s: 0, g: 2000, b: 0, h: 2100, e: 100 });
  expect(node(s, 'solar')?.level).toBe(0);
  expect(node(s, 'grid')!.level).toBeGreaterThan(node(s, 'ev')!.level);
  expect(node(s, 'ev')!.level).toBeGreaterThan(0);
});

test('the diagram keeps a line from every present node to the home, even idle ones; real flows are kept', () => {
  const s = scene(DAY, { s: 3800, g: -1900, b: -500, h: 1400 });
  const ids = s.flows.map((f) => f.id);
  expect(ids).toContain('solar>home');
  expect(ids).toContain('grid>home');
  expect(ids).toContain('battery>home');
  expect(ids).toContain('solar>grid');
  expect(ids).toContain('solar>battery');
  expect(ids).not.toContain('grid>battery');
  expect(ids).not.toContain('battery>grid');
});

test('flows to nodes that are not drawn are dropped', () => {
  const s = scene({ solar: DAY.solar, home: DAY.home }, { s: 3000, h: 1000 });
  expect(
    s.flows.every(
      (f) => ['solar', 'home', 'grid'].includes(f.from) && ['solar', 'home', 'grid'].includes(f.to),
    ),
  ).toBe(true);
});

test('hub flows are the net flow of every node through the home', () => {
  const s = scene({ ...DAY, ev: { entity: 'e' } }, { s: 3800, g: -1900, b: -500, h: 1400, e: 600 });
  const by = (id: string) => s.hub.find((f) => f.id === id)?.w;
  expect(by('solar>home')).toBe(3800);
  expect(by('home>grid')).toBe(1900);
  expect(by('home>battery')).toBe(500);
  expect(by('home>ev')).toBe(600);
  const night = scene(
    { grid: DAY.grid, battery: DAY.battery, home: DAY.home },
    { g: 400, b: 500, h: 900 },
  );
  expect(night.hub.map((f) => f.id)).toEqual(['grid>home', 'battery>home']);
});

test('consumers: order, idle ones hidden on request, tiny readings settle to zero', () => {
  const cfg = {
    home: DAY.home,
    ev: { entity: 'e' },
    heat_pump: { entity: 'hp' },
    devices: [{ entity: 'd1' }],
  };
  const all = scene(cfg, { h: 2000, e: 0, hp: 500, d1: 4 });
  expect(all.nodes.map((n) => n.key)).toEqual(['home', 'ev', 'heat_pump', 'device1']);
  expect(node(all, 'device1')?.w).toBe(0);
  const hidden = scene({ ...cfg, hide_idle: true }, { h: 2000, e: 0, hp: 500, d1: 4 });
  expect(hidden.nodes.map((n) => n.key)).toEqual(['home', 'heat_pump']);
});

test('missing and unavailable readings are marked guessed; derived ones are marked derived', () => {
  const s = scene(
    { solar: { entity: 's' }, grid: { entity: 'g' }, home: { entity: 'h' } },
    { s: null, g: null, h: 1000 },
  );
  expect(node(s, 'solar')?.guessed).toBe(true);
  expect(node(s, 'grid')?.guessed).toBe(true);
  const d = scene(
    { solar: { entity: 's' }, grid: { entity: 'g' }, home: { entity: 'h' } },
    { s: 2000, g: null, h: 500 },
  );
  expect(node(d, 'grid')).toMatchObject({ derived: true, w: -1500, guessed: false });
});

test('a derived grid appears even without a grid sensor; a quiet one does not', () => {
  const s = scene({ solar: { entity: 's' }, home: { entity: 'h' } }, { s: 2000, h: 500 });
  expect(node(s, 'grid')).toMatchObject({ derived: true, w: -1500 });
  const q = scene({ solar: { entity: 's' }, home: { entity: 'h' } }, { s: 500, h: 500 });
  expect(node(q, 'grid')).toBeUndefined();
});

test('battery level is clamped to 0..100 and null when unreadable', () => {
  expect(node(scene(DAY, { s: 0, g: 0, b: 0, h: 0 }, { soc: 140 }), 'battery')?.soc).toBe(100);
  expect(node(scene(DAY, { s: 0, g: 0, b: 0, h: 0 }, { soc: -4 }), 'battery')?.soc).toBe(0);
  expect(node(scene(DAY, { s: 0, g: 0, b: 0, h: 0 }), 'battery')?.soc).toBeNull();
});

test('no nodes at all is an empty scene', () => {
  const s = scene({}, {});
  expect(s.empty).toBe(true);
});

test('the reference grows with the biggest reading, or follows max_power', () => {
  const small = scene(DAY, { s: 100, g: 0, b: 0, h: 100 });
  const big = scene(DAY, { s: 12000, g: 0, b: 0, h: 12000 });
  expect(big.reference).toBeGreaterThan(small.reference);
  expect(scene({ ...DAY, max_power: 9000 }, { s: 100, g: 0, b: 0, h: 100 }).reference).toBe(9000);
});
