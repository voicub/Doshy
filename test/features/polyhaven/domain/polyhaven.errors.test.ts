import { describe, expect, it } from 'vitest';
import { PhRequestError, phProblem } from '@/features/polyhaven/domain/polyhaven.errors';

describe('phProblem', () => {
  it('shows the sentence of a Poly Haven request error and no details', () => {
    expect(phProblem(new PhRequestError('Poly Haven is not answering.', true))).toEqual({
      text: 'Poly Haven is not answering.',
      detail: null,
    });
  });

  it('keeps any other message out of the sentence and in the details', () => {
    expect(phProblem(new TypeError('Failed to fetch'), 'Try later.')).toEqual({
      text: 'Try later.',
      detail: 'Failed to fetch',
    });
    expect(phProblem('boom').detail).toBe('boom');
  });
});
