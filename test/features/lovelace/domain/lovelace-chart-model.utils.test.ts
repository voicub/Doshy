import { expect, test } from 'vitest';
import {
  MAX_SERIES,
  bucketsHistory,
  chartLook,
  chipPeriods,
  parseTime,
  periodOf,
  planAnnotations,
  planSeries,
  planThresholds,
  requestSignature,
  seriesShape,
  sourceFor,
  statFields,
  type SeriesPlan,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';

const NOW = Date.parse('2026-03-01T12:00:00Z');

test('chartLook reads the chart type, stacking and smoothing', () => {
  expect(chartLook(undefined, undefined, undefined)).toEqual({
    stacked: false,
    shape: 'area',
    mode: 'line',
  });
  expect(chartLook('line', false, true)).toEqual({ stacked: false, shape: 'line', mode: 'spline' });
  expect(chartLook('step', false, false)).toEqual({ stacked: false, shape: 'line', mode: 'step' });
  expect(chartLook('spline', false, false).mode).toBe('spline');
  expect(chartLook('stacked_bar', false, false)).toEqual({
    stacked: true,
    shape: 'bar',
    mode: 'line',
  });
  expect(chartLook('grouped_bar', true, false).stacked).toBe(false);
  expect(chartLook('bar', true, false)).toEqual({ stacked: true, shape: 'bar', mode: 'line' });
  expect(chartLook('stacked_area', false, false)).toEqual({
    stacked: true,
    shape: 'area',
    mode: 'line',
  });
  expect(chartLook('scatter', false, false).shape).toBe('scatter');
  expect(chartLook('pie', false, false).shape).toBe('area');
});

test('seriesShape lets a row override the chart type, smooth only touches plain lines and areas', () => {
  const chart = chartLook('area', false, false);
  expect(seriesShape(undefined, chart, false)).toEqual({ shape: 'area', mode: 'line' });
  expect(seriesShape('bar', chart, true)).toEqual({ shape: 'bar', mode: 'line' });
  expect(seriesShape('step', chart, true)).toEqual({ shape: 'line', mode: 'step' });
  expect(seriesShape('spline', chart, false)).toEqual({ shape: 'line', mode: 'spline' });
  expect(seriesShape('line', chart, true)).toEqual({ shape: 'line', mode: 'spline' });
  expect(seriesShape('scatter', chart, false).shape).toBe('scatter');
  expect(seriesShape('nonsense', chart, false)).toEqual({ shape: 'area', mode: 'line' });
});

test('planSeries uses the entity when there are no rows, accepts plain ids, skips bad rows', () => {
  expect(planSeries({ entity: 'sensor.a' }).series.map((s) => s.entity)).toEqual(['sensor.a']);
  expect(
    planSeries({
      series: ['sensor.a', { entity: 'sensor.b' }, { name: 'no entity' }, 7, null],
    }).series.map((s) => s.entity),
  ).toEqual(['sensor.a', 'sensor.b']);
  expect(planSeries({}).series).toEqual([]);
  expect(planSeries({ entity: 'sensor.a', series: [] }).series).toHaveLength(1);
});

test('planSeries reads every row option and keeps keys stable', () => {
  const { series } = planSeries({
    chart_type: 'line',
    series: [
      {
        entity: 'sensor.a',
        name: ' Kitchen ',
        type: 'bar',
        axis: 'right',
        color: '#f00',
        width: 3,
        dash: '4 2',
        fill: 0.5,
        gradient: false,
        glow: 20,
        opacity: 0.8,
        attribute: 'x',
        aggregate: 'max',
        unit: 'kW',
        hidden: true,
        show_marker: true,
        show_min_max: true,
      },
      { entity: 'sensor.b', axis: 'sideways', aggregate: 'bogus', width: 'wide' },
    ],
  });
  expect(series[0]).toMatchObject({
    key: '0',
    index: 0,
    name: 'Kitchen',
    shape: 'bar',
    axis: 'right',
    color: '#f00',
    width: 3,
    dash: '4 2',
    fill: 0.5,
    gradient: false,
    glow: 20,
    opacity: 0.8,
    attribute: 'x',
    aggregate: 'max',
    unit: 'kW',
    hidden: true,
    marker: true,
    band: false,
  });
  expect(series[1]).toMatchObject({
    key: '1',
    axis: 'auto',
    aggregate: undefined,
    width: undefined,
    hidden: false,
    band: false,
  });
});

test('a min and max band only exists for lines and areas', () => {
  const rows = (type: string) =>
    planSeries({ series: [{ entity: 'sensor.a', type, show_min_max: true }] }).series[0].band;
  expect(rows('line')).toBe(true);
  expect(rows('area')).toBe(true);
  expect(rows('bar')).toBe(false);
  expect(rows('scatter')).toBe(false);
});

test('planSeries draws at most 12 series and counts the rest', () => {
  const series = Array.from({ length: 15 }, (_, i) => ({ entity: `sensor.s${i}` }));
  const plan = planSeries({ series });
  expect(plan.series).toHaveLength(MAX_SERIES);
  expect(plan.dropped).toBe(3);
  expect(planSeries({ series: series.slice(0, 12) }).dropped).toBe(0);
});

test('the chart wide smooth and stacked flags reach the series', () => {
  expect(planSeries({ entity: 'sensor.a', chart_type: 'line', smooth: true }).series[0].mode).toBe(
    'spline',
  );
  expect(planSeries({ entity: 'sensor.a', chart_type: 'step', smooth: true }).series[0].mode).toBe(
    'step',
  );
});

test('chipPeriods keeps the canonical order and always offers the selected period', () => {
  expect(chipPeriods(undefined, 'day')).toEqual(['hour', 'day', 'week', 'month', 'year']);
  expect(chipPeriods(['year', 'day'], 'day')).toEqual(['day', 'year']);
  expect(chipPeriods(['week'], 'day')).toEqual(['day', 'week']);
  expect(chipPeriods([], 'month')).toEqual(['hour', 'day', 'week', 'month', 'year']);
  expect(chipPeriods(['bogus'], 'hour')).toEqual(['hour', 'day', 'week', 'month', 'year']);
});

test('periodOf falls back to the day', () => {
  expect(periodOf('week')).toBe('week');
  expect(periodOf('fortnight')).toBe('day');
  expect(periodOf(undefined)).toBe('day');
});

test('sourceFor: statistics for month and year, history for short windows, attributes only from history', () => {
  const s = { attribute: undefined };
  expect(sourceFor('auto', 'day', s)).toBe('history');
  expect(sourceFor(undefined, 'week', s)).toBe('history');
  expect(sourceFor('auto', 'month', s)).toBe('statistics');
  expect(sourceFor('auto', 'year', s)).toBe('statistics');
  expect(sourceFor('statistics', 'hour', s)).toBe('statistics');
  expect(sourceFor('history', 'year', s)).toBe('history');
  expect(sourceFor('statistics', 'year', { attribute: 'temperature' })).toBe('history');
});

test('statFields picks the aggregate, or the mean then counters', () => {
  expect(statFields({ aggregate: 'max' })).toEqual(['max']);
  expect(statFields({ aggregate: 'sum' })).toEqual(['sum']);
  expect(statFields({ aggregate: 'change' })).toEqual(['change']);
  expect(statFields({ aggregate: 'last' })).toEqual(['state']);
  expect(statFields({ aggregate: undefined })).toEqual(['mean', 'change', 'state']);
});

test('history is bucketed for bars, bands and an explicit aggregate only', () => {
  const base: Pick<SeriesPlan, 'shape' | 'aggregate' | 'band'> = {
    shape: 'line',
    aggregate: undefined,
    band: false,
  };
  expect(bucketsHistory(base)).toBe(false);
  expect(bucketsHistory({ ...base, shape: 'bar' })).toBe(true);
  expect(bucketsHistory({ ...base, band: true })).toBe(true);
  expect(bucketsHistory({ ...base, aggregate: 'sum' })).toBe(true);
});

test('parseTime reads ISO text, epoch values, now and relative times', () => {
  expect(parseTime('now', NOW)).toBe(NOW);
  expect(parseTime('-6h', NOW)).toBe(NOW - 6 * 3_600_000);
  expect(parseTime('+30m', NOW)).toBe(NOW + 30 * 60_000);
  expect(parseTime('-2d', NOW)).toBe(NOW - 2 * 86_400_000);
  expect(parseTime('-1w', NOW)).toBe(NOW - 7 * 86_400_000);
  expect(parseTime('-1.5h', NOW)).toBe(NOW - 5_400_000);
  expect(parseTime('2026-03-01T08:00:00Z', NOW)).toBe(Date.parse('2026-03-01T08:00:00Z'));
  expect(parseTime(1_772_000_000, NOW)).toBe(1_772_000_000_000);
  expect(parseTime(1_772_000_000_000, NOW)).toBe(1_772_000_000_000);
  expect(parseTime('soon', NOW)).toBeNull();
  expect(parseTime(undefined, NOW)).toBeNull();
  expect(parseTime(Number.NaN, NOW)).toBeNull();
});

test('planThresholds skips rows without a value and defaults the rest', () => {
  const t = planThresholds([
    { value: 22, label: 'Hot', color: '#f00', zone: 'above', zone_opacity: 3 },
    { label: 'no value' },
    'x',
    { value: 5, axis: 'right', zone: 'sideways' },
  ]);
  expect(t).toHaveLength(2);
  expect(t[0]).toMatchObject({
    value: 22,
    axis: 'left',
    label: 'Hot',
    color: '#f00',
    zone: 'above',
    zoneOpacity: 1,
  });
  expect(t[1]).toMatchObject({ value: 5, axis: 'right', zone: 'none', zoneOpacity: 0.1 });
  expect(planThresholds(undefined)).toEqual([]);
});

test('planAnnotations needs a time or a value', () => {
  const a = planAnnotations(
    [
      { time: '-6h', text: 'Window' },
      { value: 18, text: 'night' },
      { time: 'soon' },
      { text: 'nothing' },
      { time: '-1h', value: 20, axis: 'right' },
    ],
    NOW,
  );
  expect(a.map((x) => [x.time, x.value, x.axis, x.text])).toEqual([
    [NOW - 6 * 3_600_000, undefined, 'left', 'Window'],
    [null, 18, 'left', 'night'],
    [NOW - 3_600_000, 20, 'right', ''],
  ]);
  expect(planAnnotations('x', NOW)).toEqual([]);
});

test('requestSignature changes with data settings and ignores looks', () => {
  const a = planSeries({ series: [{ entity: 'sensor.a', color: '#f00' }] }).series;
  const b = planSeries({ series: [{ entity: 'sensor.a', color: '#0f0', width: 4 }] }).series;
  expect(requestSignature(a, 'day', 'auto', false)).toBe(requestSignature(b, 'day', 'auto', false));
  expect(requestSignature(a, 'day', 'auto', false)).not.toBe(
    requestSignature(a, 'week', 'auto', false),
  );
  expect(requestSignature(a, 'day', 'auto', false)).not.toBe(
    requestSignature(a, 'day', 'auto', true),
  );
  expect(requestSignature(a, 'day', 'auto', false)).not.toBe(
    requestSignature(a, 'day', 'statistics', false),
  );
  const c = planSeries({ series: [{ entity: 'sensor.a', aggregate: 'max' }] }).series;
  expect(requestSignature(a, 'day', 'auto', false)).not.toBe(
    requestSignature(c, 'day', 'auto', false),
  );
});

test('rows without an entity do not hide the card entity (a row just added in the editor)', () => {
  expect(planSeries({ entity: 'sensor.a', series: [{}] }).series.map((s) => s.entity)).toEqual([
    'sensor.a',
  ]);
  expect(
    planSeries({ entity: 'sensor.a', series: [{ entity: 'sensor.b' }] }).series.map(
      (s) => s.entity,
    ),
  ).toEqual(['sensor.b']);
});
