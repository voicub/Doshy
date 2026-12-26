import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { fail, needsKey } from '@/features/models/domain/model-library.errors';
import type { Failure } from '@/features/models/domain/model-library.model';
import type { FinderQuery } from '@/features/models/domain/model-finder.model';
import { packCursors, unpackCursors } from '@/features/models/domain/model-source-cursor.utils';
import type { ModelSearchPage, ModelSourceId } from '@/features/models/domain/model-source.model';
import { FakeSketchfabGateway } from '@test/features/models/domain/sketchfab.gateway.fake';
import { makeHit, makeModelHit } from '@test/features/models/domain/finder-hit.fixture';
import { makeImportOk } from '@test/features/models/domain/model-library.fixture';
import { uid } from '@test/features/models/domain/model-files.fixture';
import { FakeLinkSource, FakeModelSource, page } from './model-source.fake';

const KEYED = new Set<ModelSourceId>(['sketchfab', 'polypizza']);
const query = (over: Partial<FinderQuery> = {}): FinderQuery => ({
  source: 'all',
  q: 'chair',
  license: 'all',
  maxTriangles: 200_000,
  pbr: false,
  ...over,
});

function setup(ids: ModelSourceId[] = ['sketchfab', 'polyhaven', 'polypizza']) {
  const sources = ids.map((id) => new FakeModelSource(id, KEYED.has(id)));
  const link = new FakeLinkSource();
  const gateway = new FakeSketchfabGateway();
  const library = new ModelLibraryUseCase(gateway, new ModelSourceRegistry([link, ...sources]));
  const by = (id: ModelSourceId) => sources.find((s) => s.id === id) as FakeModelSource;
  return { library, sources, by, link, gateway };
}
const okPage = (r: ModelSearchPage | Failure): ModelSearchPage => {
  if ('error' in r) throw new Error(r.error.message);
  return r;
};
const hit = (source: ModelSourceId, n: number, over = {}) =>
  makeModelHit({ source, uid: `${source}_${n}`, ...over });

afterEach(() => vi.useRealTimers());

describe('find: one library', () => {
  it('asks only that library, passes its page link through and says whether it can download', async () => {
    const { library, by } = setup();
    by('polyhaven').page = page([hit('polyhaven', 1)], 'p2');
    by('polyhaven').ready = false;

    const r = okPage(await library.find(query({ source: 'polyhaven', cursor: 'p1' })));

    expect(r).toMatchObject({ next: 'p2', canDownload: false, sources: [{ id: 'polyhaven', count: 1, more: true }] });
    expect(by('polyhaven').searches[0]).toMatchObject({ text: 'chair', cursor: 'p1' });
    expect(by('sketchfab').searches).toHaveLength(0);
  });

  it('returns the failure of the library as it is', async () => {
    const { library, by } = setup();
    by('polypizza').ready = false;
    by('polypizza').page = needsKey('Poly Pizza', ['Get a key']);

    expect(await library.find(query({ source: 'polypizza' }))).toMatchObject({ status: 401, error: { code: 'needs_key' } });
    by('polyhaven').throws = new Error('secret-address');
    const r = await library.find(query({ source: 'polyhaven' }));
    expect(r).toMatchObject({ error: { code: 'upstream' } });
    expect(JSON.stringify(r)).not.toContain('secret-address');
  });
});

describe('find: all libraries', () => {
  it('merges the hits of every library and lists the best score first', async () => {
    const { library, by } = setup();
    by('sketchfab').page = page([hit('sketchfab', 1, { faces: 150_000, likes: 0, glbBytes: 50_000_000 })]);
    by('polyhaven').page = page([hit('polyhaven', 1, { faces: 2000, likes: 900 })]);
    by('polypizza').page = page([hit('polypizza', 1, { faces: 6000, likes: 100 })]);

    const r = okPage(await library.find(query()));

    const scores = r.hits.map((h) => h.score ?? -1);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(r.hits[0].uid).toBe('polyhaven_1');
    expect(r.hits.at(-1)?.uid).toBe('sketchfab_1');
    expect(r.sources.map((s) => s.id)).toEqual(['sketchfab', 'polyhaven', 'polypizza']);
  });

  it('keeps equal scores in library order', async () => {
    const { library, by } = setup(['polyhaven', 'polypizza']);
    by('polyhaven').page = page([hit('polyhaven', 1)]);
    by('polypizza').page = page([hit('polypizza', 1)]);

    expect(okPage(await library.find(query())).hits.map((h) => h.source)).toEqual(['polyhaven', 'polypizza']);
  });

  it('shows the others when one fails, throws or has no key, and names it', async () => {
    const { library, by } = setup();
    by('sketchfab').ready = false;
    by('sketchfab').page = needsKey('Sketchfab', []);
    by('polyhaven').page = page([hit('polyhaven', 1)], null, 3);
    by('polypizza').throws = new Error('boom');

    const r = okPage(await library.find(query()));

    expect(r.hits.map((h) => h.uid)).toEqual(['polyhaven_1']);
    expect(r.sources).toEqual([
      { id: 'sketchfab', count: 0, hidden: 0, more: false, error: expect.objectContaining({ code: 'needs_key' }) },
      { id: 'polyhaven', count: 1, hidden: 3, more: false },
      { id: 'polypizza', count: 0, hidden: 0, more: false, error: expect.objectContaining({ code: 'upstream' }) },
    ]);
    expect(r.canDownload).toBe(true);
  });

  it('cuts off a library that never answers, even when it ignores the signal, and says it took too long', async () => {
    vi.useFakeTimers();
    const { library, by } = setup();
    by('polyhaven').page = page([hit('polyhaven', 1)]);
    by('sketchfab').never = true;
    by('polypizza').delayMs = 9000;

    const pending = library.find(query());
    await vi.advanceTimersByTimeAsync(8000);
    const r = okPage(await pending);

    expect(r.hits.map((h) => h.uid)).toEqual(['polyhaven_1']);
    expect(r.sources.find((s) => s.id === 'sketchfab')?.error).toEqual({ code: 'upstream', message: expect.stringContaining('took too long') });
    expect(r.sources.find((s) => s.id === 'polypizza')?.error?.code).toBe('upstream');
    expect(by('sketchfab').signals[0].aborted).toBe(true);
    expect(by('polyhaven').signals[0].aborted).toBe(false);
  });

  it('fails with upstream when all fail, and with needs_key when all of them only lack a key', async () => {
    const { library, by } = setup(['sketchfab', 'polypizza']);
    by('sketchfab').throws = new Error('x');
    by('polypizza').page = fail('offline', 'no network');
    expect(await library.find(query())).toMatchObject({ status: 502, error: { code: 'upstream' } });

    by('sketchfab').throws = null;
    by('sketchfab').page = needsKey('Sketchfab', ['a']);
    by('polypizza').page = needsKey('Poly Pizza', ['b']);
    expect(await library.find(query())).toMatchObject({ status: 401, error: { code: 'needs_key' } });
  });

  it('drops a licence the choice does not allow and a hit over the triangle ceiling, keeps a hit of unknown size', async () => {
    const { library, by } = setup(['polyhaven']);
    by('polyhaven').page = page([
      hit('polyhaven', 1, { license: { slug: 'by', label: 'CC BY' } }),
      hit('polyhaven', 2, { license: { slug: 'pd', label: 'Public domain' } }),
      hit('polyhaven', 3, { faces: 50_000 }),
      hit('polyhaven', 4, { faces: null }),
    ]);

    const r = okPage(await library.find(query({ license: 'cc0', maxTriangles: 30_000 })));

    expect(r.hits.map((h) => h.uid).sort()).toEqual(['polyhaven_2', 'polyhaven_4']);
    expect(r.sources[0]).toMatchObject({ count: 2, heavy: 1 }); // the CC BY one is a licence choice, only the 50k one is "over the limit"
  });

  it('packs the page links of the libraries that have more, and continues only those', async () => {
    const { library, by } = setup();
    by('sketchfab').page = page([hit('sketchfab', 1)], 'sf2');
    by('polyhaven').page = page([hit('polyhaven', 1)], null);
    by('polypizza').page = page([hit('polypizza', 1)], 'pp2');

    const first = okPage(await library.find(query()));
    expect(unpackCursors(first.next ?? '')).toEqual({ sketchfab: 'sf2', polypizza: 'pp2' });

    by('sketchfab').page = page([hit('sketchfab', 2)], null);
    by('polypizza').page = page([hit('polypizza', 2)], 'pp3');
    const second = okPage(await library.find(query({ cursor: first.next ?? '' })));

    expect(by('polyhaven').searches).toHaveLength(1);
    expect(by('sketchfab').searches[1].cursor).toBe('sf2');
    expect(by('polypizza').searches[1].cursor).toBe('pp2');
    expect(unpackCursors(second.next ?? '')).toEqual({ polypizza: 'pp3' });

    by('polypizza').page = page([], null);
    const last = okPage(await library.find(query({ cursor: second.next ?? '' })));
    expect(last.next).toBeNull();
  });

  it.each(['', 'not a cursor!', packCursors({ url: 'x' }), Buffer.from('[1]').toString('base64url')])(
    'refuses the page link %j with a plain sentence and asks nobody',
    async (cursor) => {
      const { library, sources } = setup();
      const r = await library.find(query({ cursor: cursor || 'x y' }));
      expect(r).toMatchObject({ status: 400, error: { code: 'bad_request', message: 'That page link is no longer valid. Search again.' } });
      expect(sources.flatMap((s) => s.searches)).toHaveLength(0);
    },
  );

  it('counts one search per find and refuses the 61st without asking anyone', async () => {
    const { library, by } = setup(['polyhaven']);
    for (let i = 0; i < 60; i++) okPage(await library.find(query()));

    expect(await library.find(query())).toMatchObject({ status: 429, error: { code: 'rate_limited' } });
    expect(by('polyhaven').searches).toHaveLength(60);
  });
});

describe('thumb', () => {
  const url = 'https://static.poly.pizza/abcdef1234.webp';
  it('asks the library that proxies its pictures', async () => {
    const { library, by } = setup();
    const bytes = new Uint8Array([1]);
    by('polypizza').thumb = async () => ({ bytes, mime: 'image/webp' });
    expect(await library.thumb('polypizza', url)).toEqual({ bytes, mime: 'image/webp' });
  });

  it.each([
    ['an unknown library', 'nope', url],
    ['a library without pictures to proxy', 'polyhaven', url],
    ['an address that is too long', 'polypizza', `https://static.poly.pizza/${'a'.repeat(2000)}`],
    ['an address that is too short', 'polypizza', 'https://a'],
  ])('refuses %s as a bad request', async (_n, source, u) => {
    const { library, by } = setup();
    by('polypizza').thumb = async () => ({ bytes: new Uint8Array(), mime: 'image/png' });
    expect(await library.thumb(source, u)).toMatchObject({ status: 400, error: { code: 'bad_request' } });
  });

  it('lets 600 pictures through a minute', async () => {
    const { library, by } = setup();
    by('polypizza').thumb = async () => ({ bytes: new Uint8Array(), mime: 'image/png' });
    for (let i = 0; i < 600; i++) expect(await library.thumb('polypizza', url)).not.toHaveProperty('error');
    expect(await library.thumb('polypizza', url)).toMatchObject({ error: { code: 'rate_limited' } });
  });
});

describe('download', () => {
  const credit = { name: 'Chair', author: 'Ann', authorUrl: '', license: 'cc0', licenseLabel: '', confirmed: true };
  const direct = 'https://example.com/models/chair.glb';

  it('sends { uid } and { source: sketchfab, uid } to Sketchfab', async () => {
    const { library, gateway } = setup();
    await library.download({ uid: uid(1) });
    await library.download({ source: 'sketchfab', uid: uid(2) });
    expect(gateway.callsTo('download').map((c) => c.args[0])).toEqual([uid(1), uid(2)]);
  });

  it('sends { source, uid } to that library and refuses a source that is not searchable or a bad id', async () => {
    const { library, by } = setup();
    by('polyhaven').downloadReply = makeImportOk(makeHit());
    expect(await library.download({ source: 'polyhaven', uid: 'chair_01' })).toHaveProperty('glb');
    expect(by('polyhaven').downloads).toEqual(['chair_01']);
    for (const body of [
      { source: 'all', uid: 'a' },
      { source: 'bogus', uid: 'a' },
      { source: 'polyhaven', uid: '' },
      { source: 'polyhaven', uid: 'a'.repeat(201) },
      { source: 'polyhaven', uid: 5 },
      { source: 'sketchfab', uid: 'short' },
    ])
      expect(await library.download(body)).toMatchObject({ status: 400, error: { code: 'bad_request' } });
    expect(by('polyhaven').downloads).toHaveLength(1);
  });

  it('turns a link to a library page into that library download, with nothing typed by the owner', async () => {
    const { library, by, link } = setup();
    by('polyhaven').downloadReply = makeImportOk(makeHit());
    link.ready = false;

    const r = await library.download({ source: 'url', url: 'https://polyhaven.com/a/wooden_chair_01' });

    expect(r).toHaveProperty('glb');
    expect(by('polyhaven').downloads).toEqual(['wooden_chair_01']);
    expect(link.links).toHaveLength(0);
  });

  it('sends a direct link with its credit to the link source, and refuses a credit that is not valid', async () => {
    const { library, link } = setup();
    link.linkReply = makeImportOk(makeHit());

    expect(await library.download({ source: 'url', url: direct, credit })).toHaveProperty('glb');
    expect(link.links).toEqual([{ url: direct, credit }]);
    for (const bad of [undefined, 'x', { ...credit, license: 'nc' }, { ...credit, confirmed: 'yes' }, { ...credit, name: 'n'.repeat(201) }])
      expect(await library.download({ source: 'url', url: direct, credit: bad })).toMatchObject({ error: { code: 'bad_request' } });
    expect(await library.download({ source: 'url', url: '', credit })).toMatchObject({ error: { code: 'bad_request' } });
    expect(link.links).toHaveLength(1);
  });

  it('refuses links with not_allowed when they are switched off', async () => {
    const { library, link } = setup();
    link.ready = false;
    expect(await library.download({ source: 'url', url: direct, credit })).toMatchObject({ status: 403, error: { code: 'not_allowed' } });
    expect(link.links).toHaveLength(0);
  });

  it('keeps 6 library downloads and 6 links a minute apart', async () => {
    const { library, by, link } = setup();
    by('polyhaven').downloadReply = makeImportOk(makeHit());
    link.linkReply = makeImportOk(makeHit());
    for (let i = 0; i < 6; i++) await library.download({ source: 'polyhaven', uid: `chair_0${i}` });

    expect(await library.download({ source: 'polyhaven', uid: 'chair_07' })).toMatchObject({ error: { code: 'rate_limited' } });
    for (let i = 0; i < 6; i++) expect(await library.download({ source: 'url', url: direct, credit })).toHaveProperty('glb');
    expect(await library.download({ source: 'url', url: direct, credit })).toMatchObject({ error: { code: 'rate_limited' } });
    expect(by('polyhaven').downloads).toHaveLength(6);
    expect(link.links).toHaveLength(6);
  });
});

describe('status', () => {
  it('lists every library with whether it is ready, and nothing else', () => {
    const { library, by } = setup();
    by('polypizza').ready = false;

    const s = library.status();

    expect(s).toEqual({
      tokenConfigured: true,
      sources: [
        { id: 'sketchfab', ready: true },
        { id: 'polyhaven', ready: true },
        { id: 'polypizza', ready: false },
        { id: 'url', ready: true },
      ],
    });
  });
});
