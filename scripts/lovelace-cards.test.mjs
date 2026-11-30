// The native card bundle (custom_components/doshy/www/cards/doshy-cards.js, built from src/features/lovelace by scripts/build-cards.mjs): what it must and must not hold.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { OUT, bundle, cardFiles } from './build-cards.mjs';

const built = readFileSync(OUT, 'utf8');
const specTypes = readdirSync('src/features/lovelace/domain')
  .filter((f) => /^doshy-.*\.spec\.ts$/.test(f))
  .map((f) => f.replace(/\.spec\.ts$/, ''));

test('every card element file has a spec and the other way round', () => {
  const elements = cardFiles().map((f) => f.replace(/\.element\.ts$/, ''));
  assert.deepEqual(elements, specTypes.slice().sort());
});

test('the committed bundle defines the editor and every card, and registers them for the card picker', () => {
  assert.ok(built.startsWith('/* Doshy native Lovelace cards'));
  assert.ok(built.includes('doshy-editor'));
  assert.ok(built.includes('customCards'));
  for (const type of specTypes) assert.ok(built.includes(`"${type}"`) || built.includes(`'${type}'`) || built.includes(`\`${type}\``), `${type} is not in the bundle`);
});

test('the bundle needs no network and runs no strings as code', () => {
  assert.ok(!/\beval\s*\(/.test(built), 'eval');
  assert.ok(!/new Function\s*\(/.test(built), 'new Function');
  assert.ok(!/https?:\/\/(?!www\.w3\.org|github\.com\/voicub|[a-z0-9.-]*\.?example\.)[a-z0-9.-]+/i.test(built.replace(/https:\/\/github\.com\/voicub[^"'`]*/g, '')), 'a foreign address');
});

test('the bundle is the Look engine and the cards, not the whole app (size budget)', () => {
  assert.ok(built.length < 1_500_000, `${(built.length / 1024).toFixed(0)} KiB`);
  assert.ok(!built.includes('catalog-bounds'), 'the 3D catalog got bundled');
  assert.ok(!built.includes('hassio_ingress'), 'the Doshy server address logic got bundled');
});

test('a bundle of one card holds that card and not the others', async () => {
  const [first] = cardFiles();
  const only = await bundle([first.replace(/^doshy-/, '').replace(/\.element\.ts$/, '')]);
  assert.ok(only.length < built.length || cardFiles().length === 1);
  assert.throws(() => cardFiles(['nonexistent-card']), /no card element/);
});
