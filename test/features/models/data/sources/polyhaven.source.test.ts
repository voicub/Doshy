import { describe, expect, it } from 'vitest';
import { PolyHavenSource } from '@/features/models/data/sources/polyhaven.source';
import { PhError } from '@/features/polyhaven/domain/polyhaven.errors';
import type { SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import { glb } from '@test/features/models/domain/model-files.fixture';
import { FakePolyHaven, phItem } from './polyhaven.fake';

const signal = new AbortController().signal;
const query = (over: Partial<SourceQuery> = {}): SourceQuery => ({
  text: '',
  license: 'all',
  maxTriangles: 100000,
  pbr: false,
  ...over,
});
const page = (r: unknown) => r as SourcePage;
const ids = (r: unknown) => page(r).hits.map((h) => h.uid);

const LIST = [
  phItem('Sofa_01', { name: 'Sofa 01', cats: ['furniture', 'seating'], tags: ['couch'], downloads: 50, polycount: 4000, dims: [2.1, 0.9, 0.8], v: 'abcd1234' }),
  phItem('ArmChair_01', { name: 'Arm Chair 01', cats: ['furniture', 'seating'], downloads: 90, polycount: 5626, authors: [] }),
  phItem('Wood_Table', { name: 'Wood Table', cats: ['furniture', 'table'], downloads: 30, polycount: 900 }),
  phItem('Door_Old', { name: 'Old Door', cats: ['architecture'], tags: ['door'], downloads: 5 }),
  phItem('Sky', { type: 'hdris', name: 'Sofa Sky', cats: ['sunrise'] }),
];

const source = (items = LIST) => new PolyHavenSource(new FakePolyHaven(items));

describe('PolyHavenSource', () => {
  it('describes itself: keyless CC0, always ready', () => {
    const s = source();
    expect([s.id, s.needsKey, s.licenses, s.isReady()]).toEqual(['polyhaven', false, ['cc0'], true]);
  });

  it('maps a listing entry to a hit', async () => {
    const r = page(await source().search(query({ text: 'sofa' }), signal));
    expect(r.hits).toEqual([
      {
        source: 'polyhaven',
        uid: 'Sofa_01',
        name: 'Sofa 01',
        author: 'Kirill Sannikov',
        authorUrl: '',
        license: { slug: 'cc0', label: 'CC0 1.0' },
        faces: 4000,
        glbBytes: null,
        thumb: '/api/polyhaven/thumb?id=Sofa_01&w=256&v=abcd1234',
        url: 'https://polyhaven.com/a/Sofa_01',
        tags: ['furniture', 'seating', 'couch'],
        likes: 50,
        views: null,
        published: '',
        textures: null,
        textureMax: null,
        sizeM: [2.1, 0.9, 0.8],
      },
    ]);
  });

  it('lists models only, most downloaded first, and names a missing author', async () => {
    const r = page(await source().search(query(), signal));
    expect(ids(r)).toEqual(['ArmChair_01', 'Sofa_01', 'Wood_Table', 'Door_Old']);
    expect(r.hits[0].author).toBe('Poly Haven');
    expect(r.hits[0].thumb).toBe('/api/polyhaven/thumb?id=ArmChair_01&w=256');
  });

  it('needs every typed word to match a name, tag or category', async () => {
    expect(ids(await source().search(query({ text: 'wood table' }), signal))).toEqual(['Wood_Table']);
    expect(ids(await source().search(query({ text: 'armchair' }), signal))).toEqual(['ArmChair_01']);
    expect(ids(await source().search(query({ text: 'nothing' }), signal))).toEqual([]);
  });

  it('pages by 24 with an offset cursor and no next on the last page', async () => {
    const many = Array.from({ length: 30 }, (_, i) => phItem(`Chair_${i}`, { downloads: 100 - i }));
    const s = source(many);
    const first = page(await s.search(query(), signal));
    expect(first.hits).toHaveLength(24);
    expect(first.next).toBe('1');
    const second = page(await s.search(query({ cursor: '1' }), signal));
    expect(second.hits).toHaveLength(6);
    expect(second.next).toBeNull();
  });

  it('maps a chip: category must match and any term may match', async () => {
    expect(ids(await source().search(query({ filter: 'sofas' }), signal))).toEqual(['Sofa_01']);
    expect(ids(await source().search(query({ filter: 'tables' }), signal))).toEqual(['Wood_Table']);
    expect(ids(await source().search(query({ filter: 'doors' }), signal))).toEqual(['Door_Old']);
  });

  it('finds nothing for a chip with no mapping and no typed words', async () => {
    const r = page(await source().search(query({ filter: 'unknown-chip' as never }), signal));
    expect(r).toEqual({ hits: [], next: null, hidden: 0 });
  });

  it('leaves the triangle ceiling to the use case: heavy hits come back with their count', async () => {
    const list = [...LIST, phItem('Mystery', { name: 'Mystery' })];
    const r = await source(list).search(query({ maxTriangles: 4500 }), signal);
    expect(ids(r)).toContain('Mystery');
    expect(ids(r).length).toBeGreaterThanOrEqual(4);
  });

  it('maps listing failures to refusals', async () => {
    const gw = new FakePolyHaven(LIST);
    gw.failWith = new PhError(429, 'Slow down.');
    const r = await new PolyHavenSource(gw).search(query(), signal);
    expect(r).toMatchObject({ status: 429, error: { code: 'rate_limited' } });
  });

  describe('download', () => {
    it('imports the 1k glb with a Poly Haven credit', async () => {
      const gw = new FakePolyHaven(LIST);
      gw.file = glb();
      const r = await new PolyHavenSource(gw).download('Sofa_01', signal);
      expect(gw.downloads).toEqual([{ kind: 'model', id: 'Sofa_01', res: '1k' }]);
      if (!('attribution' in r)) throw new Error('expected an import');
      expect(r.attribution).toMatchObject({
        source: 'polyhaven',
        uid: 'Sofa_01',
        author: 'Kirill Sannikov',
        license: 'cc0',
        sourceUrl: 'https://polyhaven.com/a/Sofa_01',
      });
      expect(r.attribution.line).toContain('Provided by Poly Haven');
    });

    it('refuses a bad id and an unknown model', async () => {
      const s = source();
      expect(await s.download('../x', signal)).toMatchObject({ error: { code: 'bad_request' } });
      expect(await s.download('Nope_01', signal)).toMatchObject({ status: 404, error: { code: 'no_match' } });
    });

    it.each([
      [429, 'rate_limited'],
      [404, 'no_match'],
      [413, 'too_big'],
      [503, 'offline'],
      [500, 'upstream'],
    ])('maps status %i to %s', async (status, code) => {
      const gw = new FakePolyHaven(LIST);
      gw.failWith = new PhError(status, 'Plain sentence.');
      expect(await new PolyHavenSource(gw).download('Sofa_01', signal)).toMatchObject({
        status: expect.any(Number),
        error: { code, message: 'Plain sentence.' },
      });
    });

    it('refuses bytes that are not a model', async () => {
      const gw = new FakePolyHaven(LIST);
      gw.file = new TextEncoder().encode('<html>');
      expect(await new PolyHavenSource(gw).download('Sofa_01', signal)).toMatchObject({
        error: { code: 'invalid_model' },
      });
    });
  });
});
