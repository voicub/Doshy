import { expect, test } from 'vitest';
import {
  appendTrail,
  COMFORT_PROBLEM,
  comfortOf,
  companionOf,
  companionsOf,
  DEFAULT_COMFORT,
  DRYING_COLOR,
  humidifierKind,
  humidifierModel,
  humidifierTone,
  humidityRange,
  humidityStep,
  parseComfort,
  sensorReading,
  type TrailPoint,
} from '@/features/lovelace/domain/lovelace-humidifier.utils';
import {
  bumpValue,
  dialShape,
  snapToStep,
  valueAtFraction,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';
import { dialAngle, dialFraction } from '@/features/lovelace/domain/look.adapter';
import { stateColor } from '@/features/lovelace/domain/lovelace-entity.utils';
import { ent } from '@test/support/lovelace-fixtures';

const drying = ent('humidifier.office', 'on', {
  device_class: 'dehumidifier',
  min_humidity: 30,
  max_humidity: 80,
  humidity: 50,
  current_humidity: 63,
  action: 'drying',
  mode: 'normal',
  available_modes: ['normal', 'boost'],
});

test('the range is the device range, narrowed by the card, and never opens up or collapses', () => {
  expect(humidityRange(drying, {})).toEqual({ min: 30, max: 80 });
  expect(humidityRange(drying, { min: 40, max: 70 })).toEqual({ min: 40, max: 70 });
  // a card range wider than the device is clamped to the device
  expect(humidityRange(drying, { min: 10, max: 95 })).toEqual({ min: 30, max: 80 });
  // a card range with no room is ignored
  expect(humidityRange(drying, { min: 70, max: 60 })).toEqual({ min: 30, max: 80 });
  // no attributes: Home Assistant's own 0 to 100
  expect(humidityRange(ent('humidifier.x', 'on'), {})).toEqual({ min: 0, max: 100 });
  expect(humidityRange(undefined, { min: 'a', max: NaN })).toEqual({ min: 0, max: 100 });
});

test('the step is the configured one above 0, else 5 (1 on a range too narrow for fives)', () => {
  expect(humidityStep({}, 30, 80)).toBe(5);
  expect(humidityStep({}, 40, 55)).toBe(1);
  expect(humidityStep({ step: 2 }, 30, 80)).toBe(2);
  expect(humidityStep({ step: 0 }, 30, 80)).toBe(5);
  expect(humidityStep({ step: -3 }, 30, 80)).toBe(5);
});

test('the kind comes from the domain and the device class', () => {
  expect(humidifierKind('humidifier.a', drying)).toBe('dehumidifier');
  expect(humidifierKind('humidifier.a', ent('humidifier.a', 'on'))).toBe('humidifier');
  expect(humidifierKind('switch.plug', ent('switch.plug', 'on'))).toBe('switch');
  expect(humidifierKind(undefined, undefined)).toBe('switch');
});

test('a drying dehumidifier is read into a model', () => {
  expect(humidifierModel('humidifier.office', drying, {})).toMatchObject({
    kind: 'dehumidifier',
    gone: false,
    on: true,
    min: 30,
    max: 80,
    step: 5,
    target: 50,
    current: 63,
    action: 'drying',
    mode: 'normal',
    modes: ['normal', 'boost'],
    adjustable: true,
  });
});

test('off, unavailable and a missing entity cannot be adjusted', () => {
  const off = humidifierModel('humidifier.o', ent('humidifier.o', 'off', { humidity: 50 }), {});
  expect(off).toMatchObject({ on: false, gone: false, adjustable: false, target: 50 });
  const gone = humidifierModel('humidifier.o', ent('humidifier.o', 'unavailable'), {});
  expect(gone).toMatchObject({ gone: true, adjustable: false, target: null, current: null });
  expect(humidifierModel('humidifier.o', undefined, {})).toMatchObject({ gone: true });
});

test('a device without modes has an empty list, one without a target is not adjustable', () => {
  const m = humidifierModel(
    'humidifier.o',
    ent('humidifier.o', 'on', { current_humidity: 40 }),
    {},
  );
  expect(m).toMatchObject({ modes: [], mode: '', target: null, adjustable: false, action: '' });
});

test('the humidity sensor stands in for a device that reports no humidity', () => {
  const bare = ent('humidifier.o', 'on', { humidity: 50 });
  expect(humidifierModel('humidifier.o', bare, {}, 61).current).toBe(61);
  expect(humidifierModel('humidifier.o', drying, {}, 61).current).toBe(63);
  expect(sensorReading(ent('sensor.h', '47.5'))).toBe(47.5);
  expect(sensorReading(ent('sensor.h', 'unavailable'))).toBeNull();
  expect(sensorReading(undefined)).toBeNull();
});

test('a plain switch is a degraded model: no target, nothing to drag', () => {
  const m = humidifierModel('switch.plug', ent('switch.plug', 'on'), {}, 55);
  expect(m).toMatchObject({
    kind: 'switch',
    on: true,
    target: null,
    adjustable: false,
    current: 55,
    action: '',
  });
});

test('the tone follows what the device does: teal while drying, the accent otherwise', () => {
  expect(humidifierTone(humidifierModel('humidifier.o', drying, {}))).toEqual({
    color: DRYING_COLOR,
    active: true,
    label: 'Drying',
  });
  const wet = humidifierModel(
    'humidifier.o',
    ent('humidifier.o', 'on', { action: 'humidifying' }),
    {},
  );
  expect(humidifierTone(wet)).toEqual({ color: null, active: true, label: 'Humidifying' });
  const idle = humidifierModel('humidifier.o', ent('humidifier.o', 'on', { action: 'idle' }), {});
  expect(humidifierTone(idle)).toEqual({ color: null, active: false, label: 'Idle' });
  const plain = humidifierModel('humidifier.o', ent('humidifier.o', 'on'), {});
  expect(humidifierTone(plain).label).toBe('On');
  const off = humidifierModel('humidifier.o', ent('humidifier.o', 'off', { action: 'drying' }), {});
  expect(humidifierTone(off)).toEqual({ color: null, active: false, label: 'Off' });
  const gone = humidifierModel('humidifier.o', undefined, {});
  expect(humidifierTone(gone).label).toBe('Unavailable');
});

test('color: state follows a drying dehumidifier', () => {
  expect(stateColor(drying)).toBe('#6fd6c4');
  expect(stateColor(ent('humidifier.o', 'on', { action: 'idle' }))).toBeNull();
});

test('values clamp and snap to the step inside the range, like the thermostat dial', () => {
  expect(snapToStep(52, 5, 30, 80)).toBe(50);
  expect(snapToStep(53, 5, 30, 80)).toBe(55);
  expect(snapToStep(200, 5, 30, 80)).toBe(80);
  expect(snapToStep(-4, 5, 30, 80)).toBe(30);
  // a step that does not divide the range stops on the last full step
  expect(snapToStep(80, 7, 30, 80)).toBe(79);
  expect(valueAtFraction(0, 30, 80, 5)).toBe(30);
  expect(valueAtFraction(0.5, 30, 80, 5)).toBe(55);
  expect(valueAtFraction(1, 30, 80, 5)).toBe(80);
  expect(valueAtFraction(2, 30, 80, 5)).toBe(80);
  expect(bumpValue(78, 1, 5, 30, 80)).toBe(80);
  expect(bumpValue(80, 1, 5, 30, 80)).toBe(80);
  expect(bumpValue(30, -1, 5, 30, 80)).toBe(30);
  expect(bumpValue(50, -1, 1, 30, 80)).toBe(49);
});

test('the ring puts the handle at the target and the needle at the reading', () => {
  const shape = dialShape({ min: 30, max: 80, target: 55, low: null, high: null, current: 63 });
  expect(shape.handles).toHaveLength(1);
  expect(shape.handles[0].fraction).toBeCloseTo(0.5, 6);
  expect(shape.marker?.angle).toBeCloseTo(dialAngle(dialFraction(63, 30, 80)), 6);
  expect(shape.progress.startsWith('M ')).toBe(true);
  // no target: no filled arc and no handle, but the needle stays
  const bare = dialShape({ min: 30, max: 80, target: null, low: null, high: null, current: 63 });
  expect(bare.handles).toEqual([]);
  expect(bare.progress).toBe('');
  expect(bare.marker).not.toBeNull();
});

test('the comfort band: default, parsing, and the three words', () => {
  expect(parseComfort(undefined)).toEqual(DEFAULT_COMFORT);
  expect(parseComfort([45, 55])).toEqual([45, 55]);
  for (const bad of [
    [70, 30],
    [40],
    [40, 60, 70],
    'x',
    [NaN, 5],
    [-1, 50],
    [10, 101],
    [50, 50],
    {},
  ])
    expect(parseComfort(bad), JSON.stringify(bad)).toBeNull();
  expect(COMFORT_PROBLEM).toContain('"comfort"');
  expect(comfortOf(39.9, [40, 60])).toBe('dry');
  expect(comfortOf(40, [40, 60])).toBe('ok');
  expect(comfortOf(60, [40, 60])).toBe('ok');
  expect(comfortOf(60.1, [40, 60])).toBe('humid');
  expect(comfortOf(null, [40, 60])).toBeNull();
});

const words = (id: string): string =>
  ({ 'sensor.p': '12 W', 'sensor.t': '21.3 \u00b0C' })[id] ?? 'On';

test('companions become chips with their reading in words', () => {
  expect(companionOf('power', 'sensor.p', ent('sensor.p', '12'), words)).toMatchObject({
    label: 'Power',
    value: '12 W',
    tone: '',
  });
  expect(companionOf('tank_full', 'b.t', ent('b.t', 'on'), words)).toMatchObject({
    value: 'Full',
    tone: 'warn',
    icon: 'mdi:water-alert',
  });
  expect(companionOf('tank_full', 'b.t', ent('b.t', 'off'), words)).toMatchObject({
    value: 'Not full',
    tone: '',
  });
  expect(companionOf('connected', 'b.c', ent('b.c', 'off'), words)).toMatchObject({
    value: 'Not connected',
    tone: 'dim',
  });
  expect(companionOf('plug', 'switch.s', ent('switch.s', 'off'), words)).toMatchObject({
    label: 'Plug',
    tone: 'dim',
  });
  expect(
    companionOf('power', 'sensor.p', ent('sensor.p', 'unavailable'), () => 'Unavailable'),
  ).toMatchObject({ value: 'Unavailable', tone: 'dim' });
  expect(companionOf('power', 'sensor.p', undefined, words)).toMatchObject({
    value: 'Not found',
    tone: 'dim',
  });
  expect(companionOf('power', undefined, undefined, words)).toBeNull();
  expect(companionOf('power', '', undefined, words)).toBeNull();
});

test('only the companions the config sets are listed, in a fixed order', () => {
  const states = { 'sensor.p': ent('sensor.p', '12'), 'sensor.t': ent('sensor.t', '21') };
  const list = companionsOf(
    { temperature: 'sensor.t', power: 'sensor.p' },
    (id) => states[id as keyof typeof states],
    words,
  );
  expect(list.map((c) => c.key)).toEqual(['power', 'temperature']);
  expect(companionsOf({}, () => undefined, words)).toEqual([]);
});

test('the trail keeps changes only, six hours at most, 120 points at most', () => {
  const h = 3_600_000;
  let trail = appendTrail([], 0, 50);
  trail = appendTrail(trail, 1000, 50);
  expect(trail).toEqual([{ t: 0, v: 50 }]);
  trail = appendTrail(trail, 2000, 52);
  expect(trail).toHaveLength(2);
  trail = appendTrail(trail, 7 * h, 53);
  expect(trail.map((p) => p.v)).toEqual([53]);
  let long: TrailPoint[] = [];
  for (let i = 0; i < 200; i++) long = appendTrail(long, i * 1000, i);
  expect(long).toHaveLength(120);
  expect(long[long.length - 1].v).toBe(199);
});
