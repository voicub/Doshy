import { describe, expect, it } from 'vitest';
import {
  SKETCHFAB_CREDIT,
  creditLine,
  creditOf,
  creditsText,
  mergeCredits,
} from '@/features/models/domain/model-credits.utils';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import { attributionLine } from '@/features/models/domain/model-license.utils';

const attribution = (
  n: string,
  name: string,
  over: Partial<ModelAttribution> = {},
): ModelAttribution => ({
  source: 'sketchfab',
  uid: n.repeat(32),
  name,
  author: 'Jane',
  authorUrl: 'https://sketchfab.com/jane',
  license: 'by',
  licenseLabel: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  sourceUrl: `https://sketchfab.com/3d-models/${n}`,
  line: '',
  ...over,
});

describe('model credits', () => {
  it('takes the credit fields of an attribution', () => {
    const c = creditOf(attribution('a', 'Sofa'));
    expect(c).not.toHaveProperty('line');
    expect(c.source).toBe('sketchfab');
    expect(c.uid).toBe('a'.repeat(32));
  });

  it('keeps one credit per uid, ordered by name', () => {
    const list = ['b', 'a', 'b', 'c'].map((u) =>
      creditOf(attribution(u, { a: 'Zed', b: 'Alpha', c: 'Mid' }[u]!)),
    );
    expect(mergeCredits(list).map((c) => c.name)).toEqual(['Alpha', 'Mid', 'Zed']);
  });

  it('writes the same sentence as the attribution line', () => {
    const a = attribution('a', 'Sofa', { license: 'cc0' });
    expect(creditLine(creditOf(a))).toBe(attributionLine(a));
  });

  it('exports nothing without credits, else the Sketchfab line first', () => {
    expect(creditsText([])).toEqual([]);
    const lines = creditsText([
      creditOf(attribution('b', 'Bed')),
      creditOf(attribution('a', 'Armchair')),
      creditOf(attribution('a', 'Armchair')),
    ]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(SKETCHFAB_CREDIT);
    expect(lines[1]).toContain('"Armchair"');
    expect(lines.join('')).not.toMatch(/[\u2013\u2014]/);
  });

  it('writes each library sentence once, only for libraries present, and names the library in the line', () => {
    const pizza = attribution('p', 'Stool', {
      source: 'polypizza',
      uid: 'aB3dE5gH7j',
      sourceUrl: 'https://poly.pizza/m/aB3dE5gH7j',
    });
    const lines = creditsText([
      creditOf(pizza),
      creditOf({ ...pizza, name: 'Table', uid: 'zZ3dE5gH7j' }),
    ]);
    expect(lines[0]).toBe('Models provided by Poly Pizza');
    expect(lines).toHaveLength(3);
    expect(lines.join('\n')).not.toContain(SKETCHFAB_CREDIT);
    expect(lines[1]).toMatch(/Provided by Poly Pizza\.$/);
  });

  it('keeps the same uid of two libraries as two credits', () => {
    const a = attribution('a', 'Sofa');
    expect(mergeCredits([creditOf(a), creditOf({ ...a, source: 'khronos' })])).toHaveLength(2);
  });

  it('names the host of the page for a link, never "From a link"', () => {
    const a = attribution('a', 'Lamp', {
      source: 'url',
      uid: 'https://example.com/lamp.glb',
      sourceUrl: 'https://example.com/lamp',
    });
    expect(creditLine(creditOf(a))).toMatch(/Provided by example\.com\.$/);
    expect(creditsText([creditOf(a)])).toHaveLength(1);
  });

  it('has no "Provided by" in the line of a file from the owner computer', () => {
    const a = attribution('f', 'Oak table', {
      source: 'file',
      uid: 'abcdef0123456789',
      author: '',
      authorUrl: '',
      license: 'other',
      licenseLabel: 'My own file',
      licenseUrl: undefined,
      sourceUrl: '',
    });

    expect(creditLine(creditOf(a))).toBe('"Oak table" is the owner\'s own file.');
  });
});
