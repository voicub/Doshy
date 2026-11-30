import { expect, test } from 'vitest';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  buildRadar,
  capAxes,
  parseValues,
  resolveSeries,
  type RadarOptions,
} from '@/features/lovelace/domain/lovelace-shape-radar-model.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

const ax = (key: string, value: number | null, target?: number, entity?: string): ShapeRow => ({
  key,
  name: key,
  value,
  unit: '%',
  target,
  entity,
});
const states: HassStates = {
  'sensor.x': { entity_id: 'sensor.x', state: '5', attributes: { prev: 3 } },
  'sensor.y': { entity_id: 'sensor.y', state: '9', attributes: {} },
};
const opts: RadarOptions = {
  perAxis: false,
  start: 0,
  shape: 'polygon',
  rings: 4,
  smooth: false,
  cx: 200,
  cy: 180,
  radius: 100,
  labelGap: 10,
  hidden: new Set(),
};

test('parseValues reads lists and text, bad tokens become missing', () => {
  expect(parseValues('80, 60;70 x 5.5')).toEqual([80, 60, 70, null, 5.5]);
  expect(parseValues([1, Number.NaN, 3])).toEqual([1, null, 3]);
  expect(parseValues(undefined)).toEqual([]);
  expect(parseValues('')).toEqual([]);
});

test('default series: now, plus target only when an axis has one', () => {
  const axes = [ax('a', 1), ax('b', 2), ax('c', 3)];
  expect(resolveSeries(axes, undefined, states).map((s) => s.name)).toEqual(['Now']);
  const t = resolveSeries([ax('a', 1, 5), ax('b', 2), ax('c', 3, 9)], undefined, states);
  expect(t.map((s) => s.name)).toEqual(['Now', 'Target']);
  expect(t[1].values).toEqual([5, null, 9]);
});

test('series sources: attribute, values, per axis entities, at most 4', () => {
  const axes = [ax('a', 1, undefined, 'sensor.x'), ax('b', 2, undefined, 'sensor.y'), ax('c', 3)];
  const s = resolveSeries(
    axes,
    [
      { source: 'attribute', attribute: 'prev' },
      { source: 'values', values: '7, 8' },
      { entities: ['sensor.y', 'sensor.x'] },
      { name: 'D' },
      { name: 'E' },
    ],
    states,
  );
  expect(s).toHaveLength(4);
  expect(s[0].values).toEqual([3, null, null]);
  expect(s[0].name).toBe('prev');
  expect(s[1].values).toEqual([7, 8, null]);
  expect(s[2].values).toEqual([9, 5, null]);
  expect(s[3].values).toEqual([1, 2, 3]);
});

test('capAxes keeps 12', () => {
  expect(capAxes(Array.from({ length: 20 }, (_, i) => i))).toHaveLength(12);
  expect(capAxes([1, 2])).toEqual([1, 2]);
});

test('buildRadar draws every visible series with a point per axis', () => {
  const axes = [ax('a', 100, 50), ax('b', 50), ax('c', 0), ax('d', null)];
  const series = resolveSeries(axes, undefined, states);
  const r = buildRadar(axes, series, { ...opts, max: 100 });
  expect(r.axes).toHaveLength(4);
  expect(r.series).toHaveLength(2);
  expect(r.series[0].points).toHaveLength(4);
  expect(r.series[0].points[0].y).toBeCloseTo(80);
  expect(r.series[0].d).toMatch(/^M.*Z$/);
  expect(r.rings).toHaveLength(4);
  expect(r.rings[3].value).toBe(100);
  expect(r.rings[0].value).toBe(25);
});

test('hidden series are not drawn and do not set the scale', () => {
  const axes = [ax('a', 10, 1000), ax('b', 20), ax('c', 30)];
  const series = resolveSeries(axes, undefined, states);
  const all = buildRadar(axes, series, opts);
  const noTarget = buildRadar(axes, series, { ...opts, hidden: new Set(['s1']) });
  expect(all.axes[0].scale.max).toBe(1000);
  expect(noTarget.series).toHaveLength(1);
  expect(noTarget.axes[0].scale.max).toBe(30);
});

test('ring values are not reported when axes scale differently', () => {
  const axes = [{ ...ax('a', 5), max: 10 }, ax('b', 5), ax('c', 5)];
  const r = buildRadar(axes, resolveSeries(axes, undefined, states), { ...opts, max: 20 });
  expect(Number.isNaN(r.rings[0].value)).toBe(true);
});
