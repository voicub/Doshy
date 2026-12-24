import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { cleanPiece, syncCatalog } from '@/features/catalog/domain/custom-catalog.utils';
import {
  CEILING_Y,
  defaultLight,
  emitterPreset,
  fitLamp,
  hangsFromCeiling,
  hungElevation,
  isLightRole,
  isModelLight,
  lightOfSwap,
  lightRoleOf,
  reseatLight,
  roleFromText,
  scaleLight,
  startElevation,
} from '@/features/catalog/domain/light-model-role.utils';
import type { LightRole } from '@/features/catalog/domain/light-spec.model';

const roleOf = (kind: string) => lightRoleOf(CATALOG[kind], kind);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} !~ ${b}`);

test('every kind of lamp in the catalog gets the role its name says', () => {
  const expected: Record<string, LightRole> = {
    floor_lamp: 'floor',
    hektar_floor: 'floor',
    dc_lamp_floor_arc: 'floor',
    fado: 'floor',
    dc_lamp_table_classic: 'floor',
    of_desk_lamp_small: 'floor',
    ceiling_light: 'pendant',
    dc_ceiling_pendant_globe_30: 'pendant',
    dc_ceiling_chandelier_ring: 'pendant',
    kt_ceiling_led_panel: 'pendant', // flagged as a wall piece, but it hangs from the ceiling
    bd_ceiling_light: 'pendant',
    dc_ceiling_track_3: 'spot',
    dc_sconce_classic: 'wall',
    out_wall_lantern: 'wall',
    dc_led_strip_2m: 'strip',
    dc_fairy_lights_2m: 'strip',
    dc_string_lights_3m: 'strip',
    it_candle_pillar_white_7x12: 'floor',
    out_bollard_light: 'floor',
  };
  for (const [kind, role] of Object.entries(expected)) assert.equal(roleOf(kind), role, kind);
});

test('a piece with a light on the side, a car or a rack is not a lamp', () => {
  for (const kind of [
    'besta_tv',
    'ap_tv_55_wall',
    'bd_tv_wall',
    'ap_fireplace_electric',
    'desk_led',
    'dc_aquarium_60',
    'lv_network_cabinet',
    'sz_xm_tree_180',
    'echo_dot',
    'ektorp',
  ])
    assert.equal(roleOf(kind), null, kind);
  assert.equal(lightRoleOf({ ...CATALOG.floor_lamp, car: {} as Def['car'] }, 'floor_lamp'), null);
});

test('words alone decide a role, a model light says its own', () => {
  assert.equal(roleFromText('Brass pendant lamp'), 'pendant');
  assert.equal(roleFromText('Track light with spots'), 'spot');
  assert.equal(roleFromText('Wall sconce'), 'wall');
  assert.equal(roleFromText('Warm LED strip 3 m'), 'strip');
  assert.equal(roleFromText('Reading lamp'), 'floor');
  assert.equal(roleFromText('Reading lamp', true), 'wall');
  assert.ok(isLightRole('spot') && !isLightRole('desk'));
  const model: Def = {
    ...CATALOG.floor_lamp,
    model: { id: 'm_x' },
    light: { y: 0.1, color: '#fff', role: 'strip' },
  };
  assert.equal(lightRoleOf(model, 'my_floor-lamp_abcd'), 'strip');
});

test('pendants and spots hang from the ceiling like a kind with ceiling in its name', () => {
  assert.equal(hangsFromCeiling('ceiling_light'), true);
  assert.equal(hangsFromCeiling('my_brass-lamp_ab12', { light: { role: 'pendant' } }), true);
  assert.equal(hangsFromCeiling('my_brass-lamp_ab12', { light: { role: 'spot' } }), true);
  for (const role of ['floor', 'wall', 'strip'] as const)
    assert.equal(hangsFromCeiling('my_x_ab12', { light: { role } }), false);
  assert.equal(hangsFromCeiling('floor_lamp', CATALOG.floor_lamp), false);
});

test('a standing lamp keeps its height, a pendant its width, a wall light its footprint, a strip its length', () => {
  const lamp = { x: 0.3, y: 1.5, z: 0.3 };
  // floor: the old box is 0.35 x 0.35 x 1.6, so the lamp is 1.6 high and its footprint follows its proportions
  assert.deepEqual(fitLamp('floor', lamp, { w: 0.35, d: 0.35, h: 1.6 }), {
    w: 0.32,
    d: 0.32,
    h: 1.6,
  });
  // a wide model is held back to twice the old footprint (60 cm at least)
  const wide = fitLamp('floor', { x: 2, y: 1, z: 2 }, { w: 0.3, d: 0.3, h: 1.6 })!;
  assert.ok(wide.w <= 0.6 + 1e-9 && wide.h < 1);
  // pendant: the shade is as wide as the old fixture, never taller than 1.2 m
  assert.deepEqual(fitLamp('pendant', { x: 1, y: 0.5, z: 1 }, { w: 0.45, d: 0.45, h: 2.6 }), {
    w: 0.45,
    d: 0.45,
    h: 0.225,
  });
  const tall = fitLamp('pendant', { x: 0.1, y: 4, z: 0.1 }, { w: 0.45, d: 0.45, h: 2.6 })!;
  assert.ok(tall.h <= 1.2 + 1e-9);
  // wall: inside the old footprint, never taller than 80 cm
  const sconce = fitLamp('wall', { x: 0.2, y: 2, z: 0.3 }, { w: 0.18, d: 0.3, h: 1.95 })!;
  assert.ok(sconce.w <= 0.18 + 1e-9 && sconce.d <= 0.3 + 1e-9 && sconce.h <= 0.8 + 1e-9);
  // strip: 3 m on the long side, the cross section follows
  assert.deepEqual(fitLamp('strip', { x: 1, y: 0.05, z: 0.05 }, { w: 3, d: 0.03, h: 0.02 }), {
    w: 3,
    d: 0.15,
    h: 0.15,
  });
  assert.equal(fitLamp('floor', { x: 0, y: 1, z: 1 }, { w: 1, d: 1, h: 1 }), null);
  assert.equal(fitLamp('floor', lamp, { w: 1, d: 1, h: 0 }), null);
});

test('a hanging lamp goes where the old light was but never above the old piece, a standing one stays', () => {
  // pendant: 2.6 m piece from the floor, light at 1.8 m, new model 0.4 m high: centred on the old light
  near(hungElevation('pendant', { h: 2.6 }, 1.8, 0.4)!, 1.6);
  // a ceiling panel: light at 2.5 m, within 20 cm of the top: it stays against the 2.6 m ceiling
  near(hungElevation('pendant', { h: 2.6 }, 2.5, 0.1)!, 2.5);
  near(hungElevation('pendant', { h: 2.6 }, 2.58, 0.3)!, 2.3); // never above the top of the old piece
  near(hungElevation('wall', { h: 1.95 }, 1.75, 0.3)!, 1.6);
  near(hungElevation('pendant', { h: 2.6, elev: 0.1 }, 1.8, 0.4)!, 1.7); // the old elevation counts
  assert.equal(hungElevation('floor', { h: 1.6 }, 1.4, 1.6), undefined);
  assert.equal(hungElevation('strip', { h: 0.02 }, 0.01, 0.1), undefined);
});

test('the light of a replaced lamp keeps colour, intensity share and candle shimmer', () => {
  const fit = { w: 0.3, d: 0.3, h: 1.2 };
  const floor = lightOfSwap(CATALOG.floor_lamp, 'floor', fit);
  assert.equal(floor.color, '#fff1d0');
  assert.equal(floor.role, 'floor');
  near(floor.y, Math.round((1.45 / 1.6) * 1.2 * 1000) / 1000); // the same share of the height
  const pendant = lightOfSwap(CATALOG.dc_ceiling_pendant_globe_30, 'pendant', {
    w: 0.3,
    d: 0.3,
    h: 0.3,
  });
  near(pendant.y, 0.105); // the share the role starts at: the old height included the cord
  const head = lightOfSwap(CATALOG.of_hektar_head, 'floor', { w: 0.2, d: 0.2, h: 0.2 });
  assert.equal(head.k, 0.4); // a head that shares a spot with others keeps its share
  const candle = lightOfSwap(CATALOG.it_candle_pillar_white_7x12, 'floor', {
    w: 0.07,
    d: 0.07,
    h: 0.16,
  });
  assert.equal(candle.twinkle, 2);
  assert.equal(floor.twinkle, undefined);
});

test('the emitter moves with the model when it is resized and stays inside it', () => {
  const light = { y: 0.8, color: '#ffd9a0', x: 0.1, z: -0.05, role: 'floor' as const };
  const grown = scaleLight(light, { w: 1, d: 1, h: 1 }, { w: 2, d: 2, h: 2 });
  assert.deepEqual([grown.y, grown.x, grown.z], [1.6, 0.2, -0.1]);
  const clamped = scaleLight(light, { w: 1, d: 1, h: 1 }, { w: 0.1, d: 0.1, h: 0.5 });
  assert.ok(
    clamped.y <= 0.5 && Math.abs(clamped.x ?? 0) <= 0.05 && Math.abs(clamped.z ?? 0) <= 0.05,
  );
  assert.equal(
    scaleLight({ y: 1, color: '#fff' }, { w: 1, d: 1, h: 1 }, { w: 2, d: 2, h: 2 }).x,
    undefined,
  );
});

test('defaults and presets put the emitter inside the model', () => {
  const floor = defaultLight('floor', 1);
  assert.deepEqual(floor, { y: 0.9, color: '#ffd9a0', role: 'floor' });
  assert.equal(defaultLight('strip', 2).k, 0.5);
  assert.equal(defaultLight('pendant', 0.4).y, 0.14);
  assert.deepEqual(emitterPreset('centre', 0.6), { y: 0.3 });
  assert.deepEqual(emitterPreset('top', 0.6), { y: 0.57 });
  assert.deepEqual(emitterPreset('bottom', 0.6), { y: 0.03 });
  assert.ok(emitterPreset('top', 0.04).y < 0.04); // a tiny model: still inside it
});

test('changing the type of a light moves the emitter to where that type has it and keeps colour, offsets and shimmer', () => {
  const lamp = { ...defaultLight('floor', 0.45, '#ff8800'), x: 0.02, z: -0.01, twinkle: 1 };
  const pendant = reseatLight(lamp, 'pendant', 0.45);
  assert.equal(pendant.y, 0.158); // 35 percent of the height, to the millimetre
  assert.equal(pendant.role, 'pendant');
  assert.equal(pendant.color, '#ff8800');
  assert.deepEqual([pendant.x, pendant.z, pendant.twinkle], [0.02, -0.01, 1]);
  assert.equal(reseatLight(lamp, 'strip', 1).k, 0.5);
  assert.equal(reseatLight(defaultLight('strip', 1), 'floor', 1).k, undefined); // the old share does not follow
  assert.equal('x' in reseatLight({ y: 0.1, color: '#fff' }, 'wall', 1), false);
});

test('a model light does not start on the floor when it hangs', () => {
  const model = (role: LightRole, h: number) => ({
    model: { id: 'm' },
    light: { y: 0.1, color: '#fff', role },
    h,
  });
  near(startElevation(model('pendant', 0.4))!, CEILING_Y - 0.4 - 0.5);
  near(startElevation(model('spot', 0.2))!, CEILING_Y - 0.2 - 0.1);
  near(startElevation(model('wall', 0.3))!, 1.7 - 0.15);
  assert.equal(startElevation(model('floor', 1)), undefined);
  assert.equal(startElevation(model('strip', 0.1)), undefined);
  assert.equal(startElevation({ ...CATALOG.floor_lamp }), undefined); // a catalog lamp is placed as before
  near(startElevation(model('pendant', 5))!, 0); // never below the floor
});

test('a model piece with a light role is listed with the lamps and counts as a model light', () => {
  const piece = cleanPiece({
    kind: 'my_shade-lamp_ab12',
    name: 'Shade lamp',
    w: 0.3,
    d: 0.3,
    h: 0.5,
    model: { id: 'm_a', ext: 'glb', bytes: 10 },
    light: { y: 0.4, color: '#ffd9a0', role: 'floor' },
    glow: ['Shade'],
    at: 1,
  })!;
  const plain = cleanPiece({
    kind: 'my_plain_ab12',
    name: 'Plain',
    w: 0.3,
    d: 0.3,
    h: 0.5,
    model: { id: 'm_b', ext: 'glb', bytes: 10 },
    at: 1,
  })!;
  const catalog: Record<string, Def> = {};
  syncCatalog(catalog, [piece, plain], []);
  assert.equal(catalog[piece.kind].cat, 'Lighting & devices');
  assert.deepEqual(catalog[piece.kind].glow, ['Shade']);
  assert.equal(isModelLight(catalog[piece.kind]), true);
  assert.equal(catalog[plain.kind].cat, 'Decor');
  assert.equal(isModelLight(catalog[plain.kind]), false);
});
