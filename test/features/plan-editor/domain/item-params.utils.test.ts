import { describe, expect, it } from 'vitest';
import { withParams } from '@/features/plan-editor/domain/item-params.utils';

describe('withParams', () => {
  it('adds and overrides keys without touching the original', () => {
    const before = { a: 1, b: 2 };
    expect(withParams(before, { b: 3, c: 4 })).toEqual({ a: 1, b: 3, c: 4 });
    expect(before).toEqual({ a: 1, b: 2 });
  });

  it('removes a key set to undefined', () => {
    expect(withParams({ a: 1, b: 2 }, { a: undefined })).toEqual({ b: 2 });
  });

  it('gives undefined when nothing is left', () => {
    expect(withParams({ a: 1 }, { a: undefined })).toBeUndefined();
    expect(withParams(undefined, {})).toBeUndefined();
  });

  it('starts from nothing', () => {
    expect(withParams(undefined, { a: 1 })).toEqual({ a: 1 });
  });
});
