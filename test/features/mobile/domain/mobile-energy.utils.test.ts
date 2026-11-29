import { test } from 'vitest';
import assert from 'node:assert/strict';
import { energyNow, type EStates, type EnergySources } from '@/features/energy/domain/energy.utils';
import {
  breakdown,
  dayBars,
  edgeLook,
  edgePath,
  energyModel,
  energySummary,
  layoutOf,
  pathOfEdge,
  selfSufficiency,
} from '@/features/mobile/domain/mobile-energy.utils';

const st = (state: string, unit?: string, extra: Record<string, unknown> = {}) => ({
  state,
  attributes: { unit_of_measurement: unit, ...extra },
});
const src = (extra: Partial<EnergySources> = {}): EnergySources => ({ currency: 'EUR', ...extra });
const ALL = src({
  solar: 'sensor.s',
  grid: 'sensor.g',
  battery: 'sensor.b',
  batterySoc: 'sensor.soc',
  ev: 'sensor.e',
});
const model = (sources: EnergySources, states: EStates) =>
  energyModel(sources, energyNow(sources, states), states);

test('a sunny afternoon: solar feeds the home and the grid, the battery charges', () => {
  const states: EStates = {
    'sensor.s': st('4000', 'W'),
    'sensor.g': st('-1500', 'W'),
    'sensor.b': st('-800', 'W'),
    'sensor.soc': st('64', '%'),
    'sensor.e': st('0', 'W'),
  };
  const m = model(ALL, states);
  assert.deepEqual(
    m.nodes.map((n) => n.id),
    ['solar', 'grid', 'battery', 'ev', 'home'],
  );
  const byId = Object.fromEntries(m.edges.map((e) => [e.id, e]));
  assert.equal(byId.solar.from, 'solar');
  assert.equal(byId.solar.to, 'home');
  assert.equal(byId.grid.from, 'home'); // exporting
  assert.equal(byId.grid.to, 'grid');
  assert.equal(byId.battery.from, 'home'); // charging
  assert.equal(byId.ev.active, false);
  const bat = m.nodes.find((n) => n.id === 'battery');
  assert.equal(bat?.ring, 0.64);
  assert.equal(bat?.words, 'charging');
  assert.equal(bat?.level, 64);
  assert.equal(m.nodes.find((n) => n.id === 'home')?.value, '1.7 kW');
  assert.equal(m.sufficiency, 100);
});

test('an evening on the grid: importing, battery giving, nothing from solar', () => {
  const states: EStates = {
    'sensor.s': st('0', 'W'),
    'sensor.g': st('600', 'W'),
    'sensor.b': st('900', 'W'),
    'sensor.soc': st('40', '%'),
  };
  const m = model(
    src({ solar: 'sensor.s', grid: 'sensor.g', battery: 'sensor.b', batterySoc: 'sensor.soc' }),
    states,
  );
  const byId = Object.fromEntries(m.edges.map((e) => [e.id, e]));
  assert.equal(byId.grid.from, 'grid');
  assert.equal(byId.battery.from, 'battery');
  assert.equal(byId.battery.to, 'home');
  assert.equal(byId.solar.active, false);
  assert.equal(m.sufficiency, 60); // 900 of 1500 W did not come from the grid
});

test('only the picked sources get a node; the home is always there', () => {
  const m = model(src({ grid: 'sensor.g' }), { 'sensor.g': st('300', 'W') });
  assert.deepEqual(
    m.nodes.map((n) => n.id),
    ['grid', 'home'],
  );
  assert.equal(m.nodes[1].value, '300 W');
});

test('an unreadable sensor shows n/a, dim, and draws no line', () => {
  const m = model(src({ solar: 'sensor.s', grid: 'sensor.g' }), {
    'sensor.s': st('unavailable', 'W'),
    'sensor.g': st('200', 'W'),
  });
  const solar = m.nodes.find((n) => n.id === 'solar');
  assert.equal(solar?.value, 'n/a');
  assert.equal(solar?.ok, false);
  assert.equal(solar?.ring, undefined);
  assert.deepEqual(
    m.edges.map((e) => e.id),
    ['grid'],
  );
  assert.equal(m.nodes.find((n) => n.id === 'home')?.value, 'n/a'); // the sum would be wrong
});

test("the car node shows the car's own charge from the picked sensor", () => {
  const states: EStates = {
    'sensor.e': st('7200', 'W'),
    'sensor.g': st('7200', 'W'),
    'sensor.car': st('55', '%'),
  };
  const m = model(src({ ev: 'sensor.e', grid: 'sensor.g', carSoc: 'sensor.car' }), states);
  const ev = m.nodes.find((n) => n.id === 'ev');
  assert.equal(ev?.ring, 0.55);
  assert.equal(ev?.value, '7.2 kW');
  assert.equal(ev?.words, 'charging');
  assert.equal(ev?.level, 55);
});

test('self-sufficiency needs a grid reading and some use; grid power that only charges the battery is not use', () => {
  const s = (grid: string, bat: string, solar = '0') =>
    energyNow(src({ solar: 'sensor.s', grid: 'sensor.g', battery: 'sensor.b' }), {
      'sensor.s': st(solar, 'W'),
      'sensor.g': st(grid, 'W'),
      'sensor.b': st(bat, 'W'),
    });
  assert.equal(selfSufficiency(s('1000', '0')), 0);
  assert.equal(selfSufficiency(s('0', '0', '1000')), 100);
  assert.equal(selfSufficiency(s('1500', '-1000', '500')), 50); // a 1000 W home; 500 W of the grid power only charges the battery
  assert.equal(selfSufficiency(s('0', '0')), undefined); // no use
  assert.equal(
    selfSufficiency(energyNow(src({ solar: 'sensor.s' }), { 'sensor.s': st('500', 'W') })),
    undefined,
  ); // no grid reading
});

test('a line gets thicker, denser and faster with power, and idle does not move', () => {
  const idle = edgeLook(5);
  const low = edgeLook(100);
  const high = edgeLook(5000);
  assert.equal(idle.dur, 0);
  assert.ok(low.width < high.width);
  assert.ok(low.gap > high.gap);
  assert.ok(low.dur > high.dur && high.dur > 0);
  assert.ok(idle.alpha < low.alpha && low.alpha < high.alpha);
});

test('edge paths start and end outside the node rings and point the way the power runs', () => {
  const l = layoutOf(false);
  const p = pathOfEdge(
    { id: 'solar', from: 'solar', to: 'home', watts: 1000, color: '#fff', active: true },
    l,
  );
  const [x0, y0] = p.d.slice(1).split('Q')[0].split(' ').map(Number);
  assert.ok(Math.hypot(x0 - l.slots.solar.x, y0 - l.slots.solar.y) > l.nodeR);
  assert.ok(p.angle > 0 && p.angle < 90); // top-left to the middle: right and down
  const back = pathOfEdge(
    { id: 'solar', from: 'home', to: 'solar', watts: 1000, color: '#fff', active: true },
    l,
  );
  assert.ok(back.angle < -90 || back.angle > 90);
});

test('edgePath is finite for two points on top of each other', () => {
  const p = edgePath({ x: 10, y: 10 }, 5, { x: 10, y: 10 }, 5);
  assert.match(p.d, /^M-?[\d.]+ -?[\d.]+Q/);
  assert.ok(Number.isFinite(p.angle));
});

test('both layouts keep every node inside the picture', () => {
  for (const [wide, trim] of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ] as const) {
    const l = layoutOf(wide, trim);
    for (const [k, s] of Object.entries(l.slots))
      if (!trim || k === 'grid' || k === 'ev')
        assert.ok(
          s.x - l.nodeR >= 0 && s.x + l.nodeR <= l.w && s.y - l.nodeR >= 0 && s.y + l.nodeR <= l.h,
        );
    assert.ok(l.centre.x + l.centreR <= l.w && l.centre.y + l.centreR <= l.h);
  }
});

test('the breakdown splits supply and use into wholes of 100 %', () => {
  const n = energyNow(ALL, {
    'sensor.s': st('3000', 'W'),
    'sensor.g': st('500', 'W'),
    'sensor.b': st('-1000', 'W'),
    'sensor.soc': st('50', '%'),
    'sensor.e': st('1000', 'W'),
  });
  const b = breakdown(n);
  assert.deepEqual(
    b.supply.map((x) => x.id),
    ['solar', 'grid'],
  );
  assert.ok(Math.abs(b.supply.reduce((a, x) => a + x.share, 0) - 1) < 1e-9);
  assert.deepEqual(
    b.use.map((x) => x.id),
    ['home', 'ev', 'battery'],
  );
  assert.ok(Math.abs(b.use.reduce((a, x) => a + x.share, 0) - 1) < 1e-9);
  assert.deepEqual(breakdown(energyNow(src({ grid: 'sensor.g' }), { 'sensor.g': st('0', 'W') })), {
    supply: [],
    use: [],
  });
});

test("today's bars skip unset counters and call the derived home figure approximate", () => {
  assert.deepEqual(dayBars({}), []);
  const only = dayBars({ importKwh: 4 });
  assert.equal(only.length, 1);
  assert.equal(only[0].share, 1);
  const all = dayBars({ solarKwh: 10, importKwh: 4, exportKwh: 6 });
  assert.deepEqual(
    all.map((b) => b.id),
    ['solar', 'import', 'export', 'home'],
  );
  assert.equal(all[3].kwh, 8);
  assert.equal(all[0].share, 1);
  assert.equal(all[1].share, 0.4);
  assert.equal(dayBars({ solarKwh: 1, importKwh: 0, exportKwh: 5 })[3].kwh, 0); // never negative
});

test('the summary says everything a still picture would', () => {
  const states: EStates = { 'sensor.s': st('2000', 'W'), 'sensor.g': st('300', 'W') };
  const text = energySummary(model(src({ solar: 'sensor.s', grid: 'sensor.g' }), states));
  assert.match(text, /The home uses 2.3 kW/);
  assert.match(text, /Solar 2.0 kW, producing/);
  assert.match(text, /Grid 300 W, importing/);
  assert.match(text, /87 percent self-sufficient/);
});

test('cutting the empty top corners makes the picture shorter and moves the rest up together', () => {
  for (const wide of [false, true]) {
    const full = layoutOf(wide);
    const cut = layoutOf(wide, true);
    const by = full.centre.y - cut.centre.y;
    assert.ok(by > 0 && cut.h === full.h - by);
    assert.equal(full.slots.grid.y - cut.slots.grid.y, by);
    assert.equal(cut.slots.grid.x, full.slots.grid.x);
  }
});
