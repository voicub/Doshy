import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { searchKinds } from '@/features/catalog/domain/catalog-search.utils';

test('the extractor fan is a ceiling climate piece with a spinning impeller', () => {
  const d = CATALOG.ap_extractor_fan;
  assert.ok(d);
  assert.equal(d.cat, 'Climate');
  assert.equal(d.h, 2.6);
  assert.ok(d.parts.some((p) => p.spin && p.spin.rpm > 0));
  assert.ok(Math.min(...d.parts.map((p) => p.p[1] - p.s[1] / 2)) > 2.5);
  assert.ok(Math.max(...d.parts.map((p) => p.p[1] + p.s[1] / 2)) <= 2.6 + 1e-6);
});

test('catalog search finds the extractor fan', () => {
  for (const q of ['extractor', 'ventilation', 'exhaust', 'fan'])
    assert.ok(searchKinds(CATALOG, Object.keys(CATALOG), q).includes('ap_extractor_fan'), q);
});
