import { describe, expect, it } from 'vitest';
import { PAPER } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { HALO, INK, MONO } from '@/features/plan-editor/domain/plan-style.utils';

describe('plan style', () => {
  it('outlines labels in the sheet colour so they read over the drawing', () => {
    expect(INK).toBe(PAPER);
    expect(HALO.stroke).toBe(PAPER);
    expect(HALO.paintOrder).toBe('stroke');
  });

  it('sets labels in the mono face with open letter spacing', () => {
    expect(MONO.fontFamily).toContain('monospace');
    expect(MONO.letterSpacing).toBe('0.08em');
  });
});
