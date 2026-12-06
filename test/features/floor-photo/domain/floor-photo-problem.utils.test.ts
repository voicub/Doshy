import { describe, expect, it } from 'vitest';
import { pictureProblemText } from '@/features/floor-photo/domain/floor-photo-problem.utils';

describe('pictureProblemText', () => {
  it('keeps a sentence written for people', () => {
    expect(pictureProblemText(new Error('This picture is too big.'))).toBe(
      'This picture is too big.',
    );
  });
  it('hides the browser own errors', () => {
    expect(pictureProblemText(new TypeError('x is null'))).toMatch(/could not be opened/);
    expect(pictureProblemText(new DOMException('Source is detached'), 'Nope.')).toBe('Nope.');
    expect(pictureProblemText('raw string', 'Nope.')).toBe('Nope.');
  });
});
