import { describe, expect, it } from 'vitest';
import { SKIN_LOOKS } from '@/features/models/domain/model-skin-looks.utils';
import type { SkinResource } from '@/features/models/domain/skin-library.service.interface';
import {
  filterEntries,
  groupEntries,
  isSkinImage,
  libraryEntries,
} from '@/features/models/domain/skin-library.utils';

const hex = (c: string) => c.repeat(24);
const res = (
  kind: SkinResource['kind'],
  prefix: string,
  c: string,
  name: string,
  createdAt: number,
): SkinResource => ({
  id: `${prefix}-${hex(c)}`,
  kind,
  name,
  createdAt,
  url: `/api/db/resources/${prefix}-${hex(c)}`,
});

const RESOURCES: SkinResource[] = [
  res('image', 'skin', 'a', 'Oak veneer', Date.UTC(2026, 0, 5)),
  res('material', 'mat', 'b', 'Brown Leather', 100),
  res('floor-photo', 'floor', 'c', 'Floor photo', Date.UTC(2026, 1, 2)),
  res('material', 'mat', 'd', 'Rough Concrete', 300),
  res('image', 'skin', 'e', 'Newer upload', Date.UTC(2026, 2, 9)),
  { id: 'not-an-id', kind: 'material', name: 'Bad', createdAt: 1, url: '/x' },
];

describe('libraryEntries', () => {
  const entries = libraryEntries(RESOURCES);

  it('orders materials, floor photos, uploads, then the looks', () => {
    expect(entries.map((e) => e.group)).toEqual([
      'mat',
      'mat',
      'photo',
      'img',
      'img',
      ...SKIN_LOOKS.map(() => 'look'),
    ]);
  });

  it('puts the newest first inside a group', () => {
    expect(entries.filter((e) => e.group === 'mat').map((e) => e.name)).toEqual([
      'Rough Concrete',
      'Brown Leather',
    ]);
    expect(entries.filter((e) => e.group === 'img').map((e) => e.id)).toEqual([
      `skin-${hex('e')}`,
      `skin-${hex('a')}`,
    ]);
  });

  it('skips a resource whose id is not a valid skin reference', () => {
    expect(entries.some((e) => e.name === 'Bad')).toBe(false);
  });

  it('builds the reference a skin stores', () => {
    expect(entries.find((e) => e.group === 'mat')?.ref).toBe(`mat:mat-${hex('d')}`);
    expect(entries.find((e) => e.group === 'photo')?.ref).toBe(`photo:floor-${hex('c')}`);
    expect(entries.find((e) => e.group === 'look')?.ref).toBe(`look:${SKIN_LOOKS[0].id}`);
  });

  it('shows a picture for photos and uploads, and draws materials and looks itself', () => {
    expect(entries.find((e) => e.group === 'photo')?.url).toBeTruthy();
    expect(entries.find((e) => e.group === 'img')?.url).toBeTruthy();
    expect(entries.find((e) => e.group === 'mat')?.url).toBeUndefined();
    expect(entries.find((e) => e.group === 'look')?.url).toBeUndefined();
  });

  it('adds the day to a photo or upload name so two of them can be told apart', () => {
    expect(entries.find((e) => e.id === `floor-${hex('c')}`)?.name).toBe('Floor photo 2026-02-02');
    expect(entries.find((e) => e.id === `skin-${hex('a')}`)?.name).toBe('Oak veneer 2026-01-05');
    expect(entries.find((e) => e.id === `mat-${hex('b')}`)?.name).toBe('Brown Leather');
  });

  it('still offers the looks with nothing stored', () => {
    expect(libraryEntries([]).map((e) => e.id)).toEqual(SKIN_LOOKS.map((l) => l.id));
  });
});

describe('filterEntries', () => {
  const entries = libraryEntries(RESOURCES);

  it('returns everything for an empty or blank search', () => {
    expect(filterEntries(entries, '')).toHaveLength(entries.length);
    expect(filterEntries(entries, '   ')).toHaveLength(entries.length);
  });

  it('matches names without caring about case', () => {
    expect(filterEntries(entries, 'LEATHER').map((e) => e.name)).toContain('Brown Leather');
  });

  it('needs every word, in any order', () => {
    expect(filterEntries(entries, 'leather brown').map((e) => e.name)).toEqual(['Brown Leather']);
    expect(filterEntries(entries, 'leather oak')).toEqual([]);
  });

  it('matches the group name too', () => {
    const found = filterEntries(entries, 'floor photos');
    expect(found.every((e) => e.group === 'photo')).toBe(true);
    expect(found).toHaveLength(1);
  });
});

describe('groupEntries', () => {
  it('splits by group in picker order and leaves empty groups out', () => {
    const groups = groupEntries(filterEntries(libraryEntries(RESOURCES), 'wood'));
    expect(groups.map((g) => g.id)).toEqual(['look']);
    const all = groupEntries(libraryEntries(RESOURCES));
    expect(all.map((g) => g.id)).toEqual(['mat', 'photo', 'img', 'look']);
  });
});

describe('isSkinImage', () => {
  it('is true only for meta that says use "skin"', () => {
    expect(isSkinImage({ use: 'skin' })).toBe(true);
    expect(isSkinImage({ use: 'trace' })).toBe(false);
    expect(isSkinImage(null)).toBe(false);
    expect(isSkinImage('skin')).toBe(false);
  });
});
