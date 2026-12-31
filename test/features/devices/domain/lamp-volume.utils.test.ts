import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  CEILING_Y,
  lampVolumeOpacity,
  lampVolumeShape,
} from '@/features/devices/domain/lamp-volume.utils';
import { lightInfo } from '@/features/devices/domain/light.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { VIEW_FAR } from '@/core/lib/volumetric.utils';

const light = (state: string, attributes: Record<string, unknown> = {}): HAState =>
  ({ entity_id: 'light.lamp', state, attributes, last_changed: '', last_updated: '' }) as HAState;

test('a ceiling fixture gets a cone from the bulb to the floor, and a halo', () => {
  const s = lampVolumeShape({ lightY: 2.45, drop: 0.15, span: 0.4 });
  assert.ok(s?.cone);
  assert.ok(Math.abs(s.cone.height - (2.45 - 0.15 - 0.04)) < 1e-9);
  assert.ok(s.cone.radius >= 0.5 && s.cone.radius <= 1.5);
  assert.ok(s.halo >= 0.7 && s.halo <= 1.7);
});

test('a lamp below the ceiling line has a halo and no cone; a floor glow has neither', () => {
  const table = lampVolumeShape({ lightY: 0.6, drop: 0.15, span: 0.3 });
  assert.ok(table);
  assert.equal(table.cone, undefined);
  assert.equal(lampVolumeShape({ lightY: CEILING_Y, drop: 0.1, span: 0.3 })?.cone, undefined);
  assert.equal(
    lampVolumeShape({ lightY: 0.01, drop: 0, span: 2 }),
    null,
    'an LED strip on the floor',
  );
});

test('the halo grows with the fixture and stays within limits', () => {
  const small = lampVolumeShape({ lightY: 1, drop: 0.1, span: 0.1 });
  const big = lampVolumeShape({ lightY: 1, drop: 0.1, span: 5 });
  assert.ok(small && big);
  assert.equal(small.halo, 0.7);
  assert.equal(big.halo, 1.7);
});

test('a lamp that is off draws nothing; one that is on follows its brightness', () => {
  const off = lightInfo(light('off'), '#ffd9a0');
  const dim = lightInfo(light('on', { brightness: 64 }), '#ffd9a0');
  const full = lightInfo(light('on', { brightness: 255 }), '#ffd9a0');
  const at = (level: number) => lampVolumeOpacity({ level, k: 1, daylight: 0, air: 0 });
  assert.deepEqual(at(off.level), { cone: 0, halo: 0 });
  assert.ok(at(dim.level).cone > 0);
  assert.ok(at(dim.level).cone < at(full.level).cone);
  assert.ok(at(dim.level).halo < at(full.level).halo);
});

test('the lamp light reaches the cone through the lamp state: its colour is the lamp colour', () => {
  const info = lightInfo(light('on', { rgb_color: [255, 0, 0] }), '#ffd9a0');
  assert.deepEqual(info.rgb, [255, 0, 0]);
  assert.equal(info.on, true);
});

test('day dims it, fog and rain thicken it, a shared emitter (k) scales it', () => {
  const o = (p: { daylight?: number; air?: number; k?: number }) =>
    lampVolumeOpacity({ level: 1, k: p.k ?? 1, daylight: p.daylight ?? 0, air: p.air ?? 0 }).cone;
  assert.ok(o({ daylight: 1 }) < o({ daylight: 0 }));
  assert.ok(o({ air: 1 }) > o({ air: 0 }));
  assert.ok(Math.abs(o({ k: 0.5 }) - o({}) / 2) < 1e-12);
});

test('a walker sees it fade out with distance; the isometric camera (no distance) always sees it', () => {
  const o = (distance?: number) =>
    lampVolumeOpacity({ level: 1, k: 1, daylight: 0, air: 0, distance }).halo;
  assert.equal(o(2), o(undefined));
  assert.ok(o(VIEW_FAR - 3) < o(2));
  assert.equal(o(VIEW_FAR), 0);
});
