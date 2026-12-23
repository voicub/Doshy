import { describe, expect, it } from 'vitest';
import { decodeCursor } from '@/features/models/domain/sketchfab-search.utils';
import { fake, json, searchModels } from './sketchfab.harness';
import { hit, LABEL } from '@test/features/models/domain/model-files.fixture';

const lists = {
  by: [hit(1, LABEL.by, { faceCount: 150_000, likeCount: 900 }), hit(2, LABEL.by, { faceCount: 4000, likeCount: 10 })],
  'by-sa': [hit(3, LABEL['by-sa'], { faceCount: 4000, likeCount: 10 })],
  cc0: [hit(4, LABEL.cc0, { faceCount: 4000, likeCount: 10 })],
};
const answer = () =>
  fake((u) => json({ cursors: { next: 'n' }, results: lists[u.searchParams.get('license') as keyof typeof lists] }));

describe('home scope search', () => {
  it('asks Sketchfab for the filter category with the finder limits, never cars', async () => {
    const { f, calls } = answer();
    await searchModels({ q: '', scope: 'home', filter: 'sofas', maxTriangles: 30_000, pbr: true }, { fetch: f, token: undefined });
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      const p = c.url.searchParams;
      expect(p.get('categories')).toBe('furniture-home');
      expect(p.get('q')).toBe('sofa');
      expect(p.get('max_face_count')).toBe('30000');
      expect(p.get('min_face_count')).toBe('150');
      expect(p.get('pbr_type')).toBe('metalness');
      expect(p.get('downloadable')).toBe('true');
      expect(p.get('sort_by')).toBe('-likeCount');
    }
  });

  it('prefers the typed words, omits the category with no filter and pbr when off', async () => {
    const { f, calls } = answer();
    await searchModels({ q: ' oak desk ', scope: 'home', maxTriangles: 1000 }, { fetch: f, token: undefined });
    const p = calls[0].url.searchParams;
    expect([p.get('q'), p.get('categories'), p.get('pbr_type'), p.get('max_face_count')]).toEqual(['oak desk', null, null, '1000']);
    const typed = answer();
    await searchModels({ q: 'oak', scope: 'home', filter: 'tables' }, { fetch: typed.f, token: undefined });
    expect(typed.calls[0].url.searchParams.get('q')).toBe('oak');
    expect(typed.calls[0].url.searchParams.get('max_face_count')).toBe('30000');
  });

  it('asks only the allowed licences and pages only those', async () => {
    const only = async (license: 'cc0' | 'cc0-by') => {
      const { f, calls } = answer();
      const page = await searchModels({ q: '', scope: 'home', filter: 'beds', license }, { fetch: f, token: undefined });
      return { slugs: calls.map((c) => c.url.searchParams.get('license')).sort(), page };
    };
    const a = await only('cc0');
    expect(a.slugs).toEqual(['cc0']);
    const b = await only('cc0-by');
    expect(b.slugs).toEqual(['by', 'cc0']);
    if ('error' in b.page || !b.page.next) throw new Error('page expected');
    expect(Object.keys(decodeCursor(b.page.next) ?? {}).sort()).toEqual(['by', 'cc0']);
    const { f, calls } = answer();
    await searchModels({ q: '', scope: 'home', filter: 'beds', license: 'cc0', cursor: b.page.next }, { fetch: f, token: undefined });
    expect(calls.map((c) => c.url.searchParams.get('license'))).toEqual(['cc0']);
  });

  it('scores every hit and lists the lightest, best liked first', async () => {
    const { f } = answer();
    const page = await searchModels({ q: '', scope: 'home', filter: 'sofas' }, { fetch: f, token: undefined });
    if ('error' in page) throw new Error('page expected');
    expect(page.hits).toHaveLength(4);
    expect(page.hits.every((h) => typeof h.score === 'number')).toBe(true);
    const scores = page.hits.map((h) => h.score as number);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    expect(page.hits[0].license.slug).toBe('cc0');
  });

  it('needs a word or a filter, and keeps cars hits without scores', async () => {
    const { f, calls } = answer();
    const bad = await searchModels({ q: ' ', scope: 'home' }, { fetch: f, token: undefined });
    expect(bad).toMatchObject({ status: 400 });
    expect(calls).toHaveLength(0);
    const cars = await searchModels({ q: 'golf' }, { fetch: f, token: undefined });
    if ('error' in cars) throw new Error('page expected');
    expect(cars.hits.every((h) => h.score === undefined)).toBe(true);
    expect(calls[0].url.searchParams.get('categories')).toBe('cars-vehicles');
    expect(calls[0].url.searchParams.has('min_face_count')).toBe(false);
  });
});
