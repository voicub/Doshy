import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BASE_DINING } from '@/features/catalog/domain/catalog-base-dining.utils';
import { HOME_KITCHEN } from '@/features/catalog/domain/catalog-home-kitchen.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { bounds } from '@/features/catalog/domain/part-kit.utils';

const LEGACY = [
  'kt_hob_oven',
  'kt_sink_unit',
  'kt_wall_unit_hood',
  'kt_fridge_steel',
  'sink_unit',
  'kettle_set',
] as const;
const PARTS: Record<string, number> = {
  kt_hob_oven: 32,
  kt_sink_unit: 37,
  kt_wall_unit_hood: 10,
  kt_fridge_steel: 36,
  sink_unit: 25,
  kettle_set: 18,
};
const NEW = [
  'kt_base_oven_housing',
  'kt_base_sink_empty',
  'kt_wall_unit_slim',
  'kt_fridge_steel_plain',
  'kt_hob_gas_black_4',
  'kt_oven_front_black',
  'kt_sink_granite_tap',
  'kt_dish_rack_black',
  'kt_hood_slim_black',
  'kt_fridge_magnets',
  'sink_unit_plain',
  'kitchen_sink_steel_tap',
  'kettle_mat',
  'kettle_steel_black',
  'toaster_steel',
  'mug_terracotta',
  'mug_blue',
];
const PERCHED = [
  'kt_hob_gas_black_4',
  'kt_sink_granite_tap',
  'kt_dish_rack_black',
  'kt_fridge_magnets',
  'kitchen_sink_steel_tap',
  'kettle_mat',
  'kettle_steel_black',
  'toaster_steel',
  'mug_terracotta',
  'mug_blue',
];

test('the legacy composites keep their parts and are marked legacy with a split recipe', () => {
  for (const k of LEGACY) {
    const d = CATALOG[k];
    assert.equal(d.parts.length, PARTS[k], `${k} part count`);
    assert.equal(d.legacy, true, k);
    assert.ok(d.splitInto && d.splitInto.length >= 2, k);
  }
});

test('new kinds are unique, sane and carry label, tags and perch where they sit on a counter', () => {
  for (const k of NEW) {
    const d = CATALOG[k];
    assert.ok(d, `${k} missing from CATALOG`);
    assert.ok(d.label.length > 0 && d.tags, `${k} label/tags`);
    assert.ok(d.w > 0 && d.d > 0 && d.h > 0, k);
    const o = bounds(d.parts.filter((p) => !p.detail));
    assert.ok(o.x0 >= -d.w / 2 - 0.03 && o.x1 <= d.w / 2 + 0.03, `${k} x`);
    assert.ok(o.z0 >= -d.d / 2 - 0.03 && o.z1 <= d.d / 2 + 0.03, `${k} z`);
    assert.ok(o.y0 >= -0.03 && o.y1 <= d.h + 0.03, `${k} y`);
  }
  for (const k of PERCHED) assert.equal(CATALOG[k].perch, true, k);
  assert.equal(CATALOG.kt_hood_slim_black.wall, true);
  assert.equal(CATALOG.kt_hob_gas_black_4.tags?.includes('hob'), true);
  assert.equal(CATALOG.kt_sink_granite_tap.tags?.includes('tap'), true);
  // the offered lifts are in the catalog drawer; the old-look oven front is not, and does not float onto counters
  for (const k of NEW.filter((n) => n !== 'kt_oven_front_black'))
    assert.equal(CATALOG[k].legacy, undefined, k);
  assert.equal(CATALOG.kt_oven_front_black.legacy, true);
  assert.equal(CATALOG.kt_oven_front_black.perch, undefined);
});

test('every split resolves: carcass first, same footprint, no taller, items inside the footprint', () => {
  for (const k of LEGACY) {
    const d = CATALOG[k];
    const [carcass, ...items] = d.splitInto!;
    const c = CATALOG[carcass.kind];
    assert.ok(c && !c.legacy, `${k} carcass`);
    assert.equal(carcass.dx, 0);
    assert.equal(c.w, d.w);
    assert.equal(c.d, d.d);
    assert.ok(c.h <= d.h, `${k} carcass height`);
    assert.ok(items.length > 0, k);
    for (const s of items) {
      assert.ok(CATALOG[s.kind], `${k} -> ${s.kind}`);
      assert.ok(
        Math.abs(s.dx) <= d.w / 2 + 0.05 && Math.abs(s.dy) <= d.d / 2 + 0.05,
        `${k} -> ${s.kind} centre`,
      );
    }
  }
});

test('carcass plus lifted parts lose nothing (except the hand made oven niche)', () => {
  for (const k of LEGACY.filter((l) => l !== 'kt_hob_oven' && l !== 'kettle_set')) {
    const d = CATALOG[k];
    const total = d.splitInto!.reduce((n, s) => n + CATALOG[s.kind].parts.length, 0);
    assert.equal(total, d.parts.length, k);
  }
  // kettle set: the four lifted items hold every legacy part, the carcass is the added mat
  const set = CATALOG.kettle_set;
  const lifted = set.splitInto!.slice(1).reduce((n, s) => n + CATALOG[s.kind].parts.length, 0);
  assert.equal(lifted, set.parts.length);
  // oven unit: hob + oven front + the kept carcass parts (7) account for the legacy parts
  const oven = CATALOG.kt_hob_oven;
  const liftedOven = oven.splitInto!.slice(1).reduce((n, s) => n + CATALOG[s.kind].parts.length, 0);
  assert.equal(liftedOven + 7, oven.parts.length);
  assert.ok(CATALOG.kt_base_oven_housing.parts.length > 7);
});

test('the kitchen records export the new ids without clashing', () => {
  for (const k of NEW) assert.ok(k in HOME_KITCHEN || k in BASE_DINING, k);
  for (const k of NEW) assert.ok(!(k in HOME_KITCHEN && k in BASE_DINING), k);
});
