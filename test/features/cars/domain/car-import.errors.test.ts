import { describe, expect, it } from 'vitest';
import { FinderError } from '@/features/cars/domain/car-import.errors';

describe('FinderError', () => {
  it('keeps the plain sentence apart from the raw detail', () => {
    const e = new FinderError(
      'invalid_model',
      'That model could not be read.',
      undefined,
      'bad glb',
    );
    expect(e.message).toBe('That model could not be read.');
    expect(e.detail).toBe('bad glb');
    expect(new FinderError('upstream', 'Try later.').detail).toBeUndefined();
  });
});
