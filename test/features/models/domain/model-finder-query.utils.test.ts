import { describe, expect, it } from 'vitest';
import { parseFinderQuery } from '@/features/models/domain/home-model-filters.utils';
import {
  DEFAULT_FINDER_FILTERS,
  finderSearchParams,
  isSearchable,
  mergeHits,
  toFinderQuery,
} from '@/features/models/domain/model-finder-query.utils';
import { makeHit } from '@test/features/models/domain/finder-hit.fixture';

describe('isSearchable', () => {
  it('needs a chip or two letters, like the server', () => {
    expect(isSearchable({ q: '' })).toBe(false);
    expect(isSearchable({ q: 'a' })).toBe(false);
    expect(isSearchable({ q: '12' })).toBe(false);
    expect(isSearchable({ q: 'oak' })).toBe(true);
    expect(isSearchable({ q: '', filter: 'sofas' })).toBe(true);
  });
});

describe('toFinderQuery', () => {
  it('trims the words and leaves out the chip and cursor when unset', () => {
    expect(toFinderQuery({ ...DEFAULT_FINDER_FILTERS, q: '  oak  ' })).toEqual({
      q: 'oak',
      license: 'all',
      maxTriangles: 30_000,
      pbr: false,
    });
  });

  it('carries the chip, the options and the cursor', () => {
    const q = toFinderQuery(
      { q: 'x', filter: 'beds', license: 'cc0', maxTriangles: 5000, pbr: true },
      'next-1',
    );
    expect(q).toEqual({
      q: 'x',
      filter: 'beds',
      license: 'cc0',
      maxTriangles: 5000,
      pbr: true,
      cursor: 'next-1',
    });
  });
});

describe('finderSearchParams', () => {
  it('always asks the home scope with the licence and the triangle limit', () => {
    const p = finderSearchParams(toFinderQuery({ ...DEFAULT_FINDER_FILTERS, filter: 'lamps' }));
    expect(p.get('scope')).toBe('home');
    expect(p.get('filter')).toBe('lamps');
    expect(p.get('lic')).toBe('all');
    expect(p.get('maxTris')).toBe('30000');
    expect(p.has('q')).toBe(false);
    expect(p.has('pbr')).toBe(false);
    expect(p.has('cursor')).toBe(false);
  });

  it('sends the words, PBR and the cursor when set', () => {
    const p = finderSearchParams(
      toFinderQuery({ ...DEFAULT_FINDER_FILTERS, q: 'oak table', pbr: true }, 'c2'),
    );
    expect(p.get('q')).toBe('oak table');
    expect(p.get('pbr')).toBe('1');
    expect(p.get('cursor')).toBe('c2');
  });

  it('round trips through the server parser', () => {
    const query = toFinderQuery(
      { q: 'oak', filter: 'tables', license: 'cc0-by', maxTriangles: 10_000, pbr: true },
      'c3',
    );
    expect(parseFinderQuery(finderSearchParams(query))).toEqual(query);
  });
});

describe('mergeHits', () => {
  it('appends a page and lists a model that moved between pages once', () => {
    const a = makeHit({ uid: '1'.repeat(32) });
    const b = makeHit({ uid: '2'.repeat(32) });
    const c = makeHit({ uid: '3'.repeat(32) });
    expect(mergeHits([a, b], [b, c]).map((h) => h.uid)).toEqual([a.uid, b.uid, c.uid]);
  });
});
