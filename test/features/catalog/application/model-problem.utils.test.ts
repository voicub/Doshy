import { describe, expect, it } from 'vitest';
import { keepProblem, piecesFileProblem } from '@/features/catalog/application/model-problem.utils';
import { PiecesFileError } from '@/features/plans/application/plan-file.service';

describe('piecesFileProblem', () => {
  it('keeps our own sentence and hides parser text', () => {
    expect(piecesFileProblem(new PiecesFileError('This file has no custom pieces in it.'))).toBe(
      'This file has no custom pieces in it.',
    );
    expect(piecesFileProblem(new SyntaxError('Unexpected token < in JSON'))).toBe(
      'This file is not a Doshy plan or pieces file.',
    );
    expect(piecesFileProblem(new TypeError('x'))).toBe('This file could not be imported.');
  });
});

describe('keepProblem', () => {
  it('uses the store sentence, else a plain one', () => {
    expect(keepProblem(new Error('The server cannot be reached.'))).toBe(
      'The server cannot be reached.',
    );
    expect(keepProblem('boom')).toBe('The model could not be kept.');
  });
});
