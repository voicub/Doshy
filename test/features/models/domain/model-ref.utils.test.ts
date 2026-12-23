import { describe, expect, it } from 'vitest';
import { parseModelRef } from '@/features/models/domain/model-ref.utils';

const ID = '0123456789abcdef0123456789abcdef';

describe('parseModelRef', () => {
  it('reads the id of a model link', () => {
    expect(parseModelRef(`https://sketchfab.com/3d-models/oak-table-${ID}`)).toBe(ID);
  });

  it('reads an embed link and a bare id, upper case folded to lower', () => {
    expect(parseModelRef(`https://sketchfab.com/models/${ID.toUpperCase()}/embed`)).toBe(ID);
    expect(parseModelRef(`  ${ID}  `)).toBe(ID);
  });

  it('is null for search words and for ids of the wrong length', () => {
    expect(parseModelRef('oak dining table')).toBeNull();
    expect(parseModelRef(ID.slice(1))).toBeNull();
    expect(parseModelRef(`${ID}0`)).toBeNull();
    expect(parseModelRef('')).toBeNull();
  });
});
