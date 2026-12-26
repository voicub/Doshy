import { describe, expect, it } from 'vitest';
import { rankMerged, relevance } from '@/features/models/domain/model-source-rank.utils';
import { allowedHits } from '@/features/models/domain/model-source-find.utils';
import type { FinderQuery } from '@/features/models/domain/model-finder.model';
import type { ModelHit, ModelSourceId } from '@/features/models/domain/model-source.model';

const hit = (source: ModelSourceId, name: string, over: Partial<ModelHit> = {}): ModelHit => ({
  source,
  uid: `${source}-${name}`,
  name,
  author: 'A',
  authorUrl: '',
  license: { slug: 'cc0', label: 'CC0 1.0' },
  faces: 5000,
  glbBytes: null,
  thumb: '',
  url: 'https://example.com',
  tags: [],
  likes: null,
  views: null,
  published: '',
  textures: null,
  textureMax: null,
  ...over,
});

describe('relevance', () => {
  it('ranks exact word, prefix, part of a word, tag, nothing', () => {
    const r = (name: string, tags: string[] = []) => relevance({ name, tags }, 'chair');
    expect(r('Arm Chair 01')).toBeGreaterThan(r('Chairman statue'));
    expect(r('Chairman statue')).toBeGreaterThan(r('Armchair'));
    expect(r('Armchair')).toBeGreaterThan(r('Seat', ['chair']));
    expect(r('Seat', ['chair'])).toBeGreaterThan(r('Sofa 02'));
    expect(r('Sofa 02')).toBe(0);
  });

  it('treats a plural as the same word and is zero without typed words', () => {
    expect(relevance({ name: 'Dining chair', tags: [] }, 'chairs')).toBe(4);
    expect(relevance({ name: 'Dining chair', tags: [] }, '')).toBe(0);
  });
});

describe('rankMerged', () => {
  it('puts a chair before a better scored sofa for "chair"', () => {
    const out = rankMerged(
      [hit('polyhaven', 'Sofa 02', { likes: 900 }), hit('khronos', 'Plain chair', { likes: 1 })],
      'chair',
    );
    expect(out.map((h) => h.name)).toEqual(['Plain chair', 'Sofa 02']);
  });

  it('keeps score order inside a relevance band and takes libraries in turns', () => {
    const many = ['a', 'b', 'c', 'd'].map((n) => hit('polyhaven', `Chair ${n}`, { likes: 500 }));
    const out = rankMerged(
      [...many, hit('smithsonian', 'Side Chair', { faces: 150_000 })],
      'chair',
    );
    expect(
      out
        .map((h) => h.source)
        .slice(0, 2)
        .sort(),
    ).toEqual(['polyhaven', 'smithsonian']);
    expect(out).toHaveLength(5);
    expect(out.every((h) => typeof h.score === 'number')).toBe(true);
  });

  it('with no typed words only the score and the turns decide', () => {
    const out = rankMerged(
      [hit('khronos', 'A', { likes: 5 }), hit('khronos', 'B', { likes: 900 }), hit('nasa', 'C')],
      '',
    );
    expect(out).toHaveLength(3);
    expect(out[0].source).not.toBe(out[1].source);
  });
});

describe('allowedHits and the Smithsonian size', () => {
  const q = { license: 'all', maxTriangles: 30_000 } as FinderQuery;
  it('keeps a big Smithsonian model with a large mark but drops other heavy hits', () => {
    const out = allowedHits(
      [
        hit('smithsonian', 'Chair', { faces: 150_000 }),
        hit('polyhaven', 'Heavy', { faces: 150_000 }),
        hit('polyhaven', 'Small'),
      ],
      q,
    );
    expect(out.map((h) => h.name)).toEqual(['Chair', 'Small']);
    expect(out[0].large).toBe(true);
    expect(out[1].large).toBeUndefined();
  });
});
