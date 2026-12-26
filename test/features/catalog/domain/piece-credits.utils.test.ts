import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cleanPiece } from '@/features/catalog/domain/custom-catalog.utils';
import {
  modelCreditsOf,
  pieceSourceOf,
  planCreditLines,
  sketchfabLink,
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
  const a = piece('my_a_aaaa', pieceSourceOf(attribution));
  const again = piece('my_b_bbbb', pieceSourceOf(attribution), 'm_b');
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
  const list = modelCreditsOf([a, again, other, ph, { source: undefined }]);
  assert.deepEqual(list, [
    {
      source: 'sketchfab',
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
      source: 'sketchfab',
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
  const sf = piece('my_a_aaaa', pieceSourceOf(attribution));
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
    modelCreditsOf([sf, ph]).map((c) => c.uid),
    [UID],
  );
  assert.deepEqual(modelCreditsOf([]), []);
  // a Sketchfab-only pack does not get the Poly Haven author text
  assert.deepEqual(packCredit([sf], { author: '', licence: '' }), { author: '', licence: '' });
});

test('the plan file note names Sketchfab first and each model, or nothing', () => {
  const sf = piece('my_a_aaaa', pieceSourceOf(attribution));
  const text = creditsText(modelCreditsOf([sf]));
  assert.equal(text[0], SKETCHFAB_CREDIT);
  assert.equal(text.length, 2);
  assert.match(text[1], /Cosy sofa.*Jane.*CC BY 4\.0/);
  assert.deepEqual(creditsText(modelCreditsOf([])), []);
  assert.deepEqual(planCreditLines([]), []);
});

const pizza: ModelAttribution = {
  source: 'polypizza',
  uid: 'aB3dE5gH7j',
  name: 'Low chair',
  author: 'Kenney',
  authorUrl: 'https://poly.pizza/u/Kenney',
  license: 'by',
  licenseLabel: 'CC BY 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
  line: '',
  sourceUrl: 'https://poly.pizza/m/aB3dE5gH7j',
};
const smith: ModelAttribution = {
  source: 'smithsonian',
  uid: '3d_package:12345678-1234-1234-1234-123456789abc',
  name: 'Old vase',
  author: '',
  authorUrl: '',
  license: 'cc0',
  licenseLabel: 'CC0 1.0',
  licenseUrl: '',
  line: '',
  sourceUrl: 'https://3d.si.edu/object/3d/old-vase',
};
const link: ModelAttribution = {
  source: 'url',
  uid: 'https://example.com/files/lamp.glb',
  name: 'Lamp',
  author: 'Sam',
  authorUrl: '',
  license: 'other',
  licenseLabel: 'Studio licence',
  licenseUrl: 'https://example.com/licence',
  line: '',
  sourceUrl: 'https://example.com/lamp',
};

test('pieceSourceOf gives the right variant and cleanPiece keeps it', () => {
  const ph = pieceSourceOf({ ...pizza, source: 'polyhaven', uid: 'Chair_01', name: 'Chair' });
  assert.deepEqual(ph, { type: 'polyhaven', id: 'Chair_01', name: 'Chair', authors: 'Kenney' });
  for (const a of [pizza, smith, link]) {
    const s = pieceSourceOf(a);
    assert.equal(s.type, a.source);
    assert.deepEqual(piece('my_x_xxxx', s).source, s);
  }
  assert.deepEqual(pieceSourceOf(pizza), { ...pieceSourceOf(pizza), url: pizza.sourceUrl });
});

test('modelCreditsOf covers every library but Poly Haven, links per source', () => {
  const ps = [pizza, smith, link, pizza].map((a, i) =>
    piece(`my_p${i}_aaaa`, pieceSourceOf(a), `m_${i}`),
  );
  const ph = piece('my_h_hhhh', sourceOf({ id: 'Chair_01', name: 'Chair', authors: [] }), 'm_h');
  const list = modelCreditsOf([...ps, ph]);
  assert.deepEqual(
    list.map((c) => [c.source, c.sourceUrl, c.licenseLabel]),
    [
      ['polypizza', 'https://poly.pizza/m/aB3dE5gH7j', 'CC BY 3.0'],
      ['smithsonian', 'https://3d.si.edu/object/3d/old-vase', 'CC0 1.0'],
      ['url', 'https://example.com/lamp', 'Studio licence'],
    ],
  );
  assert.equal(list[1].author, 'Unknown');
});

test('the plan note has each library sentence, each model line and one Poly Haven line', () => {
  const ps = [pizza, smith, link].map((a, i) => piece(`my_p${i}_aaaa`, pieceSourceOf(a), `m_${i}`));
  const ph = piece('my_h_hhhh', sourceOf({ id: 'Chair_01', name: 'Chair', authors: [] }), 'm_h');
  const lines = planCreditLines([...ps, ph]);
  assert.equal(lines[0], 'Models provided by Poly Pizza');
  assert.equal(lines[1], 'Smithsonian Open Access, 3D models from the Smithsonian Institution');
  assert.equal(lines.length, 2 + 3 + 1);
  assert.match(
    lines.join('\n'),
    /"Low chair" by Kenney \(https:\/\/poly\.pizza\/u\/Kenney\) is licensed under CC BY 3\.0/,
  );
  assert.match(lines.join('\n'), /"Old vase" by Unknown is dedicated to the public domain/);
  assert.equal(lines.at(-1), '3D assets from Poly Haven (https://polyhaven.com), free and CC0.');
  assert.doesNotMatch(lines.join('\n'), /Sketchfab/);
});

test('a shared piece keeps its Sketchfab source and gets no pack tag or file path', () => {
  const sf = {
    ...piece('my_a_aaaa', pieceSourceOf(attribution)),
    pack: { id: 'm_pk', name: 'x', at: 1 },
  };
  const built = buildPack({ name: 'Mine' }, [sf], [{ id: 'm_a', ext: 'glb', b64: GLB }], 1000);
  assert.ok(built.ok);
  const read = parsePack(built.text);
  assert.ok(read.ok);
  const [back] = read.pack.pieces;
  assert.equal(back.pack, undefined);
  assert.deepEqual(back.source, pieceSourceOf(attribution));
  assert.deepEqual(Object.keys(back.model ?? {}).sort(), ['bytes', 'ext', 'id']);
  const wire = JSON.parse(built.text);
  assert.deepEqual(Object.keys(wire.models[0]).sort(), ['b64', 'ext', 'id']);
  assert.deepEqual(Object.keys(wire.pieces[0].model).sort(), ['bytes', 'ext', 'id']);
  assert.doesNotMatch(built.text, /"(path|file|uri|url)"/);
});

const ownFile: ModelAttribution = {
  source: 'file',
  uid: 'abcdef0123456789',
  name: 'Oak table',
  author: '',
  authorUrl: '',
  license: 'other',
  licenseLabel: 'My own file',
  licenseUrl: '',
  line: '',
  sourceUrl: '',
};

test('pieceSourceOf keeps the fields of a file and cleanPiece keeps the source', () => {
  const withAuthor: ModelAttribution = {
    ...ownFile,
    author: 'Ana',
    authorUrl: 'https://ana.example/me',
    sourceUrl: 'https://shop.example/oak',
  };

  assert.deepEqual(pieceSourceOf(withAuthor), {
    type: 'file',
    id: 'abcdef0123456789',
    name: 'Oak table',
    authors: 'Ana',
    authorUrl: 'https://ana.example/me',
    license: 'other',
    licenseLabel: 'My own file',
    url: 'https://shop.example/oak',
  });
  for (const a of [ownFile, withAuthor]) {
    const s = pieceSourceOf(a);
    assert.deepEqual(piece('my_f_ffff', s).source, s);
  }
});

test('modelCreditsOf shows the author Me for a file without one and no source link', () => {
  const list = modelCreditsOf([piece('my_f_ffff', pieceSourceOf(ownFile), 'm_f')]);

  assert.equal(list.length, 1);
  assert.equal(list[0].author, 'Me');
  assert.equal(list[0].sourceUrl, '');
  assert.equal(list[0].licenseLabel, 'My own file');
});

test('modelCreditsOf keeps the author a file was given', () => {
  const list = modelCreditsOf([
    piece('my_f_ffff', pieceSourceOf({ ...ownFile, author: 'Ana' }), 'm_f'),
  ]);

  assert.equal(list[0].author, 'Ana');
});
