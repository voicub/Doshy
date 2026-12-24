import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  cleanGlowKeys,
  defaultGlowKeys,
  MAX_GLOW_MATERIALS,
} from '@/features/models/domain/light-glow.utils';

test('glow keys are kept when they are text keys of a material, each once', () => {
  assert.deepEqual(cleanGlowKeys(['Shade', 'Bulb', 'Shade']), ['Shade', 'Bulb']);
  assert.deepEqual(cleanGlowKeys(['Material 1']), ['Material 1']);
});

test('bad glow keys are dropped: not text, empty, too long, control characters, __proto__', () => {
  assert.deepEqual(cleanGlowKeys([1, null, {}, '', 'x'.repeat(65), 'a\nb', '__proto__', 'ok']), [
    'ok',
  ]);
  assert.equal(cleanGlowKeys(['']), undefined);
  assert.equal(cleanGlowKeys('Shade'), undefined);
  assert.equal(cleanGlowKeys(undefined), undefined);
  assert.equal(cleanGlowKeys({ 0: 'Shade' }), undefined);
});

test('a lamp has at most sixteen glowing materials', () => {
  const many = Array.from({ length: 40 }, (_, i) => `M${i}`);
  assert.equal(cleanGlowKeys(many)?.length, MAX_GLOW_MATERIALS);
});

test('a model made a light starts with its shade, bulb, glass and LED materials glowing, plus what the file marks emissive', () => {
  const rows = [
    { key: 'Base metal', emissive: false },
    { key: 'Lamp shade', emissive: false },
    { key: 'Bulb', emissive: false },
    { key: 'Material 1', emissive: true },
    { key: 'Cord', emissive: false },
    { key: 'Frosted GLASS', emissive: false },
  ];
  assert.deepEqual(defaultGlowKeys(rows), ['Lamp shade', 'Bulb', 'Material 1', 'Frosted GLASS']);
  assert.deepEqual(defaultGlowKeys([{ key: 'Wood', emissive: false }]), []);
  assert.deepEqual(defaultGlowKeys([]), []);
});
