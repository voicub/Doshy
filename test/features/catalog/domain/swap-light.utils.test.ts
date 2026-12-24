import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { cleanPiece, type SketchfabSource } from '@/features/catalog/domain/custom-catalog.utils';
import { hangsFromCeiling } from '@/features/catalog/domain/light-model-role.utils';
import { planSwap, swapProblem } from '@/features/catalog/domain/swap-piece-model.utils';
import { classify } from '@/features/plan-editor/domain/placement.utils';

const UID = '0123456789abcdef0123456789abcdef';
const source: SketchfabSource = { type: 'sketchfab', id: UID, name: 'Lamp', license: 'cc0' };
const model = { id: 'm_lamp', ext: 'glb' as const, bytes: 10 };
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

/** A placed catalog piece at its catalog size (the way the plan stores it), standing at x 3, y 4. */
const placed = (kind: string, over: Record<string, unknown> = {}) => {
  const d = CATALOG[kind];
  return { kind, w: d.w, d: d.d, h: d.h, x: 3, y: 4, rot: 0, ...over };
};
const swap = (
  kind: string,
  native = { x: 0.3, y: 0.5, z: 0.3 },
  over: Record<string, unknown> = {},
  glow?: string[],
) =>
  planSwap({
    item: placed(kind, over),
    def: CATALOG[kind],
    native,
    model,
    name: 'Brass lamp',
    source,
    kind: 'my_brass-lamp_abcd',
    now: 5,
    ...(glow ? { glow } : {}),
  });

test('every light of the catalog can be replaced, ceiling and wall ones included; TVs and racks still cannot', () => {
  for (const kind of [
    'floor_lamp',
    'hektar_floor',
    'fado',
    'of_desk_lamp_small',
    'ceiling_light',
    'dc_ceiling_pendant_dome_55',
    'kt_ceiling_led_panel', // a ceiling light flagged as a wall piece
    'bd_ceiling_light',
    'dc_ceiling_track_3',
    'dc_sconce_classic', // a wall light
    'out_wall_lantern',
    'dc_led_strip_2m',
    'dc_fairy_lights_2m', // a string of lights on a wall
    'dc_string_lights_3m',
    'dc_candles_3',
    'out_post_lamp',
  ])
    assert.equal(swapProblem(placed(kind), CATALOG[kind]), null, kind);
  for (const kind of [
    'bd_tv_wall', // a wall piece that is not a light
    'ap_tv_55_wall',
    'lv_network_cabinet', // the wall cabinet with the rack's light strip
  ])
    assert.ok(swapProblem(placed(kind), CATALOG[kind]), kind);
  assert.ok(
    swapProblem({ ...placed('floor_lamp'), mount: { rack: 'r', u: 1 } }, CATALOG.floor_lamp),
  );
});

test('a floor lamp keeps its place, its height share and its colour, and its elevation is left alone', () => {
  const r = swap('hektar_floor', { x: 0.4, y: 1.6, z: 0.4 }, { elev: 0.1, entity: 'light.hektar' });
  assert.ok('piece' in r);
  assert.equal(r.patch.h, 1.8); // the old lamp was 1.8 m, so is the model
  assert.equal(r.patch.elev, undefined);
  assert.deepEqual(Object.keys(r.patch).sort(), ['d', 'h', 'kind', 'w']);
  assert.equal(r.piece.light?.role, 'floor');
  assert.equal(r.piece.light?.color, '#ffd9a0');
  near(r.piece.light?.y ?? 0, (1.55 / 1.8) * 1.8, 1e-3);
  assert.equal(r.piece.wall, undefined);
  assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(r.piece))), r.piece); // a stored valid piece
});

test('a pendant stays hung: its elevation follows the old light and it still hangs from the ceiling', () => {
  const r = swap('dc_ceiling_pendant_globe_45', { x: 0.5, y: 0.4, z: 0.5 });
  assert.ok('piece' in r);
  assert.equal(r.piece.light?.role, 'pendant');
  const def = CATALOG.dc_ceiling_pendant_globe_45;
  const elev = r.patch.elev ?? -1;
  // centred on the old light (1.8 m), under the 2.6 m ceiling
  near(elev + r.piece.h / 2, def.light!.y, 1e-2);
  assert.ok(elev + r.piece.h <= 2.6 + 1e-9);
  assert.ok(r.piece.w <= def.w + 1e-9);
  // the model piece is classified like the catalog pendant: no wall blocks it, it is not a floor piece
  const asDef = { h: r.piece.h, light: r.piece.light };
  assert.equal(classify(asDef, r.piece.kind), 'ceiling');
  assert.equal(
    classify(CATALOG.dc_ceiling_pendant_globe_45, 'dc_ceiling_pendant_globe_45'),
    'ceiling',
  );
  assert.equal(hangsFromCeiling(r.piece.kind, asDef), true);
});

test('a ceiling light that is flagged as a wall piece stays under the ceiling and is not a wall piece any more', () => {
  const r = swap('kt_ceiling_led_panel', { x: 0.6, y: 0.1, z: 0.6 });
  assert.ok('piece' in r);
  assert.equal(r.piece.wall, undefined);
  assert.equal(r.piece.light?.role, 'pendant');
  near((r.patch.elev ?? 0) + r.piece.h, 2.6, 1e-2); // its top is the ceiling
});

test('a wall light stays wall mounted with its back on the wall and hangs where the old one did', () => {
  const r = swap('dc_sconce_classic', { x: 0.2, y: 0.3, z: 0.1 }, { rot: 0 });
  assert.ok('piece' in r);
  assert.equal(r.piece.wall, true);
  assert.equal(r.piece.light?.role, 'wall');
  assert.ok((r.patch.elev ?? 0) > 1.2, 'at wall light height, not on the floor');
  // the depth changed (0.3 to the model's), so the centre moves along the front by half of it: the back stays on the wall
  near(r.patch.y ?? 0, 4 + (r.piece.d - 0.3) / 2, 1e-6);
  assert.equal(r.patch.x, 3);
});

test('a strip or string of lights takes the length of the piece it replaces', () => {
  const r = swap('dc_led_strip_3m_color', { x: 1, y: 0.04, z: 0.04 });
  assert.ok('piece' in r);
  assert.equal(r.piece.w, 3);
  assert.equal(r.piece.light?.role, 'strip');
  assert.equal(r.piece.light?.k, 0.5);
  assert.equal(r.patch.elev, undefined);
  const wall = swap('dc_fairy_lights_2m', { x: 1, y: 0.05, z: 0.05 });
  assert.ok('piece' in wall);
  assert.equal(wall.piece.wall, true); // a string on a wall stays on it
  assert.equal(wall.piece.w, 2);
});

test('fairy lights and candles carry their shimmer, and the picked glowing materials go on the piece', () => {
  const candle = swap('it_candle_pillar_white_7x12', { x: 0.07, y: 0.16, z: 0.07 }, {}, [
    'Flame',
    'Flame',
  ]);
  assert.ok('piece' in candle);
  assert.equal(candle.piece.light?.twinkle, 2);
  assert.deepEqual(candle.piece.glow, ['Flame']); // each key once
  const fairy = swap('sz_xm_fairy_wall', { x: 1, y: 0.05, z: 0.05 }); // a Christmas fairy-light curtain twinkles
  assert.ok('piece' in fairy);
  assert.ok((fairy.piece.light?.twinkle ?? 0) >= 1);
  const none = swap('floor_lamp');
  assert.ok('piece' in none);
  assert.equal(none.piece.glow, undefined);
});

test('a piece with a light on the side (a TV on a stand) is swapped as before: its light, no role, no hanging', () => {
  const r = swap('besta_tv', { x: 1.8, y: 1, z: 0.4 });
  assert.ok('piece' in r);
  assert.equal(r.piece.light?.role, undefined);
  assert.equal(r.piece.light?.color, '#7fb2ff');
  assert.equal(r.patch.elev, undefined);
});

test('a model without a size is refused for a lamp too', () => {
  const r = swap('floor_lamp', { x: 0, y: 0, z: 0 });
  assert.ok('problem' in r);
  assert.match(r.problem, /size/);
});
