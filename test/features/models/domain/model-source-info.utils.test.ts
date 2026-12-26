import { describe, expect, it } from 'vitest';
import {
  isModelSourceId,
  isSearchChoice,
  sourceInfo,
} from '@/features/models/domain/model-source-info.utils';

describe('sourceInfo', () => {
  it('has a From my computer entry that needs no key and no credit line', () => {
    const info = sourceInfo('file');

    expect(info).toMatchObject({
      id: 'file',
      label: 'From my computer',
      needsKey: false,
      credit: null,
    });
  });

  it('lets the owner say the licence of their own file, including other', () => {
    expect(sourceInfo('file').licenses).toContain('other');
  });
});

describe('isModelSourceId', () => {
  it('knows file as a source of a model', () => {
    expect(isModelSourceId('file')).toBe(true);
  });
});

describe('isSearchChoice', () => {
  it('does not offer file as something to search', () => {
    expect(isSearchChoice('file')).toBe(false);
  });
});
