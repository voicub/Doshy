import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  cleanCustomState,
  cleanName,
  cleanPiece,
  draftFromDef,
  fitParts,
  kindLabel,
  lockedSize,
  missingKinds,
  modelIdsOf,
  newKind,
  parseBundle,
  piecesUsedBy,
  pieceFromParts,
  resizeItems,
  startSize,
  syncCatalog,
  type CustomPiece,
} from '@/features/catalog/domain/custom-catalog.utils';

const box = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c = '#aabbcc',
): Part => ({ p: [x, y, z], s: [sx, sy, sz], c });
const item = (kind: string, w = 1, d = 1, h = 1) => ({ kind, w, d, h });
const table = (): CustomPiece =>
  pieceFromParts(
    {
      name: 'Side table',
      parts: [
        box(5, 0.3, 5, 0.6, 0.6, 0.6),
        { ...box(5, 0.65, 5, 0.5, 0.1, 0.5), shape: 'cyl' as const },
      ],
    },
    'my_side-table_ab12',
    1,
  )!;

test('names are plain text, bounded, never empty', () => {
  assert.equal(cleanName('  <img src=x>  Big\n\tsofa '), 'img src=x Big sofa');
  assert.equal(cleanName('\u0000\u0001'), 'My piece');
  assert.equal(cleanName('x'.repeat(200)).length, 40);
});

test('kinds are unique-looking and their name survives as a label', () => {
  const k = newKind('Sofa nook!', () => 'a1b2');
  assert.equal(k, 'my_sofa-nook_a1b2');
  assert.equal(kindLabel(k), 'Sofa nook');
});

test('a kind id from a name with Romanian letters and brackets is plain ASCII and keeps the words', () => {
  assert.equal(
    newKind('EKET Corp cu 2 uși şi 1 poliță - alb', () => 'a1b2'),
    'my_eket-corp-cu-2-usi-si-1_a1b2',
  );
  assert.equal(
    newKind('ALEX comodă 9 sertare - alb (90486139)', () => 'a1b2'),
    'my_alex-comoda-9-sertare-al_a1b2',
  );
  assert.match(
    newKind('FRIHETEN colţar închis', () => 'zz99'),
    /^my_[a-z0-9_-]+$/,
  );
});

test('fitParts moves shapes to the footprint centre, onto the floor, and measures them', () => {
  const f = fitParts([box(5, 3, -2, 1, 0.5, 2), box(7, 4, -2, 1, 1, 2)])!;
  assert.deepEqual([f.w, f.d, f.h], [3, 2, 1.75]);
  assert.deepEqual(f.parts[0].p, [-1, 0.25, 0]);
  assert.deepEqual(f.parts[1].p, [1, 1.25, 0]);
  assert.equal(fitParts([]), null);
});

test('a tilted part counts with its tilt', () => {
  const f = fitParts([{ ...box(0, 0.5, 0, 1, 1, 1), r: [0, Math.PI / 4, 0] }])!;
  assert.ok(Math.abs(f.w - Math.SQRT2) < 0.002);
});

test('cleanPiece refuses foreign kinds and repairs junk', () => {
  assert.equal(cleanPiece({ kind: 'sofa', name: 'x', parts: [box(0, 0, 0, 1, 1, 1)] }), null);
  assert.equal(cleanPiece({ kind: 'my_a_b', name: 'x', parts: [] }), null);
  const p = cleanPiece({
    kind: 'my_a_b',
    name: '<b>x</b>',
    parts: [{ p: [0, 0, 0], s: [1, 1, 1], c: 'javascript:alert(1)', shape: 'evil' }],
  })!;
  assert.equal(p.name, 'b x /b', 'markup brackets are stripped');
  assert.equal(p.parts[0].c, '#c9a26b');
  assert.equal(p.parts[0].shape, undefined);
});

test('model pieces keep their size and get a stand-in box; bad thumbnails are dropped', () => {
  const raw = {
    kind: 'my_vase_zz99',
    name: 'Vase',
    w: 0.3,
    d: 0.3,
    h: 0.5,
    model: { id: 'm_abc', ext: 'glb', bytes: 10 },
    thumb: 'http://evil/x.png',
  };
  const p = cleanPiece(raw)!;
  assert.deepEqual([p.w, p.d, p.h], [0.3, 0.3, 0.5]);
  assert.equal(p.parts.length, 1);
  assert.equal(p.thumb, undefined);
  assert.ok(cleanPiece({ ...raw, thumb: 'data:image/jpeg;base64,AAAA' })!.thumb);
});

test('syncCatalog registers pieces, drops removed ones and stands in for pieces the device lacks', () => {
  const cat: Record<string, Def> = {};
  const t = table();
  syncCatalog(cat, [t], [item('my_gone_0000', 2, 1, 0.8)]);
  assert.equal(cat[t.kind].label, 'Side table');
  const ph = cat['my_gone_0000'];
  assert.equal(ph.model?.missing, true);
  assert.deepEqual([ph.w, ph.d, ph.h], [2, 1, 0.8]);
  const again = cat['my_gone_0000'];
  syncCatalog(cat, [t], [item('my_gone_0000', 2, 1, 0.8)]);
  assert.equal(cat['my_gone_0000'], again, 'stand-ins keep their identity');
  // the real piece arrives: the stand-in is replaced; the plan stops using a kind: its stand-in goes away
  const real = { ...t, kind: 'my_gone_0000' };
  syncCatalog(cat, [real], [item('my_gone_0000')]);
  assert.equal(cat['my_gone_0000'].model, undefined);
  syncCatalog(cat, [], []);
  assert.deepEqual(Object.keys(cat), []);
});

test('syncCatalog never touches built-in kinds', () => {
  const cat = { sofa: { label: 'Sofa' } as Def };
  syncCatalog(cat, [], [item('sofa')]);
  assert.deepEqual(Object.keys(cat), ['sofa']);
});

test("a plan's pieces survive an export/import round trip", () => {
  const t = table();
  const used = piecesUsedBy([t, { ...t, kind: 'my_unused_1111' }], [item(t.kind)]);
  assert.deepEqual(
    used.map((p) => p.kind),
    [t.kind],
  );
  const wire = JSON.parse(
    JSON.stringify({ pieces: used, models: [{ id: 'm_abc', ext: 'glb', b64: 'AAAA' }] }),
  );
  const back = parseBundle(wire);
  assert.deepEqual(back.pieces, used);
  assert.deepEqual(back.models, [{ id: 'm_abc', ext: 'glb', b64: 'AAAA' }]);
  assert.deepEqual(missingKinds([], [item(t.kind), item('sofa')]), [t.kind]);
  assert.deepEqual(missingKinds(back.pieces, [item(t.kind)]), []);
});

test('parseBundle drops anything that does not check out', () => {
  assert.deepEqual(parseBundle(undefined), { pieces: [], models: [] });
  const b = parseBundle({
    pieces: [null, 3, { kind: 'sofa' }],
    models: [
      { id: '../../etc', b64: 'x' },
      { id: 'ok', b64: 5 },
    ],
  });
  assert.deepEqual(b, { pieces: [], models: [] });
});

test('duplicate and tweak copies a catalog piece without sharing its shapes', () => {
  const def: Def = {
    label: 'Chair',
    brand: 'IKEA',
    cat: 'Living',
    w: 1,
    d: 1,
    h: 1,
    parts: [{ ...box(0, 0.5, 0, 1, 1, 1), r: [0, 1, 0] }],
  };
  const d = draftFromDef(def);
  assert.equal(d.name, 'Chair copy');
  d.parts[0].p[1] = 99;
  d.parts[0].r![1] = 5;
  assert.equal(def.parts[0].p[1], 0.5);
  assert.equal(def.parts[0].r![1], 1);
});

test('resizing a piece moves items still at the old size, leaves hand-sized ones alone', () => {
  const items = [item('my_a_1', 1, 1, 1), item('my_a_1', 2, 1, 1), item('sofa', 1, 1, 1)];
  const out = resizeItems(items, 'my_a_1', { w: 1, d: 1, h: 1 }, { w: 3, d: 3, h: 3 });
  assert.deepEqual(
    out.map((i) => i.w),
    [3, 2, 1],
  );
});

test('imported model size: native metres, or 1 m on the longest side when absurd; locked ratio follows the edited side', () => {
  assert.deepEqual(startSize({ x: 0.5, y: 1, z: 0.25 }), { w: 0.5, d: 0.25, h: 1 });
  assert.deepEqual(startSize({ x: 100, y: 200, z: 50 }), { w: 0.5, d: 0.25, h: 1 });
  assert.deepEqual(lockedSize({ w: 1, d: 0.5, h: 2 }, 'h', 1), { w: 0.5, d: 0.25, h: 1 });
});

test("a piece's pack tag is kept when valid and scrubbed otherwise; pieces without one still load", () => {
  const base = { kind: 'my_a_ab12', name: 'A', parts: [box(0, 0.5, 0, 1, 1, 1)] };
  assert.equal(cleanPiece(base)?.pack, undefined);
  const good = cleanPiece({
    ...base,
    pack: { id: 'pk_x1', name: '<b>Set</b>', author: 'Ada', licence: '', at: 5, evil: 1 },
  });
  assert.deepEqual(good?.pack, { id: 'pk_x1', name: 'b Set /b', author: 'Ada', at: 5 });
  for (const bad of [{ name: 'x' }, { id: '../x', name: 'x' }, 'pack', 5, null, []])
    assert.equal(cleanPiece({ ...base, pack: bad })?.pack, undefined);
  assert.equal(
    cleanPiece({ ...base, pack: { id: 'pk_x1', name: 'y'.repeat(500) } })?.pack?.name.length,
    120,
  );
});

test('a stored custom state keeps its good pieces and favourites and drops everything else', () => {
  const good = table();
  const state = cleanCustomState({
    pieces: [good, { kind: 'sofa' }, null, 'x'],
    favs: ['sofa', 3, null, 'my_a_b'],
  });
  assert.deepEqual(
    state.pieces.map((p) => p.kind),
    [good.kind],
  );
  assert.deepEqual(state.favs, ['sofa', 'my_a_b']);
});

test('a stored custom state that is not an object loads as empty', () => {
  for (const junk of [null, undefined, 'x', 5, [], { pieces: 'no', favs: 7 }])
    assert.deepEqual(cleanCustomState(junk), { pieces: [], favs: [] });
});

const UID = '0123456789abcdef0123456789abcdef';
const modelPiece = (source: unknown) =>
  cleanPiece({
    kind: 'my_sofa_aaaa',
    name: 'Sofa',
    w: 2,
    d: 1,
    h: 0.9,
    model: { id: 'm_x', ext: 'glb', bytes: 5 },
    source,
    at: 1,
  });

test('a Sketchfab source is kept with its author, link and licence', () => {
  const src = modelPiece({
    type: 'sketchfab',
    id: UID,
    name: 'Cosy sofa',
    authors: 'Jane',
    authorUrl: 'https://sketchfab.com/jane',
    license: 'by',
  })?.source;
  assert.deepEqual(src, {
    type: 'sketchfab',
    id: UID,
    name: 'Cosy sofa',
    authors: 'Jane',
    authorUrl: 'https://sketchfab.com/jane',
    license: 'by',
  });
});

test('a Sketchfab source with a bad id or licence is dropped, the piece stays', () => {
  const base = { type: 'sketchfab', name: 'x', license: 'by' };
  for (const bad of [
    { ...base, id: UID.toUpperCase() },
    { ...base, id: `${UID}0` },
    { ...base, id: '../../etc/passwd' },
    { ...base, id: UID, license: 'by-nc' },
    { ...base, id: UID, license: undefined },
    { type: 'sketchfab', id: UID },
    { type: 'other', id: UID, license: 'by' },
  ]) {
    const p = modelPiece(bad);
    assert.ok(p);
    assert.equal(p.source, undefined);
  }
});

test('a Sketchfab author link must be a plain https link on sketchfab.com', () => {
  const link = (authorUrl: unknown) =>
    modelPiece({ type: 'sketchfab', id: UID, name: 'x', license: 'cc0', authorUrl })?.source;
  for (const bad of [
    'http://sketchfab.com/jane',
    'https://sketchfab.com.evil.com/jane',
    'https://evil.com/sketchfab.com',
    'https://user:pw@sketchfab.com/jane',
    'javascript:alert(1)',
    'https://notsketchfab.com/jane',
    `https://sketchfab.com/${'a'.repeat(250)}`,
    42,
  ])
    assert.equal(link(bad) && 'authorUrl' in link(bad)!, false, String(bad));
  assert.ok(
    link('https://www.sketchfab.com/jane') &&
      'authorUrl' in link('https://www.sketchfab.com/jane')!,
  );
});

test('Sketchfab texts are plain text and bounded', () => {
  const s = modelPiece({
    type: 'sketchfab',
    id: UID,
    name: `<b>Sofa</b>\n${'x'.repeat(300)}`,
    authors: '<script>x</script>',
    license: 'by-sa',
  })?.source;
  assert.ok(s && s.type === 'sketchfab');
  assert.ok(s.name.length <= 120);
  assert.doesNotMatch(`${s.name} ${s.authors}`, /[<>\n]/);
});

test('Poly Haven sources still load as before', () => {
  const ph = { type: 'polyhaven', id: 'ArmChair_01', name: 'Arm Chair', authors: 'Jane, Joe' };
  assert.deepEqual(modelPiece(ph)?.source, ph);
  assert.equal(modelPiece({ ...ph, id: '../x' })?.source, undefined);
  assert.equal(
    modelPiece({ type: 'polyhaven', id: UID, license: 'by' })?.source?.type,
    'polyhaven',
  );
});

test('a plan file with a credits note loads like one without', () => {
  const p = modelPiece({ type: 'sketchfab', id: UID, name: 'x', license: 'cc0' })!;
  const wire = {
    pieces: [p],
    models: [],
    credits: ['Downloadable models are provided by Sketchfab'],
  };
  assert.deepEqual(parseBundle(JSON.parse(JSON.stringify(wire))), { pieces: [p], models: [] });
  assert.deepEqual(parseBundle({ pieces: [p], models: [] }), { pieces: [p], models: [] });
});

/** The stored fields of a source after cleaning (fails when the source was dropped). */
const fields = (raw: unknown): Record<string, unknown> => {
  const s = modelPiece(raw)?.source;
  assert.ok(s, 'the source was dropped');
  return { ...s };
};
const SMITH = '3d_package:12345678-1234-1234-1234-123456789abc';
const NASA = '3D Models/Apollo/Lunar Module.glb';
const valid = {
  polypizza: {
    type: 'polypizza',
    id: 'aB3dE5gH7j',
    name: 'Chair',
    authors: 'Kenney',
    authorUrl: 'https://poly.pizza/u/Kenney',
    license: 'by',
    licenseLabel: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    url: 'https://poly.pizza/m/aB3dE5gH7j',
  },
  smithsonian: {
    type: 'smithsonian',
    id: SMITH,
    name: 'Vase',
    license: 'cc0',
    licenseUrl: 'https://www.si.edu/openaccess',
    url: 'https://3d.si.edu/object/3d/vase',
  },
  nasa: {
    type: 'nasa',
    id: NASA,
    name: 'Lander',
    license: 'pd',
    url: 'https://github.com/nasa/NASA-3D-Resources',
  },
  khronos: { type: 'khronos', id: 'SheenChair', name: 'Sheen chair', license: 'cc0' },
  url: {
    type: 'url',
    id: 'https://example.com/a/lamp.glb',
    name: 'Lamp',
    authors: 'Sam',
    authorUrl: 'https://example.com/sam',
    license: 'other',
    licenseLabel: 'Studio licence',
    licenseUrl: 'https://example.com/licence',
    url: 'https://example.com/lamp',
  },
  file: {
    type: 'file',
    id: 'abcdef0123456789',
    name: 'Oak table',
    authors: 'Ana',
    authorUrl: 'https://ana.example/me',
    license: 'other',
    licenseLabel: 'My own file',
    url: 'https://shop.example/oak-table',
  },
} as const;

test('each new source type round trips with its credit fields', () => {
  for (const s of Object.values(valid)) {
    const first = modelPiece(s)!.source;
    assert.deepEqual(first, s, s.type);
    assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(modelPiece(s))))!.source, s);
  }
});

test('a new source with a bad id, licence or type is dropped, the piece stays', () => {
  const bad = [
    { ...valid.polypizza, id: 'short' },
    { ...valid.polypizza, id: 'x'.repeat(17) },
    { ...valid.polypizza, id: 'a/b/c/d/e/f' },
    { ...valid.smithsonian, id: '3d_package:nope' },
    { ...valid.nasa, id: '3D Models/../secret.glb' },
    { ...valid.nasa, id: 'Other/x.glb' },
    { ...valid.nasa, id: '3D Models/x.obj' },
    { ...valid.nasa, id: '3D Models/a\nb.glb' },
    { ...valid.khronos, id: 'has space' },
    { ...valid.url, id: 'http://example.com/a.glb' },
    { ...valid.url, id: 'https://user:pw@example.com/a.glb' },
    { ...valid.url, id: `https://example.com/${'a'.repeat(500)}` },
    { ...valid.url, id: 'javascript:alert(1)' },
    { ...valid.khronos, license: 'nc' },
    { ...valid.khronos, license: undefined },
  ];
  for (const b of bad) {
    const p = modelPiece(b);
    assert.ok(p);
    assert.equal(p.source, undefined, JSON.stringify(b).slice(0, 80));
  }
});

test('links in a source are https and on the right host, else only that link is dropped', () => {
  const without = (s: typeof valid.polypizza, over: Record<string, unknown>) =>
    fields({ ...s, ...over });
  for (const authorUrl of [
    'http://poly.pizza/u/x',
    'https://evil.com/u/x',
    'https://poly.pizza.evil.com/u/x',
    'https://user:pw@poly.pizza/u/x',
    'javascript:alert(1)',
  ])
    assert.equal('authorUrl' in without(valid.polypizza, { authorUrl }), false, authorUrl);
  assert.equal('url' in without(valid.polypizza, { url: 'https://evil.com/m/x' }), false);
  assert.equal('url' in without(valid.polypizza, { url: 'javascript:alert(1)' }), false);
  assert.equal(
    'licenseUrl' in without(valid.polypizza, { licenseUrl: 'https://evil.com/by' }),
    false,
  );
  assert.equal(without(valid.polypizza, { licenseUrl: 'https://evil.com/by' }).name, 'Chair');
  // an "other" licence or a link may point anywhere on https, never elsewhere
  const link = { ...valid.url, licenseUrl: 'http://example.com/licence' };
  assert.equal('licenseUrl' in fields(link), false);
  assert.equal(
    fields({ ...valid.khronos, license: 'other', licenseUrl: 'https://any.example/t' }).licenseUrl,
    'https://any.example/t',
  );
});

test('source text is cleaned and bounded, unknown fields are dropped', () => {
  const f = fields({
    ...valid.polypizza,
    name: `<b>Chair</b>\n${'x'.repeat(300)}`,
    authors: '<script>x</script>'.repeat(20),
    licenseLabel: `CC BY ${'9'.repeat(200)}`,
    extra: 'nope',
    nested: { a: 1 },
  });
  assert.ok(String(f.name).length <= 120);
  assert.ok(String(f.authors).length <= 120);
  assert.ok(String(f.licenseLabel).length <= 60);
  assert.doesNotMatch(`${f.name} ${f.authors}`, /[<>\n]/);
  assert.equal('extra' in f, false);
  assert.equal('nested' in f, false);
});

test('pieces without a source, and old Sketchfab and Poly Haven sources, load unchanged', () => {
  assert.equal(modelPiece(undefined)!.source, undefined);
  const sf = { type: 'sketchfab', id: UID, name: 'Cosy sofa', authors: 'Jane', license: 'by' };
  assert.deepEqual(modelPiece(sf)!.source, sf);
  const ph = { type: 'polyhaven', id: 'ArmChair_01', name: 'Arm Chair', authors: 'Jane' };
  assert.deepEqual(modelPiece(ph)!.source, ph);
  // a Sketchfab source never takes the new licences or the new fields
  assert.equal(modelPiece({ ...sf, license: 'pd' })!.source, undefined);
  assert.equal('licenseLabel' in fields({ ...sf, licenseLabel: 'x' }), false);
});

test('a model piece keeps its cloth spec, repaired; a built piece never has one', () => {
  const raw = {
    kind: 'my_drape_abcd',
    name: 'Drape',
    w: 1.4,
    d: 0.1,
    h: 2.4,
    model: { id: 'm_d', ext: 'glb', bytes: 1 },
    wall: true,
  };
  const spec = { role: 'blackout', gather: 'both', hangFromTop: false } as const;
  assert.deepEqual(cleanPiece({ ...raw, cloth: spec })!.cloth, spec);
  assert.deepEqual(cleanPiece({ ...raw, cloth: { role: 'velvet', gather: 'up' } })!.cloth, {
    role: 'sheer',
    gather: 'auto',
    hangFromTop: true,
  });
  assert.equal(cleanPiece({ ...raw, cloth: 'junk' })!.cloth, undefined);
  assert.equal(cleanPiece(raw)!.cloth, undefined);
  const builtPiece = cleanPiece({
    kind: 'my_a_b',
    name: 'x',
    parts: [box(0, 0, 0, 1, 1, 1)],
    cloth: spec,
  })!;
  assert.equal(builtPiece.cloth, undefined);
  // survives a stored round trip and a bundle, and reaches the catalog definition
  const kept = cleanPiece({ ...raw, cloth: spec })!;
  assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(kept))), kept);
  assert.deepEqual(parseBundle({ pieces: [kept] }).pieces[0].cloth, spec);
  assert.deepEqual(cleanCustomState({ pieces: [kept] }).pieces[0].cloth, spec);
  const cat: Record<string, Def> = {};
  syncCatalog(cat, [kept], []);
  assert.deepEqual(cat[kept.kind].cloth, spec);
  assert.equal(cat[kept.kind].wall, true);
});

test('a model light keeps its role, emitter, shimmer and glowing materials, repaired; a built piece and a plain model never have them', () => {
  const raw = {
    kind: 'my_lamp_ab12',
    name: 'Lamp',
    w: 0.3,
    d: 0.3,
    h: 0.6,
    model: { id: 'm_l', ext: 'glb', bytes: 10 },
    at: 1,
  };
  const light = { y: 0.5, color: '#ffd9a0', k: 0.8, x: 0.05, z: -0.02, role: 'floor', twinkle: 1 };
  const kept = cleanPiece({ ...raw, light, glow: ['Shade', 'Shade', 'Bulb'] })!;
  assert.deepEqual(kept.light, light);
  assert.deepEqual(kept.glow, ['Shade', 'Bulb']);
  // survives a stored round trip, a bundle and a stored list, and reaches the catalog definition
  assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(kept))), kept);
  assert.deepEqual(parseBundle({ pieces: [kept] }).pieces[0].light, light);
  assert.deepEqual(cleanCustomState({ pieces: [kept] }).pieces[0].glow, ['Shade', 'Bulb']);
  const cat: Record<string, Def> = {};
  syncCatalog(cat, [kept], []);
  assert.deepEqual(cat[kept.kind].light, light);
  assert.deepEqual(cat[kept.kind].glow, ['Shade', 'Bulb']);
  assert.equal(cat[kept.kind].cat, 'Lighting & devices');
  // bad values are repaired or dropped
  const bad = cleanPiece({
    ...raw,
    light: { y: 'x', color: '#ffd9a0', role: 'desk', x: 'left', z: 1e9, twinkle: -3 },
    glow: ['', 7, '__proto__', 'ok'],
  })!;
  assert.equal(bad.light?.role, undefined);
  assert.equal(bad.light?.x, undefined);
  assert.equal(bad.light?.z, 30);
  assert.equal(bad.light?.twinkle, undefined); // no role: no shimmer or glow either
  assert.equal(bad.glow, undefined);
  assert.equal(
    cleanPiece({ ...raw, light: { ...light, color: 'red' }, glow: ['Shade'] })!.light,
    undefined,
  );
  // an old piece with only a catalog-style light loads as before
  const old = cleanPiece({ ...raw, light: { y: 0.4, color: '#fff1d0', k: 0.5 } })!;
  assert.deepEqual(old.light, { y: 0.4, color: '#fff1d0', k: 0.5 });
  assert.equal(old.glow, undefined);
  assert.equal(cat[kept.kind].wall, undefined);
  const builtLamp = cleanPiece({
    kind: 'my_b_ab12',
    name: 'x',
    parts: [box(0, 0, 0, 1, 1, 1)],
    light: { y: 0.5, color: '#ffffff', role: 'pendant', x: 0.2, twinkle: 1 },
    glow: ['Shade'],
  })!;
  assert.deepEqual(builtLamp.light, { y: 0.5, color: '#ffffff' });
  assert.equal(builtLamp.glow, undefined);
});

test('a file source drops an id that is not 16 lowercase hex, the piece stays', () => {
  for (const id of [
    'ABCDEF0123456789',
    'abcdef012345678',
    'abcdef01234567890',
    'abcdef012345678g',
    '../abcdef012345',
    '',
  ]) {
    const p = modelPiece({ ...valid.file, id });
    assert.ok(p, id);
    assert.equal(p.source, undefined, id);
  }
});

test('a file source keeps an author link and a page link on any https host, drops the others', () => {
  const kept = fields({
    ...valid.file,
    authorUrl: 'https://anywhere.example/a',
    url: 'https://other.example/b',
  });
  assert.equal(kept.authorUrl, 'https://anywhere.example/a');
  assert.equal(kept.url, 'https://other.example/b');
  const dropped = fields({
    ...valid.file,
    authorUrl: 'http://a.example',
    url: 'javascript:alert(1)',
  });
  assert.equal('authorUrl' in dropped, false);
  assert.equal('url' in dropped, false);
  assert.equal(dropped.name, 'Oak table');
});

test('a file source with no licence is dropped and one with only the required fields loads', () => {
  assert.equal(modelPiece({ ...valid.file, license: undefined })!.source, undefined);
  const bare = { type: 'file', id: 'abcdef0123456789', name: 'Oak table', license: 'other' };
  assert.deepEqual(modelPiece(bare)!.source, bare);
});

test('an optimised model piece keeps its preset and original id; anything else drops the field and the piece still loads', () => {
  const raw = {
    kind: 'my_alex_ab12',
    name: 'ALEX',
    w: 0.4,
    d: 0.6,
    h: 1.2,
    model: { id: 'm_new', ext: 'glb', bytes: 10 },
    at: 1,
  };
  const kept = cleanPiece({ ...raw, optimise: { preset: 'light', from: 'm_orig', junk: 1 } })!;
  assert.deepEqual(kept.optimise, { preset: 'light', from: 'm_orig' });
  assert.deepEqual(modelIdsOf(kept), ['m_new', 'm_orig']);
  // survives a stored round trip, a bundle and a stored list
  assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(kept))), kept);
  assert.deepEqual(parseBundle({ pieces: [kept] }).pieces[0].optimise, kept.optimise);
  assert.deepEqual(cleanCustomState({ pieces: [kept] }).pieces[0].optimise, kept.optimise);
  for (const optimise of [
    { preset: 'ultra', from: 'm_orig' },
    { preset: 'light', from: '../etc' },
    { preset: 'light', from: 7 },
    { preset: 'light', from: 'm_new' }, // the original is another file
    { preset: 'toString', from: 'm_orig' },
    'light',
    null,
  ]) {
    const piece = cleanPiece({ ...raw, optimise })!;
    assert.equal(piece.optimise, undefined);
    assert.deepEqual(piece.model, kept.model);
  }
  // only a model piece has it; an old piece without it loads as before
  const built = cleanPiece({
    kind: 'my_b_ab12',
    name: 'x',
    parts: [box(0, 0, 0, 1, 1, 1)],
    optimise: { preset: 'light', from: 'm_orig' },
  })!;
  assert.equal(built.optimise, undefined);
  assert.equal(cleanPiece(raw)!.optimise, undefined);
  assert.deepEqual(modelIdsOf(cleanPiece(raw)!), ['m_new']);
  assert.deepEqual(modelIdsOf(built), []);
});
