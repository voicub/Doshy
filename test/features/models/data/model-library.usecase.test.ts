import assert from 'node:assert/strict';
import { describe, expect, it, test } from 'vitest';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { SketchfabSource } from '@/features/models/data/sources/sketchfab.source';
import { fail } from '@/features/models/domain/model-library.errors';
import type { SearchPage } from '@/features/models/domain/model-library.model';
import { FakeSketchfabGateway } from '@test/features/models/domain/sketchfab.gateway.fake';
import { shapeSearch } from '@/features/models/domain/sketchfab-search.utils';
import { makeImportOk } from '@test/features/models/domain/model-library.fixture';
import { validateGlb } from '@/features/models/domain/glb.utils';
import { ASX_ID, asxHits, autoFake, autoImport, failOf, importsOf, metaOf, okAuto } from './sketchfab.harness';
import { hit, LABEL, uid } from '@test/features/models/domain/model-files.fixture';

test('auto: needs a token before anything else, rejects unknown cars', async () => {
  const { f, calls } = autoFake();
  const r = failOf(await autoImport(ASX_ID, { fetch: f, token: undefined }));
  assert.deepEqual([r.error.code, r.status], ['needs_token', 401]);
  assert.equal(
    failOf(await autoImport('car_nope', { fetch: f, token: 't' })).error.code,
    'bad_request',
  );
  assert.equal(calls.length, 0);
});

test('auto: downloads the best match and lists alternatives in the header', async () => {
  const { f, calls } = autoFake();
  const out = okAuto(await autoImport(ASX_ID, { fetch: f, token: 'tok-auto' }));
  const meta = metaOf(out.header);
  assert.deepEqual(meta, out.meta);
  assert.equal(meta.pick.uid, uid(100), 'the most liked of equal matches');
  assert.equal(meta.attribution.uid, uid(100));
  assert.equal(meta.pick.heavy, false);
  assert.deepEqual(
    meta.alternatives.map((a) => a.uid),
    [101, 102, 103, 104, 105].map(uid),
  );
  assert.equal(meta.alternatives[0].license.slug, 'by');
  assert.ok(meta.report.triangles === 1 && out.glb.length === meta.report.bytes);
  assert.ok(out.header.length < 6000);
  assert.doesNotMatch(out.header, /tok-auto/);
  const searches = calls
    .filter((c) => c.url.pathname === '/v3/search')
    .map((c) => c.url.searchParams.get('max_face_count'));
  assert.equal(searches[0], '200000', 'light search first');
  assert.ok(
    searches.includes('1000000'),
    'a hand-picked car is a big model: big models are searched too',
  );
  assert.ok(validateGlb(out.glb).json.meshes.length > 0);
});

test('auto: skip list is honoured and heavy searches big models directly', async () => {
  const { f, calls } = autoFake();
  const out = okAuto(
    await autoImport(ASX_ID, { fetch: f, token: 't' }, { skip: [uid(100), uid(101)] }),
  );
  assert.equal(out.meta.pick.uid, uid(102));
  assert.ok(!out.meta.alternatives.some((a) => a.uid === uid(100) || a.uid === uid(101)));
  calls.length = 0;
  okAuto(await autoImport(ASX_ID, { fetch: f, token: 't' }, { heavy: true }));
  assert.ok(
    calls
      .filter((c) => c.url.pathname === '/v3/search')
      .every((c) => c.url.searchParams.get('max_face_count') === '1000000'),
  );
});

test('auto: a model that cannot be used is replaced by the next best, at most three tries', async () => {
  const one = autoFake({ status: { [uid(100)]: 403 } });
  const out = okAuto(await autoImport(ASX_ID, { fetch: one.f, token: 't' }));
  assert.equal(out.meta.pick.uid, uid(101));
  assert.deepEqual(importsOf(one.calls), [uid(100), uid(101)]);
  assert.ok(
    !out.meta.alternatives.some((a) => a.uid === uid(100)),
    'the one that failed is not offered again',
  );

  const all = autoFake({
    status: { [uid(100)]: 500, [uid(101)]: 403, [uid(102)]: 403, [uid(103)]: 403 },
  });
  const r = failOf(await autoImport(ASX_ID, { fetch: all.f, token: 't' }));
  assert.equal(r.error.code, 'not_allowed');
  assert.deepEqual(importsOf(all.calls), [uid(100), uid(101), uid(102)]);
});

test('auto: rate limits, a bad token and a dead network are returned, never retried', async () => {
  for (const [status, code] of [
    [429, 'rate_limited'],
    [401, 'needs_token'],
  ] as const) {
    const { f, calls } = autoFake({ status: { [uid(100)]: status } });
    assert.equal(failOf(await autoImport(ASX_ID, { fetch: f, token: 't' })).error.code, code);
    assert.deepEqual(importsOf(calls), [uid(100)]);
  }
  const down = failOf(
    await autoImport(ASX_ID, {
      fetch: (async () => {
        throw new TypeError('down');
      }) as typeof fetch,
      token: 't',
    }),
  );
  assert.equal(down.error.code, 'offline');
});

test('auto: nothing believable gives no_match after trying big models too', async () => {
  const { f, calls } = autoFake({
    hits: [
      hit(200, LABEL.by, { name: 'Mitsubishi Lancer', tags: [], faceCount: 30000 }),
      hit(201, LABEL.by, { name: 'Totally different car', tags: [] }),
    ],
  });
  const r = failOf(await autoImport(ASX_ID, { fetch: f, token: 't' }));
  assert.deepEqual([r.error.code, r.status], ['no_match', 404]);
  assert.ok(calls.some((c) => c.url.searchParams.get('max_face_count') === '1000000'));
  assert.equal(importsOf(calls).length, 0);
});

test('auto: a big model is chosen only when no light one is good enough', async () => {
  const { f } = autoFake({ hits: asxHits(2, { faceCount: 500000 }) });
  const out = okAuto(await autoImport(ASX_ID, { fetch: f, token: 't' }));
  assert.equal(out.meta.pick.heavy, true);
});

test('auto: the header stays small (names cut, thumbnails dropped when needed)', async () => {
  const long = 'https://img.example/' + 'x'.repeat(1500);
  const { f } = autoFake({
    hits: asxHits(8, {
      name: 'Mitsubishi ASX ' + 'very long name '.repeat(10),
      thumbnails: { images: [{ width: 256, url: long }] },
    }),
  });
  const out = okAuto(await autoImport(ASX_ID, { fetch: f, token: 't' }));
  assert.equal(out.meta.alternatives.length, 5);
  assert.ok(out.meta.alternatives.every((a) => a.name.length <= 60 && a.thumb === undefined));
  assert.ok(out.header.length < 6200, String(out.header.length));
});

test('auto: a scan is skipped for a clean big model of the same name', async () => {
  const scan = hit(300, LABEL.by, {
    name: 'Mitsubishi ASX',
    likeCount: 10,
    faceCount: 20000,
    archives: { glb: { size: 5_000_000, textureCount: 1, textureMaxResolution: 8192 } },
  });
  const clean = hit(301, LABEL.by, { name: 'Mitsubishi ASX', likeCount: 10, faceCount: 500000 });
  const { f, calls } = autoFake({ hits: [scan, clean] });
  const out = okAuto(await autoImport(ASX_ID, { fetch: f, token: 't' }));
  assert.equal(out.meta.pick.uid, uid(301));
  assert.equal(out.meta.pick.heavy, true);
  assert.deepEqual(
    out.meta.alternatives.map((a) => a.uid),
    [uid(300)],
  );
  assert.ok(
    calls.some(
      (c) =>
        c.url.pathname === '/v3/search' && c.url.searchParams.get('max_face_count') === '200000',
    ),
    'light search first',
  );
  assert.ok(
    calls.some(
      (c) =>
        c.url.pathname === '/v3/search' && c.url.searchParams.get('max_face_count') === '1000000',
    ),
    'then big models',
  );
  assert.ok(
    calls.some((c) => c.url.pathname === '/v3/search' && !c.url.searchParams.has('categories')),
    'and models without a category',
  );
  // when the scan is all there is, it is still used
  const only = okAuto(
    await autoImport(ASX_ID, { fetch: autoFake({ hits: [scan] }).f, token: 't' }),
  );
  assert.equal(only.meta.pick.uid, uid(300));
});


// ---------- the use case on a fake gateway ----------

describe('ModelLibraryUseCase on a fake Sketchfab', () => {
  const setup = () => {
    const sketchfab = new FakeSketchfabGateway();
    const registry = new ModelSourceRegistry([new SketchfabSource(sketchfab)]);
    return { sketchfab, library: new ModelLibraryUseCase(sketchfab, registry) };
  };
  // the hits as Sketchfab's own reply shapes them, so they rank like real ones
  const asxPage = (n = 8): SearchPage => ({
    hits: shapeSearch({ results: asxHits(n) }).hits,
    next: null,
    canDownload: true,
  });

  it('says whether a token is configured, never the token', () => {
    const { sketchfab, library } = setup();
    expect(library.status()).toEqual({ tokenConfigured: true, sources: [{ id: 'sketchfab', ready: true }] });
    sketchfab.token = undefined;
    expect(library.status()).toEqual({ tokenConfigured: false, sources: [{ id: 'sketchfab', ready: false }] });
  });

  it('lets 60 searches through a minute and refuses the next without calling Sketchfab', async () => {
    const { sketchfab, library } = setup();
    for (let i = 0; i < 60; i++) await library.search({ q: 'asx' });

    const refused = await library.search({ q: 'asx' });

    expect(refused).toMatchObject({ status: 429, error: { code: 'rate_limited' } });
    expect(sketchfab.callsTo('search')).toHaveLength(60);
  });

  it('lets 6 downloads through a minute and passes the uid; a body that asks for nothing is refused without counting', async () => {
    const { sketchfab, library } = setup();
    await library.download({ uid: uid(1) });
    for (const body of [null, { uid: 5 }, [uid(1)], 'x', { uid: '../etc' }])
      expect(await library.download(body)).toMatchObject({ status: 400, error: { code: 'bad_request' } });
    for (let i = 2; i <= 6; i++) await library.download({ uid: uid(i) });

    expect(sketchfab.callsTo('download').map((c) => c.args[0])).toEqual([1, 2, 3, 4, 5, 6].map(uid));
    expect(await library.download({ uid: uid(7) })).toMatchObject({ error: { code: 'rate_limited' } });
    expect(sketchfab.callsTo('download')).toHaveLength(6);
  });

  it('asks for the token before it counts the call or reads the body', async () => {
    const { sketchfab, library } = setup();
    sketchfab.token = undefined;

    const r = failOf(await library.auto({ carId: ASX_ID }));

    expect([r.status, r.error.code]).toEqual([401, 'needs_token']);
    expect(sketchfab.callsTo('search')).toHaveLength(0);
  });

  it.each([
    ['a car id that is not one', { carId: 'ASX' }],
    ['no car id', {}],
    ['a body that is not an object', 'asx'],
    ['a car that is not in the catalogue', { carId: 'car_nope' }],
  ])('refuses %s as a bad request', async (_name, body) => {
    const { library } = setup();
    expect(failOf(await library.auto(body)).error.code).toBe('bad_request');
  });

  it.each([
    ['more than 20 uids to skip', { carId: ASX_ID, skip: Array.from({ length: 21 }, (_, i) => uid(i)) }],
    ['a skip list that is not uids', { carId: ASX_ID, skip: ['../etc'] }],
    ['a skip that is not a list', { carId: ASX_ID, skip: uid(1) }],
  ])('refuses %s', async (_name, body) => {
    const { sketchfab, library } = setup();
    expect(failOf(await library.auto(body)).error.code).toBe('bad_request');
    expect(sketchfab.callsTo('search')).toHaveLength(0);
  });

  it('downloads the best match of the car and lists the next best as alternatives', async () => {
    const { sketchfab, library } = setup();
    const page = asxPage();
    sketchfab.page = page;
    for (const h of page.hits) sketchfab.downloads.set(h.uid, makeImportOk(h));

    const out = okAuto(await library.auto({ carId: ASX_ID }));

    expect(out.meta.pick.uid).toBe(uid(100));
    expect(out.meta.alternatives.map((a) => a.uid)).toEqual([101, 102, 103, 104, 105].map(uid));
    expect(sketchfab.callsTo('download').map((c) => c.args[0])).toEqual([uid(100)]);
  });

  it('replaces a model that cannot be used by the next best, and gives up on a refusal that would repeat', async () => {
    const { sketchfab, library } = setup();
    const page = asxPage();
    sketchfab.page = page;
    sketchfab.downloads.set(uid(100), fail('invalid_model', 'broken'));
    sketchfab.downloads.set(uid(101), makeImportOk(page.hits[1]));

    const out = okAuto(await library.auto({ carId: ASX_ID }));
    expect(out.meta.pick.uid).toBe(uid(101));

    sketchfab.downloads.set(uid(101), fail('rate_limited', 'busy'));
    sketchfab.downloads.set(uid(100), fail('needs_token', 'bad token'));
    expect(failOf(await library.auto({ carId: ASX_ID })).error.code).toBe('needs_token');
  });

  it('reports no match when Sketchfab has nothing that looks like the car', async () => {
    const { library } = setup();
    expect(failOf(await library.auto({ carId: ASX_ID })).error.code).toBe('no_match');
  });

  it('returns the failure of the search when nothing at all came back', async () => {
    const { sketchfab, library } = setup();
    sketchfab.page = fail('offline', 'no network');

    expect(failOf(await library.candidates(ASX_ID)).error.code).toBe('offline');
  });

  it('puts the models to skip last and does not offer them again', async () => {
    const { sketchfab, library } = setup();
    sketchfab.page = asxPage();

    const ranked = await library.candidates(ASX_ID, { skip: [uid(100)] });

    expect(Array.isArray(ranked) && ranked.map((r) => r.hit.uid)).not.toContain(uid(100));
  });
});
