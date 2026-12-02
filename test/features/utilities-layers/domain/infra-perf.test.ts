import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import { addCircuit, assign } from '@/features/utilities-layers/domain/circuits.utils';
import { allPaths } from '@/features/utilities-layers/domain/circuits-route.utils';
import { wifiGrid, coverageReport } from '@/features/utilities-layers/domain/wifi-grid.utils';
import { item, wall } from '@test/features/utilities-layers/infra.fixture';

// A big house: 6 x 5 rooms of 4 x 4 m on one level, a wall around each, four access points and 300 sockets on 20 circuits.
function bigHouse(): Plan {
  const rooms: Plan['rooms'] = [];
  const walls: Plan['walls'] = [];
  const items: Plan['items'] = [item('box', 'lv_fuse_box', 0.2, 0.1, { h: 1.72 })];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 5; j++) {
      const x = i * 4,
        y = j * 4;
      rooms.push({
        id: `r${i}-${j}`,
        name: `Room ${i}-${j}`,
        x,
        y,
        w: 4,
        h: 4,
        color: '#fff',
        floor: 'wood',
      });
      walls.push(
        wall(`a${i}-${j}`, x, y, x + 4, y, 'brick'),
        wall(`b${i}-${j}`, x, y, x, y + 4, 'concrete'),
      );
      for (let k = 0; k < 10; k++)
        items.push(item(`s${i}-${j}-${k}`, 'ut_socket', x + 0.4 + k * 0.3, y + 0.2));
    }
  for (const [x, y] of [
    [2, 2],
    [22, 2],
    [2, 18],
    [22, 18],
  ])
    items.push(item(`ap${x}-${y}`, 'ut_wifi_ap', x, y, { h: 0.04, elev: 2.4 }));
  return { walls, openings: [], rooms, items };
}

test('the Wi-Fi grid of a 24 x 20 m house with 60 walls at the richest tier stays fast', () => {
  const plan = bigHouse();
  const t0 = performance.now();
  const grid = wifiGrid(plan, '5', 'L0', { maxCells: 3600 })!;
  const report = coverageReport(plan, grid);
  const ms = performance.now() - t0;
  assert.equal(report.length, 30);
  assert.ok(grid.nx * grid.ny <= 3600 * 1.5);
  assert.ok(ms < 1500, `${Math.round(ms)} ms`);
});

test('300 sockets on 20 circuits make their runs quickly', () => {
  let plan = bigHouse();
  for (let c = 0; c < 20; c++) plan = addCircuit(plan, { id: `c${c}`, name: `C${c}` });
  const sockets = plan.items.filter((i) => i.kind === 'ut_socket').map((i) => i.id);
  sockets.forEach((id, n) => (plan = assign(plan, `c${n % 20}`, { items: [id] })));
  const t0 = performance.now();
  const paths = allPaths(plan);
  const ms = performance.now() - t0;
  assert.equal(paths.length, 300);
  assert.ok(ms < 1500, `${Math.round(ms)} ms`);
});
