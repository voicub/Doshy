import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { capacityLine, extraFacts, headerFacts } from '@/features/racks/domain/rack-header.utils';
import type { RackStats } from '@/features/racks/domain/rack-stats.utils';

const base: RackStats = {
  capacity: 42,
  usedU: 23,
  freeU: 19,
  devices: 9,
  power: { watts: 410.4, measured: 3, estimated: 0, unknown: 0 },
  btuh: 1400,
  maxTempC: 31.2,
  poeBudgetW: 0,
  ups: [],
};

describe('capacity line', () => {
  test('says used rows, watts and the highest temperature', () => {
    assert.equal(capacityLine(headerFacts(base)), '23 of 42U used, 410 W, 31 C max');
  });

  test('a draw that is only declared says it is estimated, a mix says partly', () => {
    const est = headerFacts({
      ...base,
      power: { watts: 380, measured: 0, estimated: 4, unknown: 0 },
    });
    assert.equal(capacityLine(est), '23 of 42U used, 380 W estimated, 31 C max');
    const mix = headerFacts({
      ...base,
      power: { watts: 380, measured: 1, estimated: 3, unknown: 0 },
    });
    assert.match(capacityLine(mix), /380 W partly estimated/);
  });

  test('nothing is said about a draw or a temperature nobody knows', () => {
    const none = headerFacts({
      ...base,
      power: { watts: 0, measured: 0, estimated: 0, unknown: 2 },
      maxTempC: undefined,
    });
    assert.equal(capacityLine(none), '23 of 42U used');
  });
});

describe('extra facts', () => {
  test('PoE, weight against the rating and the UPS runtime', () => {
    const f = headerFacts({
      ...base,
      poeBudgetW: 370,
      poeUsedW: 118.6,
      kg: 84,
      maxKg: 800,
      ups: [{ id: 'u', runtimeMin: 42, source: 'sensor' }],
    });
    assert.deepEqual(extraFacts(f), [
      { label: 'PoE', text: '119 of 370 W' },
      { label: 'Weight', text: '84 of 800 kg' },
      { label: 'UPS', text: '42 min left' },
    ]);
  });

  test('a UPS runtime worked out from the declared battery says it is estimated', () => {
    const f = headerFacts({ ...base, ups: [{ id: 'u', runtimeMin: 194, source: 'estimate' }] });
    assert.deepEqual(extraFacts(f), [{ label: 'UPS', text: '3 h 14 min left, estimated' }]);
  });

  test('a rack with none of them has no extra line', () => {
    assert.deepEqual(extraFacts(headerFacts(base)), []);
  });

  test('flat facts compare equal for the same numbers (what the selector relies on)', () => {
    assert.deepEqual(headerFacts(base), headerFacts({ ...base }));
  });
});
