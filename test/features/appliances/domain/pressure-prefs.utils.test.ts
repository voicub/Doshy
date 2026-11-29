import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cleanPressureHomes } from '@/features/appliances/domain/pressure-prefs.utils';

test('pressure choices are kept per home, and settings saved before homes existed belong to the main home', () => {
  assert.deepEqual(
    cleanPressureHomes({ entity: 'sensor.baro', correct: true, altitudeM: 300, alerts: false }),
    { main: { entity: 'sensor.baro', correct: true, altitudeM: 300, alerts: false } },
  );
  const homes = cleanPressureHomes({
    homes: {
      main: { altitudeM: 10 },
      cabin: { altitudeM: 1400, correct: true },
      'bad id!': { altitudeM: 5 },
    },
  });
  assert.equal(homes.main.altitudeM, 10);
  assert.equal(homes.cabin.altitudeM, 1400);
  assert.equal(homes.cabin.entity, null);
  assert.equal('bad id!' in homes, false);
  assert.deepEqual(cleanPressureHomes('x'), {});
});
