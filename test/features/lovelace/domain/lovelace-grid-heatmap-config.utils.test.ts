import { expect, test } from 'vitest';
import { HEATMAP_SPEC } from '@/features/lovelace/domain/doshy-heatmap.spec';
import {
  autoAggregate,
  autoStatistic,
  cleanSteps,
  heatSettings,
  rangeLabel,
} from '@/features/lovelace/domain/lovelace-grid-heatmap-config.utils';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';
import { statesOf, ent } from '@test/support/lovelace-fixtures';

test('defaults', () => {
  expect(heatSettings({}, undefined)).toEqual({
    mode: 'calendar',
    range: 'months',
    count: 6,
    days: 28,
    weekStart: 'monday',
    source: 'statistics',
    statistic: 'mean',
    aggregate: 'mean',
    countState: '',
    scale: 'sequential',
    levels: 0,
    curve: 'linear',
    steps: [],
    shape: 'square',
    cellSize: 0,
    gap: 3,
  });
});

test('auto statistic is change for counters and mean otherwise', () => {
  expect(autoStatistic('total_increasing')).toBe('change');
  expect(autoStatistic('total')).toBe('change');
  expect(autoStatistic('measurement')).toBe('mean');
  expect(autoStatistic(undefined)).toBe('mean');
  expect(heatSettings({}, 'total_increasing').statistic).toBe('change');
  expect(heatSettings({ statistic: 'max' }, 'total_increasing').statistic).toBe('max');
  expect(heatSettings({ statistic: 'bogus' }, 'measurement').statistic).toBe('mean');
});

test('counting a state forces history and the count aggregate', () => {
  const s = heatSettings({ count_state: ' on ', source: 'statistics' }, undefined);
  expect(s.source).toBe('history');
  expect(s.countState).toBe('on');
  expect(s.aggregate).toBe('count');
  expect(autoAggregate('')).toBe('mean');
  expect(heatSettings({ count_state: 'on', aggregate: 'sum' }, undefined).aggregate).toBe('sum');
});

test('counts and sizes are clamped, unknown words fall back', () => {
  expect(heatSettings({ count: 99, range: 'weeks' }, undefined).count).toBe(53);
  expect(heatSettings({ count: 99, range: 'months' }, undefined).count).toBe(24);
  expect(heatSettings({ count: 99, mode: 'month' }, undefined).count).toBe(24);
  expect(heatSettings({ count: 0 }, undefined).count).toBe(1);
  expect(heatSettings({ count: Number.NaN }, undefined).count).toBe(6);
  expect(heatSettings({ days: 9999 }, undefined).days).toBe(365);
  expect(heatSettings({ levels: 99 }, undefined).levels).toBe(9);
  expect(heatSettings({ cell_gap: -4 }, undefined).gap).toBe(0);
  expect(heatSettings({ cell_size: 500 }, undefined).cellSize).toBe(120);
  expect(
    heatSettings(
      { mode: 'weird', scale: 'weird', curve: 'weird', cell_shape: 'weird', week_start: 'weird' },
      undefined,
    ),
  ).toMatchObject({
    mode: 'calendar',
    scale: 'sequential',
    curve: 'linear',
    shape: 'square',
    weekStart: 'monday',
  });
});

test('a steps scale without valid steps becomes sequential', () => {
  expect(heatSettings({ scale: 'steps' }, undefined).scale).toBe('sequential');
  expect(
    heatSettings({ scale: 'steps', steps: [{ from: 'x', color: 'red' }] }, undefined).scale,
  ).toBe('sequential');
  expect(
    heatSettings({ scale: 'steps', steps: [{ from: 1, color: 'red' }] }, undefined).scale,
  ).toBe('steps');
});

test('cleanSteps keeps valid rows in order', () => {
  expect(
    cleanSteps([
      { from: 10, color: 'b', label: 'high' },
      { from: '5', color: 'a' },
      { from: 3 },
      null,
      'x',
      { from: 1, color: '' },
    ]),
  ).toEqual([
    { from: 5, color: 'a' },
    { from: 10, color: 'b', label: 'high' },
  ]);
  expect(cleanSteps(undefined)).toEqual([]);
});

test('rangeLabel words the period', () => {
  expect(rangeLabel({ mode: 'calendar', range: 'months', count: 6, days: 28 })).toBe(
    'Last 6 months',
  );
  expect(rangeLabel({ mode: 'calendar', range: 'weeks', count: 1, days: 28 })).toBe('Last 1 week');
  expect(rangeLabel({ mode: 'calendar', range: 'year', count: 6, days: 28 })).toBe('Last 365 days');
  expect(rangeLabel({ mode: 'hours', range: 'months', count: 6, days: 28 })).toBe(
    'Last 28 days by hour',
  );
  expect(rangeLabel({ mode: 'month', range: 'months', count: 3, days: 28 })).toBe('Last 3 months');
});

test('the spec validates good configs and explains bad ones', () => {
  expect(
    validateConfig(HEATMAP_SPEC, { type: 'custom:doshy-heatmap', entity: 'sensor.energy' }),
  ).toEqual([]);
  expect(validateConfig(HEATMAP_SPEC, { type: 'custom:doshy-heatmap' }).join(' ')).toContain(
    '"entity" is required',
  );
  expect(
    validateConfig(HEATMAP_SPEC, {
      type: 'custom:doshy-heatmap',
      entity: 'sensor.energy',
      mode: 'cube',
    }).join(' '),
  ).toContain('"mode" must be one of: calendar, hours, month');
  expect(
    validateConfig(HEATMAP_SPEC, {
      type: 'custom:doshy-heatmap',
      entity: 'sensor.energy',
      steps: [{ color: 'red' }],
    }).join(' '),
  ).toContain('"steps" row 1');
  expect(
    validateConfig(HEATMAP_SPEC, {
      type: 'custom:doshy-heatmap',
      entity: 'sensor.energy',
      elements: { cell: { radius: 2 }, nope: {} },
    }).join(' '),
  ).toContain('Unknown element "nope"');
});

test('the stub picks a sensor', () => {
  const stub = stubConfig(HEATMAP_SPEC, {
    states: statesOf(ent('sensor.a', '3'), ent('light.x', 'on')),
  });
  expect(stub.entity).toBe('sensor.a');
  expect(stub.type).toBe('custom:doshy-heatmap');
});
