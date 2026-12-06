import { describe, expect, it } from 'vitest';
import { PlanMessage, planErrorText } from '@/features/plans/application/plan-error.utils';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';

describe('planErrorText', () => {
  it('keeps the words of an ApiError or NetError', () => {
    expect(planErrorText(new ApiError(400, 'bad', 'That name is taken.'))).toBe(
      'That name is taken.',
    );
    expect(planErrorText(new NetError('The server cannot be reached.'))).toBe(
      'The server cannot be reached.',
    );
  });
  it('keeps a PlanMessage', () => {
    expect(planErrorText(new PlanMessage('This plan has no drawing yet.'))).toBe(
      'This plan has no drawing yet.',
    );
  });
  it('hides any other error text', () => {
    expect(planErrorText(new TypeError('x is undefined'))).toBe(
      'Something went wrong. Please try again.',
    );
    expect(planErrorText('boom', 'Try later.')).toBe('Try later.');
  });
});
