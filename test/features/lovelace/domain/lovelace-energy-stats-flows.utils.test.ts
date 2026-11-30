import { expect, test } from 'vitest';
import {
  allocateFlows,
  batteryInOf,
  batteryOutOf,
  gridExportOf,
  gridImportOf,
  selfConsumption,
  selfSufficiency,
  solarOf,
  splitDevices,
  sumFlows,
  ZERO_FLOWS,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';

const input = (o: Partial<Parameters<typeof allocateFlows>[0]>) => ({
  solar: 0,
  gridImport: 0,
  gridExport: 0,
  batteryOut: 0,
  batteryIn: 0,
  ...o,
});
const near = (f: object, want: Record<string, number>) => {
  for (const [k, v] of Object.entries(want))
    expect((f as Record<string, number>)[k], k).toBeCloseTo(v, 9);
};

test('solar and grid only: home use, self-sufficiency and self-consumption by hand', () => {
  // solar 10, imported 1, exported 3 -> home = 1 + 10 - 3 = 8; the grid fed 1, solar 7, 3 left for the grid
  const f = allocateFlows(input({ solar: 10, gridImport: 1, gridExport: 3 }));
  near(f, {
    home: 8,
    gridToHome: 1,
    solarToHome: 7,
    solarToGrid: 3,
    solarToBattery: 0,
    batteryToHome: 0,
    batteryToGrid: 0,
    gridToBattery: 0,
  });
  expect(selfSufficiency(f)).toBeCloseTo(7 / 8, 9);
  expect(selfConsumption(f)).toBeCloseTo(0.7, 9);
});

test('no solar: everything from the grid, self-sufficiency 0, no self-consumption to speak of', () => {
  const f = allocateFlows(input({ gridImport: 12 }));
  near(f, { home: 12, gridToHome: 12, solarToHome: 0 });
  expect(selfSufficiency(f)).toBe(0);
  expect(selfConsumption(f)).toBeNull();
});

test('no export: all solar is used', () => {
  const f = allocateFlows(input({ solar: 5, gridImport: 3 }));
  near(f, { home: 8, solarToHome: 5, gridToHome: 3, solarToGrid: 0 });
  expect(selfConsumption(f)).toBe(1);
  expect(selfSufficiency(f)).toBeCloseTo(5 / 8, 9);
});

test('a battery that charges from the sun and discharges into the home', () => {
  // solar 10, battery charged 4 and discharged 2, imported 5, exported 3 -> home = 5 + 10 + 2 - 3 - 4 = 10
  const f = allocateFlows(
    input({ solar: 10, gridImport: 5, gridExport: 3, batteryIn: 4, batteryOut: 2 }),
  );
  near(f, {
    home: 10,
    gridToHome: 5,
    solarToHome: 5,
    batteryToHome: 0,
    solarToBattery: 4,
    solarToGrid: 1,
    batteryToGrid: 2,
    gridToBattery: 0,
  });
  // conservation: sources = solar + battery out + import = 17, sinks = home + export + battery in = 10 + 3 + 4
  expect(solarOf(f) + batteryOutOf(f) + gridImportOf(f)).toBeCloseTo(17, 9);
  expect(gridExportOf(f) + batteryInOf(f) + f.home).toBeCloseTo(17, 9);
});

test('a battery that covers the evening: discharge feeds the home before the export', () => {
  // no solar left, imported 2, battery gives 3 -> home 5
  const f = allocateFlows(input({ gridImport: 2, batteryOut: 3 }));
  near(f, { home: 5, gridToHome: 2, batteryToHome: 3, batteryToGrid: 0 });
  expect(selfSufficiency(f)).toBeCloseTo(0.6, 9);
});

test('charging from the grid', () => {
  const f = allocateFlows(input({ gridImport: 6, batteryIn: 4 }));
  near(f, { home: 2, gridToHome: 2, gridToBattery: 4, solarToBattery: 0 });
});

test('measurements that do not add up never create energy', () => {
  // export 9 but solar only 4: the export is capped at what could feed it
  const f = allocateFlows(input({ solar: 4, gridExport: 9 }));
  near(f, { home: 0, solarToGrid: 4, solarToHome: 0 });
  expect(selfSufficiency(f)).toBeNull(); // the home used nothing
});

test('negative, NaN and infinite readings count as zero', () => {
  const f = allocateFlows(
    input({
      solar: -5,
      gridImport: Number.NaN,
      gridExport: Infinity,
      batteryOut: -1,
      batteryIn: -2,
    }),
  );
  expect(f.home).toBe(0);
  const g = allocateFlows(input({ solar: 3, gridImport: 2 }));
  expect(g.home).toBe(5);
});

test('everything zero gives zero flows and null shares', () => {
  const f = allocateFlows(input({}));
  expect(f).toEqual(ZERO_FLOWS);
  expect(selfSufficiency(f)).toBeNull();
  expect(selfConsumption(f)).toBeNull();
});

test('summing buckets: a sunny noon and a dark evening keep their own balance', () => {
  const noon = allocateFlows(input({ solar: 6, gridExport: 4 })); // home 2 from solar, 4 exported
  const evening = allocateFlows(input({ gridImport: 3 })); // home 3 from the grid
  const day = sumFlows([noon, evening]);
  near(day, { home: 5, solarToHome: 2, solarToGrid: 4, gridToHome: 3 });
  expect(selfSufficiency(day)).toBeCloseTo(2 / 5, 9);
  // the same totals allocated at once would hide the evening import behind the noon export
  const lumped = allocateFlows(input({ solar: 6, gridExport: 4, gridImport: 3 }));
  expect(selfSufficiency(lumped)).toBeCloseTo(2 / 5, 9);
  expect(sumFlows([])).toEqual(ZERO_FLOWS);
});

test('splitDevices: biggest first, the rest of the home is "other"', () => {
  const s = splitDevices(
    [
      { id: 'a', name: 'Dryer', value: 1 },
      { id: 'b', name: 'Heat pump', value: 3 },
      { id: 'c', name: 'Nothing', value: 0 },
    ],
    10,
  );
  expect(s.devices.map((d) => d.id)).toEqual(['b', 'a']);
  expect(s.other).toBeCloseTo(6, 9);
});

test('splitDevices: small devices and the ones beyond the maximum join other', () => {
  const list = [
    { id: 'a', name: 'A', value: 4 },
    { id: 'b', name: 'B', value: 3 },
    { id: 'c', name: 'C', value: 0.1 },
    { id: 'd', name: 'D', value: 2 },
  ];
  const s = splitDevices(list, 10, { minShare: 0.05 });
  expect(s.devices.map((d) => d.id)).toEqual(['a', 'b', 'd']);
  expect(s.other).toBeCloseTo(1, 9);
  const m = splitDevices(list, 10, { max: 2 });
  expect(m.devices.map((d) => d.id)).toEqual(['a', 'b']);
  expect(m.other).toBeCloseTo(3, 9);
});

test('splitDevices: devices that add up to more than the home are scaled to fit it', () => {
  const s = splitDevices(
    [
      { id: 'a', name: 'A', value: 6 },
      { id: 'b', name: 'B', value: 6 },
    ],
    8,
  );
  expect(s.devices.map((d) => d.value)).toEqual([4, 4]);
  expect(s.other).toBe(0);
  expect(splitDevices([{ id: 'a', name: 'A', value: Number.NaN }], 5)).toEqual({
    devices: [],
    other: 5,
  });
  expect(splitDevices([], 0)).toEqual({ devices: [], other: 0 });
});
