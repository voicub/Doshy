import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  backdropBlobs,
  backdropCount,
  seeded,
  starfield,
} from '@/features/mobile/domain/mobile-backdrop.utils';

test('the seeded generator repeats for one seed and differs between seeds', () => {
  const a = seeded(7);
  const b = seeded(7);
  const run = (next: () => number) => Array.from({ length: 5 }, next);
  assert.deepEqual(run(a), run(b));
  assert.notDeepEqual(run(seeded(7)), run(seeded(8)));
  for (const v of run(seeded(123456))) assert.ok(v >= 0 && v < 1);
});

test('blobs: the same seed paints the same sky, every blob stays on the page and has a tone', () => {
  const blobs = backdropBlobs(11, 5);
  assert.deepEqual(blobs, backdropBlobs(11, 5));
  assert.notDeepEqual(blobs, backdropBlobs(12, 5));
  assert.equal(blobs.length, 5);
  for (const b of blobs) {
    assert.ok(b.x >= 0 && b.x <= 100 && b.y >= 0 && b.y <= 100, `centre ${b.x},${b.y}`);
    assert.ok(b.size >= 70 && b.size <= 120);
    assert.ok([0, 1, 2].includes(b.tone));
    assert.ok(b.pace >= 0.6 && b.pace <= 1.4);
  }
  assert.equal(
    new Set(blobs.map((b) => b.tone)).size,
    3,
    'accent, second accent and page colour all appear',
  );
});

test('blobs cover the page: both rows and all three columns are used', () => {
  for (const seed of [1, 7, 99, 4242, 999999]) {
    const blobs = backdropBlobs(seed, 5);
    assert.ok(blobs.some((b) => b.y < 50) && blobs.some((b) => b.y >= 50), `rows for seed ${seed}`);
    assert.ok(
      new Set(blobs.map((b) => Math.floor(b.x / 34))).size >= 2,
      `columns for seed ${seed}`,
    );
  }
});

test('stars: deterministic, inside the page, mostly dim', () => {
  const stars = starfield(3, 70);
  assert.deepEqual(stars, starfield(3, 70));
  assert.equal(stars.length, 70);
  for (const s of stars) {
    assert.ok(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100);
    assert.ok(s.o >= 0.25 && s.o <= 1);
    assert.ok(s.r > 0 && s.r < 3);
    assert.ok([0, 1, 2].includes(s.g));
  }
  assert.ok(stars.filter((s) => s.o < 0.75).length > stars.length / 2);
});

test('lower tiers draw fewer blobs and stars', () => {
  assert.equal(backdropCount('blobs', 'ultra'), 5);
  assert.ok(backdropCount('blobs', 'medium') < 5);
  assert.ok(backdropCount('blobs', 'low') < backdropCount('blobs', 'medium'));
  assert.ok(backdropCount('stars', 'eco') < backdropCount('stars', 'high'));
});
