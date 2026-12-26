import { describe, expect, it } from 'vitest';
import {
  QUICK_FILTERS,
  filterForPiece,
  isHomeFilterId,
  parseFinderQuery,
  qualityScore,
  rankByQuality,
} from '@/features/models/domain/home-model-filters.utils';
import type { SearchHit } from '@/features/models/domain/model-library.model';

const NOW = Date.parse('2026-06-01');
const hit = (over: Partial<SearchHit> = {}): SearchHit => ({
  uid: 'a'.repeat(32),
  name: 'Sofa',
  author: 'Jane',
  authorUrl: '',
  license: { slug: 'by', label: 'CC BY 4.0' },
  faces: 10_000,
  glbBytes: 5_000_000,
  thumb: '',
  url: 'https://sketchfab.com/3d-models/x',
  tags: [],
  likes: 100,
  views: 0,
  published: '2025-06-01',
  textures: 2,
  textureMax: 1024,
  ...over,
});

describe('quick filters', () => {
  it('has the eleven filters, each with a valid id and words', () => {
    expect(QUICK_FILTERS.map((f) => f.id)).toEqual([
      'doors',
      'windows',
      'sofas',
      'beds',
      'tables',
      'chairs',
      'kitchen',
      'lamps',
      'stairs',
      'plants',
      'curtains',
    ]);
  });

  it('only the curtains and the lamps chips carry their own triangle cap', () => {
    const curtains = QUICK_FILTERS.find((f) => f.id === 'curtains');
    expect(curtains).toMatchObject({
      label: 'Curtains and drapes',
      category: 'furniture-home',
      terms: 'curtain',
      maxTriangles: 100_000,
    });
    expect(QUICK_FILTERS.find((f) => f.id === 'lamps')).toMatchObject({
      label: 'Lamps and lights',
      category: 'furniture-home',
      terms: 'lamp light',
      maxTriangles: 20_000,
    });
    expect(QUICK_FILTERS.filter((f) => f.maxTriangles !== undefined)).toHaveLength(2);
    expect(QUICK_FILTERS.every((f) => f.terms.length >= 2 && isHomeFilterId(f.id))).toBe(true);
    expect(isHomeFilterId('cars')).toBe(false);
  });

  it('guesses the filter of a placed piece', () => {
    expect(filterForPiece('Corner sofa')).toBe('sofas');
    expect(filterForPiece('Two-seat couch')).toBe('sofas');
    expect(filterForPiece('Table lamp')).toBe('lamps');
    expect(filterForPiece('Double bed')).toBe('beds');
    expect(filterForPiece('Front door')).toBe('doors');
    expect(filterForPiece('Spiral staircase')).toBe('stairs');
    expect(filterForPiece('Dining table')).toBe('tables');
    expect(filterForPiece('Bar stool')).toBe('chairs');
    expect(filterForPiece('Fridge')).toBe('kitchen');
    expect(filterForPiece('Olive tree')).toBe('plants');
    expect(filterForPiece('Grey blackout curtain with sheer', 'Decor')).toBe('curtains');
    expect(filterForPiece('Roller blinds')).toBe('curtains');
    expect(filterForPiece('Lamp shade')).toBe('lamps');
    expect(filterForPiece('Silk drapes')).toBe('curtains');
    expect(filterForPiece('Window seat')).toBe('windows');
    expect(filterForPiece('Rug', 'decor')).toBeNull();
    expect(filterForPiece('Thing', 'windows')).toBe('windows');
  });
});

describe('qualityScore', () => {
  it('stays between 0 and 100 and prefers light, liked, CC0 models', () => {
    const best = qualityScore(
      hit({ license: { slug: 'cc0', label: '' }, likes: 5000, textures: 1, textureMax: 512 }),
      NOW,
    );
    const worst = qualityScore(
      hit({
        license: { slug: 'by-sa', label: '' },
        likes: 0,
        faces: 500_000,
        glbBytes: 80e6,
        textures: 12,
        textureMax: 4096,
        published: '2010-01-01',
      }),
      NOW,
    );
    expect(best).toBeGreaterThanOrEqual(90);
    expect(best).toBeLessThanOrEqual(100);
    expect(worst).toBeLessThan(20);
    expect(worst).toBeGreaterThanOrEqual(0);
  });

  it('rewards fewer triangles, with a penalty over 100k', () => {
    const s = (faces: number) => qualityScore(hit({ faces }), NOW);
    expect(s(5000)).toBe(s(20_000));
    expect(s(20_000)).toBeGreaterThan(s(60_000));
    expect(s(60_000)).toBeGreaterThan(s(100_000));
    expect(s(100_000)).toBeGreaterThan(s(250_000));
  });

  it('orders the licences CC0, CC BY, CC BY-SA', () => {
    const s = (slug: SearchHit['license']['slug']) =>
      qualityScore(hit({ license: { slug, label: '' } }), NOW);
    expect(s('cc0')).toBeGreaterThan(s('by'));
    expect(s('by')).toBeGreaterThan(s('by-sa'));
  });

  it('penalises many big pictures and huge files, and likes the recent', () => {
    const base = qualityScore(hit(), NOW);
    expect(qualityScore(hit({ textures: 9, textureMax: 4096 }), NOW)).toBeLessThan(base - 10);
    expect(qualityScore(hit({ glbBytes: 55e6 }), NOW)).toBeLessThan(base);
    expect(qualityScore(hit({ published: '2015-01-01' }), NOW)).toBeLessThan(base);
    expect(qualityScore(hit({ likes: 1000 }), NOW)).toBeGreaterThan(
      qualityScore(hit({ likes: 10 }), NOW),
    );
  });

  it('treats missing facts as middling, not as zero or perfect', () => {
    const unknown = qualityScore(
      hit({ glbBytes: null, textures: null, textureMax: null, published: '' }),
      NOW,
    );
    expect(unknown).toBeGreaterThan(40);
    expect(unknown).toBeLessThan(qualityScore(hit({ textures: 0, glbBytes: 1000 }), NOW));
  });
});

describe('rankByQuality', () => {
  it('sets score, sorts descending and keeps the order of equal scores', () => {
    const a = hit({ uid: '1'.repeat(32), faces: 200_000 });
    const b = hit({ uid: '2'.repeat(32) });
    const c = hit({ uid: '3'.repeat(32) });
    const out = rankByQuality([a, b, c], NOW);
    expect(out.map((h) => h.uid[0])).toEqual(['2', '3', '1']);
    expect(out.every((h) => typeof h.score === 'number')).toBe(true);
    expect(a.score).toBeUndefined();
  });
});

describe('parseFinderQuery', () => {
  const p = (s: string) => parseFinderQuery(new URLSearchParams(s));

  it('reads a filter alone with the defaults', () => {
    expect(p('filter=sofas')).toEqual({
      source: 'sketchfab',
      q: '',
      filter: 'sofas',
      license: 'all',
      maxTriangles: 30_000,
      pbr: false,
      cursor: undefined,
    });
  });

  it('reads every field and cleans the text', () => {
    expect(p('q=%3Cb%3Eoak%20desk&lic=cc0-by&maxTris=90000&pbr=1&cursor=abc')).toEqual({
      source: 'sketchfab',
      q: 'b oak desk',
      filter: undefined,
      license: 'cc0-by',
      maxTriangles: 90_000,
      pbr: true,
      cursor: 'abc',
    });
  });

  it('reads the library and refuses one that cannot be searched', () => {
    expect(p('q=chair&source=polyhaven')).toMatchObject({ source: 'polyhaven' });
    expect(p('q=chair&source=all')).toMatchObject({ source: 'all' });
    expect(p('q=chair&source=url')).toEqual({ error: expect.stringContaining('library') });
    expect(p('q=chair&source=nope')).toEqual({ error: expect.stringContaining('library') });
  });

  it('clamps and defaults the triangle limit', () => {
    expect((p('filter=beds&maxTris=5') as { maxTriangles: number }).maxTriangles).toBe(500);
    expect((p('filter=beds&maxTris=9999999') as { maxTriangles: number }).maxTriangles).toBe(
      200_000,
    );
    expect((p('filter=beds&maxTris=abc') as { maxTriangles: number }).maxTriangles).toBe(30_000);
    expect((p('filter=beds&maxTris=1234.6') as { maxTriangles: number }).maxTriangles).toBe(1235);
  });

  it('refuses a request that asks for nothing or something unknown', () => {
    expect(p('')).toHaveProperty('error');
    expect(p('q=a')).toHaveProperty('error');
    expect(p('q=12')).toHaveProperty('error');
    expect(p('filter=cars')).toHaveProperty('error');
    expect(p('filter=beds&lic=nc')).toHaveProperty('error');
    expect(p('q=ab')).toMatchObject({ q: 'ab' });
  });

  it('cuts a long query to 100 characters', () => {
    expect((p(`q=${'a'.repeat(300)}`) as { q: string }).q).toHaveLength(100);
  });
});
