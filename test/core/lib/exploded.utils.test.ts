import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AMOUNT,
  clampAmount,
  cleanExploded,
  effectiveMode,
  parseExplodedParam,
} from '@/core/lib/exploded.utils';

describe('clampAmount', () => {
  it('keeps numbers from 0 to 1 and clamps the rest', () => {
    expect(clampAmount(0.4)).toBe(0.4);
    expect(clampAmount(7)).toBe(1);
    expect(clampAmount(-2)).toBe(0);
  });

  it('reads numeric strings and turns anything else into 0', () => {
    expect(clampAmount('0.25')).toBe(0.25);
    expect(clampAmount('wide')).toBe(0);
    expect(clampAmount(null)).toBe(0);
    expect(clampAmount(Number.NaN)).toBe(0);
  });
});

describe('cleanExploded', () => {
  it('falls back to Levels and the default amount for anything unknown', () => {
    expect(cleanExploded(undefined)).toEqual({ mode: 'levels', last: DEFAULT_AMOUNT });
    expect(cleanExploded({ mode: 'stairs', last: 'x' })).toEqual({
      mode: 'levels',
      last: DEFAULT_AMOUNT,
    });
  });

  it('keeps a valid mode and the remembered amount, never 0', () => {
    expect(cleanExploded({ mode: 'layers', last: 0.9 })).toEqual({ mode: 'layers', last: 0.9 });
    expect(cleanExploded({ mode: 'layers', last: 0 }).last).toBe(DEFAULT_AMOUNT);
  });
});

describe('effectiveMode', () => {
  it('shows Layers for a plan with one storey whatever was chosen', () => {
    expect(effectiveMode('levels', 1)).toBe('layers');
    expect(effectiveMode('levels', 3)).toBe('levels');
    expect(effectiveMode('layers', 3)).toBe('layers');
  });
});

describe('parseExplodedParam', () => {
  it('reads on, off and an amount', () => {
    expect(parseExplodedParam(null)).toBe(0);
    expect(parseExplodedParam('0')).toBe(0);
    expect(parseExplodedParam('off')).toBe(0);
    expect(parseExplodedParam('1')).toBe(DEFAULT_AMOUNT);
    expect(parseExplodedParam('true', 0.8)).toBe(0.8);
    expect(parseExplodedParam('0.35')).toBe(0.35);
    expect(parseExplodedParam('1.0')).toBe(1);
  });
});
