import { expect, test } from 'vitest';
import {
  liveSankeyInput,
  periodSankeyInput,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey-data.utils';

test('a period: flows by bucket, device totals, names from the entity when the device has none', () => {
  const r = periodSankeyInput(
    {
      solar: [0, 6],
      gridImport: [2, 0],
      gridExport: [0, 4],
      batteryOut: [0, 0],
      batteryIn: [0, 0],
      devices: [
        { id: 'sensor.hp', name: 'Heat pump', values: [1, 0.5] },
        { id: 'sensor.dryer', values: [0, 0.25, -3, Number.NaN] },
      ],
    },
    2,
    (id) => `name of ${id}`,
  );
  expect(r.flows.home).toBe(4);
  expect(r.flows.gridToHome).toBe(2);
  expect(r.flows.solarToHome).toBe(2);
  expect(r.flows.solarToGrid).toBe(4);
  expect(r.devices).toEqual([
    { id: 'sensor.hp', name: 'Heat pump', value: 1.5 },
    { id: 'sensor.dryer', name: 'name of sensor.dryer', value: 0.25 },
  ]);
});

test('live: watts allocated like energy, device power next to it', () => {
  const r = liveSankeyInput(
    { solar: 2650, grid: -1170, battery: 620, devices: [{ id: 'sensor.hp', value: 540 }], ids: [] },
    () => 'Heat pump',
  );
  // home = 0 + 2650 + 620 - 1170 - 0 = 2100
  // solar covers the home first (2100), 550 is left for the grid, the rest of the export must come from the battery (620)
  expect(r.flows.home).toBe(2100);
  expect(r.flows.solarToHome).toBe(2100);
  expect(r.flows.solarToGrid).toBe(550);
  expect(r.flows.batteryToGrid).toBe(620);
  expect(r.flows.batteryToHome).toBe(0);
  expect(r.devices).toEqual([{ id: 'sensor.hp', name: 'Heat pump', value: 540 }]);
});
