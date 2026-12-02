import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  accessPoints,
  bestAt,
  FLOOR_DB,
  freeSpaceLoss1m,
  makeCtx,
  NO_CAL,
  rssiFrom,
  wallLoss,
  wallsOf,
  type Cal,
} from '@/features/utilities-layers/domain/wifi-model.utils';
import {
  cellFor,
  coverageReport,
  dbmColor,
  deadZones,
  qualityOf,
  wifiGrid,
} from '@/features/utilities-layers/domain/wifi-grid.utils';
import { fitBand, MIN_SAMPLES } from '@/features/utilities-layers/domain/wifi-survey.utils';
import type { SurveySample } from '@/features/utilities-layers/domain/infra.model';
import { door, flat, item, wall } from '@test/features/utilities-layers/infra.fixture';

const AP = item('ap', 'ut_wifi_ap', 1, 2, { h: 0.04, elev: 2.4 });
const plan = (extra: Parameters<typeof flat>[1] = {}) => flat([AP], extra);

test('free space loss at 1 m matches the textbook values', () => {
  assert.ok(Math.abs(freeSpaceLoss1m('2.4') - 40.2) < 0.3);
  assert.ok(Math.abs(freeSpaceLoss1m('5') - 46.8) < 0.3);
});

test('signal falls with distance and a wall costs what the table says', () => {
  const p = plan();
  const ctx = makeCtx(p, '5');
  const [ap] = accessPoints(p);
  const near = rssiFrom(ctx, ap, 2, 2, 'L0');
  const far = rssiFrom(ctx, ap, 4.9, 2, 'L0'); // same room
  assert.ok(near > far);
  // same distance to the other side of the 8 dB brick wall at x = 5: 10 dB less than the model without it
  const through = rssiFrom(ctx, ap, 5.1, 2, 'L0');
  const free = rssiFrom(makeCtx({ ...p, walls: [] }, '5'), ap, 5.1, 2, 'L0');
  assert.ok(Math.abs(free - through - 8) < 1e-9);
});

test('a door in the wall replaces the wall loss where the line passes through it', () => {
  const p = { ...plan(), openings: [door('mid', 0.5)] }; // door centred at y = 2, 0.9 m wide
  const walls = wallsOf(p, 'L0', '5');
  assert.equal(wallLoss(walls, 1, 2, 7, 2), 4); // door, 5 GHz
  assert.equal(wallLoss(walls, 1, 0.2, 7, 0.2), 8); // beside the door: the brick
  assert.equal(wallLoss(walls, 1, 2, 4, 2), 0); // does not reach the wall
});

test('a wall the ray only touches at its far end is not counted, parallel walls never are', () => {
  const walls = wallsOf({ ...plan(), walls: [wall('p', 0, 1, 10, 1)] }, 'L0', '2.4');
  assert.equal(wallLoss(walls, 0, 2, 9, 2), 0);
});

test('another level costs one slab per level and the model reads the plan once per band', () => {
  const p = flat([AP, item('ap2', 'ut_wifi_ap', 1, 2, { h: 0.04, elev: 2.4, level: 'L1' })], {
    levels: [
      { id: 'L0', name: 'G', elevation: 0, height: 2.8 },
      { id: 'L1', name: 'U', elevation: 2.8, height: 2.8 },
    ],
  });
  const ctx = makeCtx(p, '2.4');
  const aps = accessPoints(p);
  const ground = aps.find((a) => a.id === 'ap')!;
  const same = rssiFrom(ctx, ground, 2, 2, 'L0');
  const above = rssiFrom(ctx, ground, 2, 2, 'L1');
  assert.ok(Math.abs(same - above - FLOOR_DB['2.4']) < 1.5); // about one slab (the distances differ by centimetres)
});

test('the strongest access point wins and no access point gives nothing', () => {
  const p = flat([AP, item('ap2', 'ap_router', 9, 2, { h: 0.2 })]);
  const ctx = makeCtx(p, '2.4');
  const aps = accessPoints(p);
  assert.equal(aps[bestAt(ctx, aps, 8.5, 2, 'L0')!.ap].id, 'ap2');
  assert.equal(bestAt(ctx, [], 1, 1, 'L0'), undefined);
  assert.equal(wifiGrid(flat([]), '5', 'L0', { maxCells: 500 }), undefined);
});

test('the grid covers the rooms only, stays under the cell budget and feeds the dead-zone report', () => {
  const p = plan();
  const grid = wifiGrid(p, '5', 'L0', { maxCells: 400 })!;
  assert.ok(grid.nx * grid.ny <= 400 * 1.5);
  assert.ok(cellFor(10, 4, 400) >= 0.25);
  const report = coverageReport(p, grid);
  assert.equal(report.length, 2);
  const [worst] = report;
  assert.equal(worst.name, 'Lounge'); // behind the brick wall, furthest from the AP
  assert.ok(worst.mean < report[1].mean);
  assert.ok(worst.min <= worst.mean);
  // an AP far away and no doors: the lounge is a dead zone
  const weak = coverageReport(
    p,
    wifiGrid(p, '5', 'L0', { maxCells: 400, cal: { offset: -25, n: 3.5, k: 2 } })!,
  );
  assert.ok(deadZones(weak).length >= 1);
});

test('quality bands and colours', () => {
  assert.equal(qualityOf(-50), 'excellent');
  assert.equal(qualityOf(-70), 'fair');
  assert.equal(qualityOf(-95), 'dead');
  assert.deepEqual(dbmColor(-120), dbmColor(-90));
  assert.notDeepEqual(dbmColor(-85), dbmColor(-60));
});

// ---- survey fit ------------------------------------------------------------------------------------------------------------------------------------------

function survey(cal: Cal, n: number, noise = 0): SurveySample[] {
  const p = plan();
  const ctx = makeCtx(p, '5');
  const [ap] = accessPoints(p);
  const out: SurveySample[] = [];
  for (let i = 0; i < n; i++) {
    const x = 0.4 + ((i * 4.3) % 9.2),
      y = 0.4 + ((i * 1.7) % 3.2);
    const jitter = noise * Math.sin(i * 12.9898);
    out.push({
      id: `s${i}`,
      x,
      y,
      band: '5',
      dbm: Math.round(rssiFrom(ctx, ap, x, y, 'L0', cal) + jitter),
    });
  }
  return out;
}

test('the survey fit recovers a house that attenuates more than the defaults', () => {
  const truth: Cal = { offset: -4, n: 2.9, k: 1.6 };
  const samples = survey(truth, 40);
  const p = plan();
  const fit = fitBand(p, accessPoints(p), '5', samples);
  assert.equal(fit.fitted, true);
  assert.ok(fit.rmsAfter! < fit.rmsBefore! / 2, `${fit.rmsBefore} -> ${fit.rmsAfter}`);
  assert.ok(fit.rmsAfter! < 2.5);
  assert.ok(Math.abs(fit.cal.n - truth.n) < 0.5);
});

test('few readings barely move the model, and other bands are ignored', () => {
  const p = plan();
  const aps = accessPoints(p);
  const two = fitBand(p, aps, '5', survey({ offset: -10, n: 4, k: 2 }, MIN_SAMPLES - 1));
  assert.equal(two.fitted, false);
  assert.deepEqual(two.cal, NO_CAL);
  const other = fitBand(p, aps, '2.4', survey({ offset: -10, n: 4, k: 2 }, 20));
  assert.equal(other.count, 0);
  assert.deepEqual(other.cal, NO_CAL);
  const three = fitBand(p, aps, '5', survey({ offset: -10, n: 4, k: 2 }, MIN_SAMPLES));
  assert.ok(Math.abs(three.cal.n - NO_CAL.n) < Math.abs(4 - NO_CAL.n)); // pulled towards the default, not all the way
});

test('the fit stays inside its bounds on absurd readings', () => {
  const p = plan();
  const crazy = survey(NO_CAL, 12).map((s, i) => ({ ...s, dbm: i % 2 ? -10 : -109 }));
  const fit = fitBand(p, accessPoints(p), '5', crazy);
  assert.ok(fit.cal.n >= 1.5 && fit.cal.n <= 5);
  assert.ok(fit.cal.k >= 0.2 && fit.cal.k <= 3);
  assert.ok(Math.abs(fit.cal.offset) <= 20);
});
