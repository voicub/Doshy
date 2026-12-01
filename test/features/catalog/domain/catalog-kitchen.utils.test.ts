import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { APPLIANCE_SPLITS } from '@/features/catalog/domain/catalog-splits-appliances.utils';
import { KITCHEN_HOBS } from '@/features/catalog/domain/catalog-kitchen-hobs.utils';
import { KITCHEN_HOODS } from '@/features/catalog/domain/catalog-kitchen-hoods.utils';
import { KITCHEN_OVENS } from '@/features/catalog/domain/catalog-kitchen-ovens.utils';
import { KITCHEN_RANGES } from '@/features/catalog/domain/catalog-kitchen-ranges.utils';
import { KITCHEN_SINKS, KITCHEN_TAPS } from '@/features/catalog/domain/catalog-kitchen-sinks.utils';
import { searchKinds } from '@/features/catalog/domain/catalog-search.utils';
import { bounds } from '@/features/catalog/domain/part-kit.utils';

const LIBRARY = {
  ...KITCHEN_SINKS,
  ...KITCHEN_TAPS,
  ...KITCHEN_HOBS,
  ...KITCHEN_OVENS,
  ...KITCHEN_HOODS,
  ...KITCHEN_RANGES,
};
const TOL = 0.03;
const NOT_PERCHED = (k: string) =>
  CATALOG[k].wall ||
  k.startsWith('kt_range_') ||
  k === 'kt_sink_utility' ||
  /^kt_oven_(double|compact|steam|combi)/.test(k);

test('every kitchen library kind is registered in the catalog under a free id', () => {
  const claimed = [
    ...Object.keys(KITCHEN_SINKS),
    ...Object.keys(KITCHEN_TAPS),
    ...Object.keys(KITCHEN_HOBS),
    ...Object.keys(KITCHEN_OVENS),
    ...Object.keys(KITCHEN_HOODS),
    ...Object.keys(KITCHEN_RANGES),
  ];
  assert.equal(new Set(claimed).size, claimed.length);
  for (const k of claimed) assert.equal(CATALOG[k], LIBRARY[k], `${k} is overwritten in CATALOG`);
});

test('the parts of every library kind sit inside its w x d x h box and it has a label and search tags', () => {
  const bad: string[] = [];
  for (const [k, d] of Object.entries(LIBRARY)) {
    if (!(d.w > 0 && d.d > 0 && d.h > 0) || !d.label || !d.tags || !d.parts.length)
      bad.push(`${k} empty`);
    const o = bounds(d.parts.filter((p) => !p.detail));
    const out = [
      o.x0 < -d.w / 2 - TOL,
      o.x1 > d.w / 2 + TOL,
      o.z0 < -d.d / 2 - TOL,
      o.z1 > d.d / 2 + TOL,
      o.y0 < -TOL,
      o.y1 > d.h + TOL,
      o.y1 < d.h - TOL,
      o.x1 - o.x0 < d.w - 0.1,
      o.z1 - o.z0 < d.d - 0.1,
    ];
    if (out.some(Boolean))
      bad.push(
        `${k} ${d.w}x${d.d}x${d.h} vs ${JSON.stringify(o, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))}`,
      );
  }
  assert.deepEqual(bad, []);
});

test('perch and wall flags follow what the piece is: small ones rest on surfaces, hoods hang, ranges stand', () => {
  for (const k of Object.keys(LIBRARY)) {
    const d = CATALOG[k];
    if (NOT_PERCHED(k)) assert.equal(d.perch, undefined, `${k} must not perch`);
    else assert.equal(d.perch, true, `${k} must perch`);
  }
  for (const k of Object.keys(KITCHEN_HOODS).filter((x) => x !== 'kt_hood_downdraft_60'))
    assert.equal(CATALOG[k].wall, true, k);
});

test('hobs light their burners and zones with the linked entity', () => {
  for (const [k, d] of Object.entries(KITCHEN_HOBS))
    assert.ok(
      d.parts.some((p: Part) => p.glow),
      `${k} has no glow part`,
    );
});

test('the existing small countertop appliances now perch on counters', () => {
  for (const k of [
    'ap_hob_induction',
    'ap_microwave',
    'ap_coffee_espresso',
    'ap_coffee_pod',
    'ap_kettle',
    'ap_toaster',
    'ap_stand_mixer',
    'ap_air_fryer',
  ])
    assert.equal(CATALOG[k].perch, true, k);
  assert.equal(CATALOG.ap_ironing_board.perch, undefined);
});

test('search finds the new hobs and sinks by the words people type', () => {
  const kinds = Object.keys(CATALOG);
  const hits = (q: string) => new Set(searchKinds(CATALOG, kinds, q));
  for (const q of ['stove', 'cooktop', 'induction', 'hob', 'plate', 'electric stove'])
    assert.ok(hits(q).has('kt_hob_induction_5'), `${q} -> induction`);
  for (const q of ['stove', 'cooktop', 'hob', 'plate', 'electric stove'])
    assert.ok(hits(q).has('kt_hob_ceramic_4'), `${q} -> ceramic`);
  for (const q of ['stove', 'cooktop', 'hob']) assert.ok(hits(q).has('kt_hob_gas_steel_4'), q);
  for (const q of ['sink', 'faucet'])
    for (const k of Object.keys(KITCHEN_SINKS)) assert.ok(hits(q).has(k), `${q} -> ${k}`);
  for (const k of Object.keys(KITCHEN_TAPS)) assert.ok(hits('faucet').has(k), k);
});

test('every appliance split resolves and no part is lost', () => {
  const same = (a: Part, b: Part) =>
    a.c === b.c &&
    (a.shape ?? 'box') === (b.shape ?? 'box') &&
    a.s.every((n, i) => Math.abs(n - b.s[i]) < 2e-3) &&
    a.p.every((n, i) => Math.abs(n - b.p[i]) < 2e-3);
  for (const s of APPLIANCE_SPLITS) {
    const old = CATALOG[s.kind];
    assert.equal(old.legacy, true, s.kind);
    const [carcass, ...rest] = old.splitInto!;
    assert.equal(carcass.kind, s.carcass.kind);
    const c = CATALOG[carcass.kind];
    assert.ok(!c.legacy && c.w === old.w && c.d === old.d && c.h <= old.h, s.kind);
    const back: Part[] = old.splitInto!.flatMap((e) => {
      const t = CATALOG[e.kind];
      assert.ok(t, e.kind);
      return t.parts.map((p): Part => ({
        ...p,
        p: [p.p[0] + e.dx, p.p[1] + (e.elev ?? 0), p.p[2] + e.dy],
      }));
    });
    for (const e of rest) {
      assert.ok(Math.abs(e.dx) <= old.w / 2 + 0.05 && Math.abs(e.dy) <= old.d / 2 + 0.05, e.kind);
      assert.ok(CATALOG[e.kind].w > 0 && CATALOG[e.kind].h > 0);
    }
    for (const p of old.parts) {
      const at = back.findIndex((q) => same(p, q));
      assert.ok(at >= 0, `${s.kind}: a part is lost`);
      back.splice(at, 1);
    }
    assert.equal(back.length, 0, `${s.kind}: parts too many`);
  }
});

test('the washer-dryer stack splits into the existing washer and a stacked dryer; the iron is offered on its own', () => {
  const t = CATALOG.ap_washer_dryer_tower;
  assert.equal(t.splitInto![0].kind, 'ap_washer_front');
  assert.equal(CATALOG.ap_washer_front.legacy, undefined);
  assert.deepEqual([CATALOG.ap_washer_front.h, CATALOG.ap_washer_front.parts.length], [0.85, 20]);
  assert.equal(CATALOG.ap_iron_steam.legacy, undefined);
  assert.equal(CATALOG.ap_iron_steam.perch, true);
  assert.equal(CATALOG.ap_oven_tower_front.legacy, true);
  assert.equal(CATALOG.ap_ironing_board_bare.legacy, undefined);
});
