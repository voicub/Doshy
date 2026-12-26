import { describe, expect, it } from 'vitest';
import {
  cardBlock,
  chipState,
  creditsInView,
  keyHelpSources,
  mergeReports,
  pbrApplies,
  sizeLabel,
  sourceNotes,
  trianglesLabel,
} from '@/features/models/domain/model-finder-source.utils';
import type { SourceReport, SourceStatus } from '@/features/models/domain/model-source.model';

const status: SourceStatus[] = [
  { id: 'sketchfab', ready: false },
  { id: 'polypizza', ready: true },
];
const report = (over: Partial<SourceReport> & Pick<SourceReport, 'id'>): SourceReport => ({
  count: 0,
  hidden: 0,
  more: false,
  ...over,
});

describe('chipState', () => {
  it('marks a keyed library without its key, and nothing else', () => {
    expect(chipState('sketchfab', status)).toBe('needs-key');
    expect(chipState('polypizza', status)).toBe('ready');
    expect(chipState('polypizza', [])).toBe('needs-key');
    expect(chipState('polyhaven', [])).toBe('ready');
    expect(chipState('all', status)).toBe('ready');
    expect(chipState('url', status)).toBe('ready');
    expect(chipState('file', status)).toBe('ready');
    expect(chipState('file', [])).toBe('ready');
  });

  it('blocks nothing before the server has answered', () => {
    expect(chipState('sketchfab', null)).toBe('ready');
    expect(chipState('file', null)).toBe('ready');
  });
});

describe('pbrApplies', () => {
  it('only while Sketchfab can be in view', () => {
    expect(pbrApplies('all')).toBe(true);
    expect(pbrApplies('sketchfab')).toBe(true);
    expect(pbrApplies('polyhaven')).toBe(false);
  });
});

describe('creditsInView', () => {
  it('says nothing about Sketchfab in a merged view without a Sketchfab hit', () => {
    const ids = creditsInView('all', [{ source: 'polyhaven' }]).map((c) => c.id);
    expect(ids).toEqual(['polyhaven']);
  });

  it('shows the chosen library even without hits, and each library with a hit once', () => {
    expect(creditsInView('sketchfab', []).map((c) => c.id)).toEqual(['sketchfab']);
    const ids = creditsInView('all', [
      { source: 'nasa' },
      { source: 'sketchfab' },
      { source: 'nasa' },
    ]);
    expect(ids.map((c) => c.id)).toEqual(['sketchfab', 'nasa']);
    expect(ids[0].text).toBe('Downloadable models are provided by Sketchfab');
  });
});

describe('sourceNotes', () => {
  it('says which library needs a key, which did not answer, and how many results are hidden', () => {
    const notes = sourceNotes(
      [
        report({ id: 'polypizza', error: { code: 'needs_key', message: 'x' } }),
        report({ id: 'khronos', error: { code: 'upstream', message: 'x' }, hidden: 2 }),
        report({ id: 'polyhaven', hidden: 10 }),
      ],
      status,
    );
    expect(notes).toEqual([
      'Poly Pizza needs a key',
      'Khronos samples did not answer',
      '12 results hidden: format not supported',
    ]);
  });

  it('uses the singular for one result and says a Sketchfab refusal needs a token', () => {
    expect(
      sourceNotes(
        [report({ id: 'sketchfab', hidden: 1, error: { code: 'needs_token', message: 'x' } })],
        null,
      ),
    ).toEqual(['Sketchfab needs a token', '1 result hidden: format not supported']);
  });

  it('is empty when all went well', () => {
    expect(sourceNotes([report({ id: 'nasa', count: 3 })], status)).toEqual([]);
  });
});

describe('cardBlock', () => {
  it('blocks a Sketchfab hit without a token and a keyed library without a key', () => {
    expect(cardBlock({ source: 'sketchfab' }, status)).toBe(
      'Needs a Sketchfab token (see the steps above)',
    );
    expect(cardBlock({ source: 'polypizza' }, [])).toBe('Needs a key');
    expect(cardBlock({ source: 'polypizza' }, status)).toBeNull();
    expect(cardBlock({ source: 'polyhaven' }, status)).toBeNull();
    expect(cardBlock({ source: 'sketchfab' }, null)).toBeNull();
  });
});

describe('keyHelpSources', () => {
  it('lists the keyed libraries in view that lack a key', () => {
    expect(keyHelpSources('sketchfab', [], status)).toEqual(['sketchfab']);
    expect(keyHelpSources('all', [], status)).toEqual([]);
    expect(keyHelpSources('all', [{ source: 'sketchfab' }], status)).toEqual(['sketchfab']);
    expect(keyHelpSources('polypizza', [], status)).toEqual([]);
    // hits left over from another library never bring a panel when one library is chosen
    expect(keyHelpSources('nasa', [{ source: 'sketchfab' }], status)).toEqual([]);
  });
});

describe('mergeReports', () => {
  it('adds counts, keeps an error and takes the latest "more"', () => {
    const a = [
      report({
        id: 'nasa',
        count: 2,
        hidden: 1,
        more: true,
        error: { code: 'upstream', message: 'x' },
      }),
    ];
    const b = [report({ id: 'nasa', count: 3, hidden: 1 }), report({ id: 'khronos', count: 1 })];
    expect(mergeReports(a, b)).toEqual([
      { id: 'nasa', count: 5, hidden: 2, more: false, error: { code: 'upstream', message: 'x' } },
      { id: 'khronos', count: 1, hidden: 0, more: false },
    ]);
  });
});

describe('labels', () => {
  it('says triangles unknown and the size in centimetres', () => {
    expect(trianglesLabel(null)).toBe('triangles unknown');
    expect(trianglesLabel(8000)).toBe('8k triangles');
    expect(sizeLabel([1.2, 0.6, 0.8])).toBe('120 x 60 x 80 cm');
  });
});

describe('sourceNotes heavy results', () => {
  it('says how many results are over the triangle limit', () => {
    const r = [report({ id: 'smithsonian', count: 0, hidden: 0, more: false, heavy: 3 })];
    expect(sourceNotes(r, status)).toEqual([
      '3 results are over the triangle limit: raise Size to see them',
    ]);
    expect(sourceNotes([{ ...r[0], heavy: 1 }], status)).toEqual([
      '1 result is over the triangle limit: raise Size to see it',
    ]);
  });
});
