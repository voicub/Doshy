import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  CALM_BEND,
  LIGHT_BEND,
  LIGHT_SWAY_MS,
  swayEveryMs,
} from '@/features/vegetation/domain/sway-pace.utils';
import { windBend } from '@/features/weather/domain/wind.utils';

test('dead calm and the stir of a light air ask for no frames', () => {
  assert.equal(swayEveryMs(0), null);
  assert.equal(swayEveryMs(0.03), null, 'the stir that keeps crowns from being frozen');
  assert.equal(swayEveryMs(CALM_BEND), null);
  assert.equal(swayEveryMs(windBend(0.2, 0)), null, '0.2 m/s is still calm air');
});

test('a light breeze sways at 20 a second, a stronger wind at the tier ambient rate', () => {
  assert.equal(swayEveryMs(windBend(1.6, 0)), LIGHT_SWAY_MS, 'a light breeze (Beaufort 2)');
  assert.equal(swayEveryMs(LIGHT_BEND - 0.001), LIGHT_SWAY_MS);
  assert.equal(swayEveryMs(LIGHT_BEND), 0);
  assert.equal(swayEveryMs(windBend(9, 0.5)), 0, 'a windy day');
  assert.equal(swayEveryMs(1), 0);
});

test('the thresholds sit where the comments say: calm under about 0.3 m/s, light under about 3 m/s', () => {
  assert.ok(windBend(0.27, 0) <= CALM_BEND + 0.01 && windBend(0.5, 0) > CALM_BEND);
  assert.ok(windBend(3.2, 0) >= LIGHT_BEND - 0.01 && windBend(2.5, 0) < LIGHT_BEND);
});
