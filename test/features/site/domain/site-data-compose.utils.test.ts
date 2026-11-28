import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { composeSiteData } from '@/features/site/domain/site-data-compose.utils';
import {
  ELEVATION_ATTRIBUTION,
  TERRAIN_FAILED_NOTE,
  TERRAIN_NOTE,
} from '@/features/site/domain/site-elevation.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import type { SiteTerrain } from '@/features/site/domain/site.model';

const osm: unknown = JSON.parse(
  readFileSync(new URL('./site-osm.fixture.json', import.meta.url), 'utf8'),
);
const terrain: SiteTerrain = { n: 3, step: 50, h: [0, 0, 0, 0, 0, 0, 0, 0, 0], base: 12 };

test('both parts: OpenStreetMap shapes, the terrain, both credits, a complete entry', () => {
  const { data, complete } = composeSiteData(51.4779, -0.0015, 150, 7, {
    osm,
    ground: { terrain },
  });
  assert.equal(complete, true);
  assert.equal(data.version, 1);
  assert.equal(data.fetchedAt, 7);
  assert.deepEqual(data.center, { lat: 51.4779, lon: -0.0015 });
  assert.equal(data.radius, 150);
  assert.equal(data.buildings.length, 15);
  assert.equal(data.roads.length, 6);
  assert.equal(data.terrain, terrain);
  assert.ok(
    data.attribution.some((s) => s.includes('OpenStreetMap')) &&
      data.attribution.includes(ELEVATION_ATTRIBUTION),
  );
  assert.ok(data.notes.includes(TERRAIN_NOTE));
});

test('elevation down: buildings still come, with a plain note and no terrain; partial', () => {
  const { data, complete } = composeSiteData(51.4779, -0.0015, 150, 5, {
    osm,
    ground: { note: TERRAIN_FAILED_NOTE },
  });
  assert.equal(complete, false);
  assert.equal(data.terrain, undefined);
  assert.equal(data.buildings.length, 15);
  assert.ok(data.notes.includes(TERRAIN_FAILED_NOTE), 'the gap is explained');
  assert.ok(!data.attribution.includes(ELEVATION_ATTRIBUTION));
});

test('OpenStreetMap down: the ground still comes, with a note and no OpenStreetMap credit; partial', () => {
  const { data, complete } = composeSiteData(51.4779, -0.0015, 150, 5, {
    osm: undefined,
    ground: { terrain },
  });
  assert.equal(complete, false);
  assert.equal(data.buildings.length, 0);
  assert.ok(data.terrain);
  assert.ok(data.notes.length > 1, 'the gap is explained');
  assert.ok(!data.attribution.some((s) => s.includes('OpenStreetMap')));
});

test('both down: a 502 sentence', () => {
  assert.throws(
    () => composeSiteData(1, 2, 150, 5, { osm: undefined, ground: { note: TERRAIN_FAILED_NOTE } }),
    (e: unknown) => e instanceof SiteError && e.status === 502 && !/504|429/.test(e.message),
  );
});
