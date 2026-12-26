import { describe, expect, it } from 'vitest';
import { PolyPizzaSource } from '@/features/models/data/sources/polypizza.source';
import { fail } from '@/features/models/domain/model-library.errors';
import type { SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import { FakeSourceEnv } from '@test/features/models/data/source-env.fake';
import { FakeSafeFetch } from '@test/features/models/data/safe-fetch.fake';
import { glb } from '@test/features/models/domain/model-files.fixture';

const KEY = 'SECRET-KEY-123';
const signal = new AbortController().signal;
const query = (over: Partial<SourceQuery> = {}): SourceQuery => ({
  text: 'chair',
  license: 'all',
  maxTriangles: 100000,
  pbr: false,
  ...over,
});
const make = (key: string | undefined = KEY) => {
  const net = new FakeSafeFetch();
  const source = new PolyPizzaSource(net, new FakeSourceEnv(key ? { POLY_PIZZA_KEY: key } : {}));
  return { net, source };
};
const page = (r: unknown) => r as SourcePage;

const rec = (id: string, over: Record<string, unknown> = {}) => ({
  ID: id,
  Title: `Chair ${id}`,
  Attribution: 'x',
  Thumbnail: `https://static.poly.pizza/${id}.webp`,
  Download: `https://static.poly.pizza/${id}.glb`,
  'Tri Count': 300,
  Creator: { Username: 'Kenney Studio', DPURL: 'https://static.poly.pizza/dp.png' },
  Category: 'Furniture',
  Tags: ['chair', 'low poly'],
  Licence: 'CC0 1.0',
  Animated: false,
  ...over,
});

describe('PolyPizzaSource', () => {
  it('describes itself', () => {
    const s = make().source;
    expect([s.id, s.needsKey, s.licenses, s.isReady()]).toEqual(['polypizza', true, ['cc0', 'by'], true]);
    expect(make('').source.isReady()).toBe(false);
  });

  it('without a key search, download and thumb say needs_key and make no call', async () => {
    const { net, source } = make('');
    for (const r of [
      await source.search(query(), signal),
      await source.download('abcdef12', signal),
      await source.thumb('https://static.poly.pizza/a.webp', signal),
    ])
      expect(r).toMatchObject({ error: { code: 'needs_key', steps: expect.any(Array) } });
    expect(net.calls).toHaveLength(0);
  });

  it('maps results to hits and maps the licences', async () => {
    const { net, source } = make();
    net.json(/\/search\/chair/, {
      total: 3,
      results: [
        rec('aaaaaaaa'),
        rec('bbbbbbbb', { Licence: 'CC-BY 3.0', Creator: { Username: 'A B' } }),
        rec('cccccccc', { Licence: 'CC-BY 4.0' }),
        rec('dddddddd', { Licence: 'CC-BY-NC 4.0' }),
      ],
    });
    const r = page(await source.search(query(), signal));
    expect(r.hits.map((h) => h.license)).toEqual([
      { slug: 'cc0', label: 'CC0 1.0' },
      { slug: 'by', label: 'CC BY 3.0' },
      { slug: 'by', label: 'CC BY 4.0' },
    ]);
    expect(r.hits[1]).toMatchObject({
      source: 'polypizza',
      uid: 'bbbbbbbb',
      author: 'A B',
      authorUrl: 'https://poly.pizza/u/A%20B',
      faces: 300,
      glbBytes: null,
      url: 'https://poly.pizza/m/bbbbbbbb',
      tags: ['chair', 'low poly'],
      likes: null,
      published: '',
      thumb: `/api/models/thumb?source=polypizza&u=${encodeURIComponent('https://static.poly.pizza/bbbbbbbb.webp')}`,
    });
    expect(r.next).toBeNull();
  });

  it('sends the key header to the two Poly Pizza hosts and asks for CC0 only when chosen', async () => {
    const { net, source } = make();
    net.json(/search/, { total: 0, results: [] });
    await source.search(query({ license: 'cc0' }), signal);
    await source.search(query({ license: 'all' }), signal);
    expect(net.calls[0].url).toBe('https://api.poly.pizza/v1.1/search/chair?Limit=32&Page=0&License=1');
    expect(net.calls[1].url).toBe('https://api.poly.pizza/v1.1/search/chair?Limit=32&Page=0');
    expect(net.calls[0].options).toMatchObject({
      hosts: ['api.poly.pizza', 'static.poly.pizza'],
      headers: { 'x-auth-token': KEY },
    });
  });

  it('pages with a page index cursor', async () => {
    const { net, source } = make();
    net.json(/Page=0/, { total: 40, results: Array.from({ length: 32 }, (_, i) => rec(`m${String(i).padStart(7, '0')}`)) });
    net.json(/Page=1/, { total: 40, results: Array.from({ length: 8 }, (_, i) => rec(`n${String(i).padStart(7, '0')}`)) });
    const first = page(await source.search(query(), signal));
    expect(first.next).toBe('1');
    const second = page(await source.search(query({ cursor: '1' }), signal));
    expect(second.hits).toHaveLength(8);
    expect(second.next).toBeNull();
  });

  it('runs one request per chip term with the category and merges by id', async () => {
    const { net, source } = make();
    net.json(/search\/sofa/, { total: 1, results: [rec('aaaaaaaa')] });
    net.json(/search\/couch/, { total: 2, results: [rec('aaaaaaaa'), rec('bbbbbbbb')] });
    const r = page(await source.search(query({ text: '', filter: 'sofas' }), signal));
    expect(r.hits.map((h) => h.uid)).toEqual(['aaaaaaaa', 'bbbbbbbb']);
    expect(net.urls().sort()).toEqual([
      'https://api.poly.pizza/v1.1/search/couch?Limit=32&Page=0&Category=4',
      'https://api.poly.pizza/v1.1/search/sofa?Limit=32&Page=0&Category=4',
    ]);
  });

  it('finds nothing, without a call, for a chip with no mapping and no words', async () => {
    const { net, source } = make();
    const r = page(await source.search(query({ text: '', filter: 'nope' as never }), signal));
    expect(r.hits).toEqual([]);
    expect(net.calls).toHaveLength(0);
  });

  it('drops results whose file is not on static.poly.pizza', async () => {
    const { net, source } = make();
    net.json(/search/, {
      total: 2,
      results: [rec('aaaaaaaa'), rec('bbbbbbbb', { Download: 'https://evil.example/x.glb' })],
    });
    expect(page(await source.search(query(), signal)).hits.map((h) => h.uid)).toEqual(['aaaaaaaa']);
  });

  it('returns upstream failures as refusals', async () => {
    const { net, source } = make();
    net.failure(/search/, fail('rate_limited', 'Slow down.'));
    expect(await source.search(query(), signal)).toMatchObject({ status: 429, error: { code: 'rate_limited' } });
  });

  describe('download', () => {
    it('fetches the record then the file and credits the exact licence version', async () => {
      const { net, source } = make();
      net.json(/\/model\/abcdef12$/, rec('abcdef12', { Licence: 'CC-BY 3.0', Title: 'Big Chair' }));
      net.bytes(/abcdef12\.glb$/, glb());
      const r = await source.download('abcdef12', signal);
      if (!('attribution' in r)) throw new Error('expected an import');
      expect(r.attribution).toMatchObject({
        source: 'polypizza',
        name: 'Big Chair',
        author: 'Kenney Studio',
        authorUrl: 'https://poly.pizza/u/Kenney%20Studio',
        license: 'by',
        licenseLabel: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        sourceUrl: 'https://poly.pizza/m/abcdef12',
      });
      expect(r.attribution.line).toContain('Provided by Poly Pizza');
      expect(net.calls[1].options).toMatchObject({ hosts: ['static.poly.pizza'], headers: { 'x-auth-token': KEY } });
      expect(net.calls[1].options.maxBytes).toBe(100 * 1024 * 1024);
    });

    it('refuses a bad id without a call, an unusable licence, and a missing model', async () => {
      const { net, source } = make();
      expect(await source.download('../etc', signal)).toMatchObject({ error: { code: 'bad_request' } });
      expect(net.calls).toHaveLength(0);
      net.json(/\/model\/abcdef12$/, rec('abcdef12', { Licence: 'CC-BY-NC 4.0' }));
      expect(await source.download('abcdef12', signal)).toMatchObject({ error: { code: 'not_allowed' } });
      expect(await source.download('zzzzzzzz', signal)).toMatchObject({ status: 404, error: { code: 'no_match' } });
    });

    it('refuses a file that is not a model and a failed file download', async () => {
      const { net, source } = make();
      net.json(/\/model\/abcdef12$/, rec('abcdef12'));
      net.bytes(/abcdef12\.glb$/, new TextEncoder().encode('<html>'));
      expect(await source.download('abcdef12', signal)).toMatchObject({ error: { code: 'invalid_model' } });
      net.failure(/abcdef12\.glb$/, fail('too_big', 'Too big.'));
      expect(await source.download('abcdef12', signal)).toMatchObject({ error: { code: 'too_big' } });
    });
  });

  describe('thumb', () => {
    it('returns bytes and type for a static.poly.pizza picture, with the key header', async () => {
      const { net, source } = make();
      net.bytes(/a\.webp$/, new Uint8Array([1, 2]), 'image/webp');
      expect(await source.thumb('https://static.poly.pizza/a.webp', signal)).toEqual({
        bytes: new Uint8Array([1, 2]),
        mime: 'image/webp',
      });
      expect(net.calls[0].options).toMatchObject({ types: ['image/'], maxBytes: 512 * 1024 });
    });

    it('refuses other addresses without a call', async () => {
      const { net, source } = make();
      expect(await source.thumb('https://evil.example/a.webp', signal)).toMatchObject({ error: { code: 'not_allowed' } });
      expect(net.calls).toHaveLength(0);
    });
  });

  it('never leaks the key: only the x-auth-token header of a call carries it', async () => {
    const { net, source } = make();
    net.json(/search/, { total: 1, results: [rec('abcdef12')] });
    net.json(/\/model\//, rec('abcdef12'));
    net.bytes(/abcdef12\.glb$/, glb());
    net.bytes(/\.webp$/, new Uint8Array([1]), 'image/webp');
    const out = [
      await source.search(query(), signal),
      await source.download('abcdef12', signal),
      await source.thumb('https://static.poly.pizza/abcdef12.webp', signal),
    ];
    expect(JSON.stringify(out)).not.toContain(KEY);
    for (const c of net.calls) {
      expect(c.url).not.toContain(KEY);
      expect(c.options.headers?.['x-auth-token']).toBe(KEY);
      expect(JSON.stringify({ ...c.options, headers: undefined })).not.toContain(KEY);
    }
    const failing = make();
    failing.net.failure(/search/, fail('upstream', 'Bad answer.'));
    expect(JSON.stringify(await failing.source.search(query(), signal))).not.toContain(KEY);
  });
});
