import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { ITEMS } from '@/features/catalog/domain/catalog-items.utils';
import { ALL_SPLITS } from '@/features/catalog/domain/catalog-splits.utils';
import { bounds } from '@/features/catalog/domain/part-kit.utils';

const EPS = 2e-3;
const TOL = 0.05; // parts may stick out of the footprint by a trim

const near = (a: number[], b: number[]) =>
  a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < EPS);
const same = (a: Part, b: Part) =>
  a.c === b.c &&
  (a.shape ?? 'box') === (b.shape ?? 'box') &&
  near(a.s, b.s) &&
  near(a.r ?? [0, 0, 0], b.r ?? [0, 0, 0]) &&
  near(a.p, b.p);

test('every derived split resolves: legacy composite, carcass and lifted items exist', () => {
  assert.ok(ALL_SPLITS.length > 0);
  const bad: string[] = [];
  for (const s of ALL_SPLITS) {
    const old = CATALOG[s.kind];
    const carcass = CATALOG[s.carcass.kind];
    if (!old?.legacy || !old.splitInto) {
      bad.push(`${s.kind} is not a legacy composite with a splitInto`);
      continue;
    }
    if (old.splitInto[0].kind !== s.carcass.kind) bad.push(`${s.kind} entry 0 is not the carcass`);
    if (!carcass || carcass.legacy) bad.push(`${s.carcass.kind} missing or legacy`);
    else if (carcass.w !== old.w || carcass.d !== old.d || carcass.h > old.h)
      bad.push(`${s.carcass.kind} footprint or height differs from ${s.kind}`);
    for (const e of old.splitInto) if (!CATALOG[e.kind]) bad.push(`${s.kind} -> ${e.kind} missing`);
  }
  assert.deepEqual(bad, []);
});

test('a split puts every part back: carcass plus lifted items equal the composite, so a separated plan looks the same', () => {
  const bad: string[] = [];
  for (const s of ALL_SPLITS) {
    const old = CATALOG[s.kind];
    const back: Part[] = old.splitInto!.flatMap((e) =>
      CATALOG[e.kind].parts.map((p): Part => ({
        ...p,
        p: [p.p[0] + e.dx, p.p[1] + (e.elev ?? 0), p.p[2] + e.dy],
      })),
    );
    for (const w of old.parts) {
      const at = back.findIndex((p) => same(p, w));
      if (at < 0) bad.push(`${s.kind}: part ${JSON.stringify(w.p)} ${w.c} is lost`);
      else back.splice(at, 1);
    }
    if (back.length) bad.push(`${s.kind}: ${back.length} parts too many`);
  }
  assert.deepEqual(bad, []);
});

test('lifted items and library items have sane sizes: the parts fit the footprint and stand on y = 0', () => {
  const kinds = new Set([
    ...Object.keys(ITEMS),
    ...ALL_SPLITS.flatMap((s) => CATALOG[s.kind].splitInto!.map((e) => e.kind)),
  ]);
  const bad: string[] = [];
  for (const k of kinds) {
    const d = CATALOG[k];
    if (!d) {
      bad.push(`${k} missing`);
      continue;
    }
    if (!(d.w > 0 && d.d > 0 && d.h > 0) || !d.label || !d.parts.length)
      bad.push(`${k} empty or zero size`);
    if (d.parts.some((p) => p.veg)) continue;
    const o = bounds(d.parts.filter((p) => !p.detail));
    if (
      o.x0 < -d.w / 2 - TOL ||
      o.x1 > d.w / 2 + TOL ||
      o.z0 < -d.d / 2 - TOL ||
      o.z1 > d.d / 2 + TOL
    )
      bad.push(`${k} parts outside the footprint`);
    if (o.y0 < -0.015 || o.y1 > d.h + TOL)
      bad.push(`${k} parts outside the height ${o.y0.toFixed(3)}..${o.y1.toFixed(3)} h ${d.h}`);
  }
  assert.deepEqual(bad, []);
});

test('library items follow the naming and wording rules', () => {
  const bad = Object.entries(ITEMS).flatMap(([k, d]) => [
    ...(/^it_[a-z0-9_]+$/.test(k) ? [] : [`${k} id`]),
    ...(/[\u2013\u2014]/.test(`${d.label} ${d.tags ?? ''}`) ? [`${k} dash`] : []),
    ...(d.legacy ? [`${k} legacy`] : []),
  ]);
  assert.deepEqual(bad, []);
});
