import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseSiteQuery, siteKey } from '@/features/site/domain/site-query.utils';

const q = (s: string) => parseSiteQuery(new URLSearchParams(s));

test('query validation: plain decimals in range, a radius of 100 to 600, everything else is a sentence', () => {
  assert.deepEqual(q('lat=51.4779&lon=-0.0015&radius=250'), {
    lat: 51.4779,
    lon: -0.0015,
    radius: 250,
    fresh: false,
  });
  assert.deepEqual(
    q('lat=51.47790000081094&lon=-0.00150002973862&radius=250'),
    { lat: 51.47790000081094, lon: -0.00150002973862, radius: 250, fresh: false },
    'what Home Assistant stores',
  );
  assert.deepEqual(q('lat=-33&lon=-70.5&radius=100&fresh=1'), {
    lat: -33,
    lon: -70.5,
    radius: 100,
    fresh: true,
  });
  for (const bad of [
    '',
    'lat=47&lon=23',
    'lat=47&radius=250',
    'lat=91&lon=0&radius=250',
    'lat=0&lon=181&radius=250',
    'lat=1e1&lon=0&radius=250',
    'lat=NaN&lon=0&radius=250',
    'lat=47,5&lon=23&radius=250',
    'lat=%2047&lon=23&radius=250',
    'lat=47&lon=23&radius=99',
    'lat=47&lon=23&radius=601',
    'lat=47&lon=23&radius=abc',
    'lat=47&lon=23&radius=250;drop',
    'lat=47)&lon=23&radius=250',
    'lat=47&lon=23&radius=-250',
  ])
    assert.equal(typeof q(bad), 'string', bad);
});

test('cache key: five decimals and a 50 m radius step', () => {
  assert.deepEqual(siteKey({ lat: 51.4779004, lon: -0.0014997, radius: 250 }), {
    key: '51.47790_-0.00150_r250',
    lat: 51.4779,
    lon: -0.0015,
    radius: 250,
  });
  assert.equal(siteKey({ lat: 1, lon: 2, radius: 251 }).radius, 300);
  assert.equal(siteKey({ lat: 1, lon: 2, radius: 600 }).radius, 600);
  assert.equal(siteKey({ lat: 1, lon: 2, radius: 100 }).radius, 100);
});
