import assert from 'node:assert/strict';
import { test } from 'vitest';
import { attributionLine, isUid, licenseSlug } from '@/features/models/domain/model-license.utils';
import { uid } from '@test/features/models/domain/model-files.fixture';

test('uid validation', () => {
  assert.ok(isUid(uid(1)));
  for (const bad of [
    '',
    'abc',
    uid(10).toUpperCase(),
    uid(1) + '0',
    '../' + uid(1).slice(3),
    5,
    null,
  ])
    assert.equal(isUid(bad), false);
});

test('licence mapping: only cc0, by and by-sa pass', () => {
  assert.equal(licenseSlug('cc0'), 'cc0');
  assert.equal(licenseSlug('by'), 'by');
  assert.equal(licenseSlug('by-sa'), 'by-sa');
  assert.equal(licenseSlug('CC Attribution'), 'by');
  assert.equal(licenseSlug('CC Attribution-ShareAlike'), 'by-sa');
  assert.equal(licenseSlug('CC0 Public Domain'), 'cc0');
  for (const no of [
    'by-nd',
    'by-nc',
    'by-nc-sa',
    'by-nc-nd',
    'free-st',
    'st',
    'ed',
    'CC Attribution-NoDerivs',
    'CC Attribution-NonCommercial',
    'CC Attribution-NonCommercial-ShareAlike',
    'CC Attribution-NonCommercial-NoDerivs',
    'Free Standard',
    'Standard',
    'Editorial',
    '',
    'mystery',
    undefined,
    3,
  ]) {
    assert.equal(licenseSlug(no), null, String(no));
  }
});

test('attribution lines name author, licence, source and Sketchfab', () => {
  const base = {
    name: 'Mitsubishi ASX',
    author: 'Jane Doe',
    authorUrl: 'https://sketchfab.com/jane',
    sourceUrl: `https://sketchfab.com/3d-models/x-${uid(1)}`,
  };
  assert.equal(
    attributionLine({ ...base, license: 'by' }),
    `"Mitsubishi ASX" by Jane Doe (https://sketchfab.com/jane) is licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Source: https://sketchfab.com/3d-models/x-${uid(1)}. Provided by Sketchfab.`,
  );
  assert.match(
    attributionLine({ ...base, license: 'by-sa' }),
    /licensed under CC BY-SA 4\.0 \(https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/\)/,
  );
  assert.match(
    attributionLine({ ...base, license: 'cc0' }),
    /is dedicated to the public domain \(CC0 1\.0\)\. Source: .* Provided by Sketchfab\.$/,
  );
});
