import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  DEFAULT_AVG,
  DEFAULT_SCALE_M,
  SCALE_RANGE_M,
  floorPhotoIdOf,
  sanitizeFloorPhoto,
} from '@/features/floor-photo/domain/floor-photo.model';

const good = {
  resourceId: 'floor-0123456789abcdef01234567',
  scaleM: 0.4,
  rotation: 90,
  avg: '#a08060',
};

test('a good floor photo is kept as it is', () => {
  assert.deepEqual(sanitizeFloorPhoto(good), good);
});

test('garbage is dropped: a missing or unsafe id, or not a record at all', () => {
  for (const bad of [
    null,
    undefined,
    3,
    'x',
    [],
    {},
    { ...good, resourceId: 'no way' },
    { ...good, resourceId: '../x' },
    { ...good, resourceId: 7 },
    { ...good, resourceId: 'a'.repeat(65) },
  ]) {
    assert.equal(sanitizeFloorPhoto(bad), undefined, JSON.stringify(bad));
  }
});

test('the scale is clamped, the turn is normalised and a bad colour falls back', () => {
  assert.equal(sanitizeFloorPhoto({ ...good, scaleM: 0 })?.scaleM, SCALE_RANGE_M.min);
  assert.equal(sanitizeFloorPhoto({ ...good, scaleM: 99 })?.scaleM, SCALE_RANGE_M.max);
  assert.equal(sanitizeFloorPhoto({ ...good, scaleM: 'big' })?.scaleM, DEFAULT_SCALE_M);
  assert.equal(sanitizeFloorPhoto({ ...good, scaleM: NaN })?.scaleM, DEFAULT_SCALE_M);
  assert.equal(sanitizeFloorPhoto({ ...good, rotation: 450 })?.rotation, 90);
  assert.equal(sanitizeFloorPhoto({ ...good, rotation: -180 })?.rotation, 180);
  assert.equal(sanitizeFloorPhoto({ ...good, rotation: Infinity })?.rotation, 0);
  assert.equal(sanitizeFloorPhoto({ ...good, avg: 'red' })?.avg, DEFAULT_AVG);
  assert.equal(sanitizeFloorPhoto({ ...good, avg: '#A08060' })?.avg, '#a08060');
  assert.deepEqual(
    Object.keys(sanitizeFloorPhoto({ ...good, extra: 1 }) ?? {}).sort(),
    ['avg', 'resourceId', 'rotation', 'scaleM'],
    'unknown fields are not carried along',
  );
});

test("the id is the content's fingerprint", () => {
  assert.equal(
    floorPhotoIdOf('0123456789abcdef0123456789abcdef0123'),
    'floor-0123456789abcdef01234567',
  );
});
