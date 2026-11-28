import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  decodeCursor,
  encodeCursor,
  interleave,
  nextCursor,
  searchQuery,
  shapeSearch,
} from '@/features/models/domain/sketchfab-search.utils';
import { hit, LABEL, uid } from '@test/features/models/domain/model-files.fixture';

test('shapeSearch drops everything that is not clearly allowed and picks a thumbnail', () => {
  const { hits, next } = shapeSearch(
    {
      cursors: { next: 'n1' },
      results: [
        hit(1, LABEL.by),
        hit(2, 'CC Attribution-NonCommercial'),
        hit(3, 'CC Attribution-NoDerivs'),
        hit(4, 'Standard'),
        hit(5, 'Free Standard'),
        hit(6, LABEL.by, { isAgeRestricted: true }),
        hit(7, LABEL.by, { isDownloadable: false }),
        hit(8, LABEL.by, { archives: { glb: { size: 70_000_000 }, gltf: { size: 80_000_000 } } }),
        hit(9, LABEL.by, { archives: { glb: { size: 70_000_000 }, gltf: { size: 9_000_000 } } }),
        hit(10, LABEL.by, { archives: {} }),
        hit(11, LABEL.by, { uid: 'not-a-uid' }),
        hit(12, LABEL['by-sa']),
        hit(13, LABEL.by, {
          thumbnails: {
            images: [
              { width: 64, url: 'https://img/64' },
              { width: 128, url: 'http://img/128' },
            ],
          },
        }),
      ],
    },
    'by',
  );
  assert.deepEqual(
    hits.map((h) => h.uid),
    [uid(1), uid(9), uid(10), uid(13)],
  );
  assert.equal(next, 'n1');
  assert.equal(hits[0].thumb, 'https://img/256');
  assert.equal(hits[0].glbBytes, 5_000_000);
  assert.equal(hits[0].license.slug, 'by');
  assert.equal(hits[0].author, 'Jane Doe');
  assert.deepEqual(
    [hits[0].tags, hits[0].likes, hits[0].views, hits[0].published],
    [['suv', 'asx'], 1, 101, '2020-05-17'],
  );
  assert.equal(hits[2].glbBytes, null);
  assert.deepEqual(
    [hits[0].textures, hits[0].textureMax, hits[2].textures, hits[2].textureMax],
    [3, 2048, null, null],
  );
  assert.equal(hits[3].thumb, 'https://img/64', 'http thumbnails are ignored, largest https wins');
  assert.equal(shapeSearch(null).hits.length, 0);
});

test('a page link round trips the upstream cursors of the licences that still have pages', () => {
  const link = encodeCursor({ by: 'c1', cc0: 'c2' });

  assert.deepEqual(decodeCursor(link), { by: 'c1', cc0: 'c2' });
  assert.equal(
    nextCursor([
      { slug: 'by', hits: [], next: 'c1' },
      { slug: 'cc0', hits: [], next: null },
    ]),
    encodeCursor({ by: 'c1' }),
  );
  assert.equal(nextCursor([{ slug: 'by', hits: [], next: null }]), null);
});

test('a page link that is not ours is refused, and an upstream cursor that is too long is dropped', () => {
  assert.equal(decodeCursor('%%%'), null);
  assert.equal(decodeCursor(Buffer.from('not json').toString('base64url')), null);
  assert.deepEqual(decodeCursor(encodeCursor({ by: 'x'.repeat(501), cc0: 'ok' })), { cc0: 'ok' });
});

test('one licence query asks for downloadable models of that licence, most liked first, cars only unless told otherwise', () => {
  const q = searchQuery('golf', 'cc0', { cursor: 'next' });

  assert.deepEqual(Object.fromEntries(q), {
    type: 'models',
    downloadable: 'true',
    q: 'golf',
    count: '24',
    max_face_count: '200000',
    license: 'cc0',
    sort_by: '-likeCount',
    categories: 'cars-vehicles',
    cursor: 'next',
  });
  const heavy = Object.fromEntries(searchQuery('golf', 'by', { heavy: true, anyCategory: true }));
  assert.equal(heavy.max_face_count, '1000000');
  assert.equal('categories' in heavy, false);
  assert.equal('cursor' in heavy, false);
});

test('interleave puts each licence list in rank order, most liked first among equals, and shows a model once', () => {
  const h = (n: number, likes: number) =>
    shapeSearch({ results: [hit(n, LABEL.by, { likeCount: likes })] }).hits[0];
  const merged = interleave([
    { slug: 'by', hits: [h(1, 10), h(2, 3)], next: null },
    { slug: 'by-sa', hits: [h(3, 20), h(1, 10)], next: null },
  ]);

  assert.deepEqual(
    merged.map((x) => x.uid),
    [uid(3), uid(1), uid(2)],
  );
});
