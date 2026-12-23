import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cleanPiece } from '@/features/catalog/domain/custom-catalog.utils';
import {
  sketchfabCreditsOf,
  sketchfabLink,
  sketchfabSourceOf,
} from '@/features/catalog/domain/piece-credits.utils';
import { buildPack, parsePack } from '@/features/catalog/domain/piece-share.utils';
import { creditsOf, packCredit, sourceOf } from '@/features/polyhaven/domain/polyhaven-piece.utils';
import { creditsText, SKETCHFAB_CREDIT } from '@/features/models/domain/model-credits.utils';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';

const UID = '0123456789abcdef0123456789abcdef';
const UID2 = 'fedcba9876543210fedcba9876543210';
const attribution: ModelAttribution = {
  source: 'sketchfab',
  uid: UID,
  name: 'Cosy sofa',
  author: 'Jane',
  authorUrl: 'https://sketchfab.com/jane',
  license: 'by',
  licenseLabel: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  line: '',
  sourceUrl: `https://sketchfab.com/3d-models/cosy-sofa-${UID}`,
};
const GLB = Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]).toString('base64');
const piece = (kind: string, source: unknown, id = 'm_a') =>
  cleanPiece({
    kind,
    name: kind,
    w: 1,
    d: 1,
    h: 1,
    model: { id, ext: 'glb', bytes: 12 },
    source,
    at: 3,
  })!;

test('credits come from the pieces: one per model, link and licence from the uid and slug', () => {
  const a = piece('my_a_aaaa', sketchfabSourceOf(attribution));
  const again = piece('my_b_bbbb', sketchfabSourceOf(attribution), 'm_b');
  const other = piece(
    'my_c_cccc',
    { type: 'sketchfab', id: UID2, name: 'Door', license: 'cc0' },
    'm_c',
  );
  const ph = piece(
    'my_d_dddd',
    sourceOf({ id: 'Chair_01', name: 'Chair', authors: ['Joe'] }),
    'm_d',
  );
  const list = sketchfabCreditsOf([a, again, other, ph, { source: undefined }]);
  assert.deepEqual(list, [
    {
      uid: UID,
      name: 'Cosy sofa',
      author: 'Jane',
      authorUrl: 'https://sketchfab.com/jane',
      license: 'by',
      licenseLabel: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      sourceUrl: sketchfabLink(UID),
    },
    {
      uid: UID2,
      name: 'Door',
      author: 'Unknown',
      authorUrl: '',
      license: 'cc0',
      licenseLabel: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: sketchfabLink(UID2),
    },
  ]);
  assert.equal(sketchfabLink(UID), `https://sketchfab.com/3d-models/x-${UID}`);
});

test('the two credit lists never mix', () => {
  const sf = piece('my_a_aaaa', sketchfabSourceOf(attribution));
  const ph = piece(
    'my_d_dddd',
    sourceOf({ id: 'Chair_01', name: 'Chair', authors: ['Joe'] }),
    'm_d',
  );
  assert.deepEqual(
    creditsOf([sf, ph]).map((s) => s.id),
    ['Chair_01'],
  );
  assert.deepEqual(
    sketchfabCreditsOf([sf, ph]).map((c) => c.uid),
    [UID],
  );
  assert.deepEqual(sketchfabCreditsOf([]), []);
  // a Sketchfab-only pack does not get the Poly Haven author text
  assert.deepEqual(packCredit([sf], { author: '', licence: '' }), { author: '', licence: '' });
});

test('the plan file note names Sketchfab first and each model, or nothing', () => {
  const sf = piece('my_a_aaaa', sketchfabSourceOf(attribution));
  const text = creditsText(sketchfabCreditsOf([sf]));
  assert.equal(text[0], SKETCHFAB_CREDIT);
  assert.equal(text.length, 2);
  assert.match(text[1], /Cosy sofa.*Jane.*CC BY 4\.0/);
  assert.deepEqual(creditsText(sketchfabCreditsOf([])), []);
});

test('a shared piece keeps its Sketchfab source and gets no pack tag or file path', () => {
  const sf = {
    ...piece('my_a_aaaa', sketchfabSourceOf(attribution)),
    pack: { id: 'm_pk', name: 'x', at: 1 },
  };
  const built = buildPack({ name: 'Mine' }, [sf], [{ id: 'm_a', ext: 'glb', b64: GLB }], 1000);
  assert.ok(built.ok);
  const read = parsePack(built.text);
  assert.ok(read.ok);
  const [back] = read.pack.pieces;
  assert.equal(back.pack, undefined);
  assert.deepEqual(back.source, sketchfabSourceOf(attribution));
  assert.deepEqual(Object.keys(back.model ?? {}).sort(), ['bytes', 'ext', 'id']);
  const wire = JSON.parse(built.text);
  assert.deepEqual(Object.keys(wire.models[0]).sort(), ['b64', 'ext', 'id']);
  assert.deepEqual(Object.keys(wire.pieces[0].model).sort(), ['bytes', 'ext', 'id']);
  assert.doesNotMatch(built.text, /"(path|file|uri|url)"/);
});
