import { describe, expect, it } from 'vitest';
import {
  barFitOf,
  barPinCount,
  cleanPins,
  DEFAULT_PINS,
  MAX_PINS,
  togglePin,
} from '@/features/tools/application/tool-pins.utils';

describe('defaults', () => {
  it('pin Scenes, Climate and Energy on a compact screen and add Statistics on the desktop', () => {
    expect(DEFAULT_PINS.compact).toEqual(['scenes', 'climate', 'energy']);
    expect(DEFAULT_PINS.regular).toEqual(['scenes', 'climate', 'energy', 'stats']);
  });
});

describe('barPinCount', () => {
  it('fits six on the desktop, five at 1024x600, four on a 7 inch landscape panel and none on a phone', () => {
    expect(barPinCount(barFitOf('regular', false))).toBe(6);
    expect(barPinCount(barFitOf('small', false))).toBe(5);
    expect(barPinCount(barFitOf('tiny', false))).toBe(4);
    expect(barPinCount(barFitOf('tiny', true))).toBe(0);
  });
});

describe('cleanPins', () => {
  it('keeps text only, once each, at most the limit', () => {
    expect(cleanPins(['a', 'a', 3, 'b', null])).toEqual(['a', 'b']);
    expect(cleanPins(Array.from({ length: 9 }, (_, i) => `t${i}`))).toHaveLength(MAX_PINS);
  });

  it('gives null for anything that is not a list, so the defaults apply', () => {
    expect(cleanPins(undefined)).toBeNull();
    expect(cleanPins('scenes')).toBeNull();
    expect(cleanPins({})).toBeNull();
  });

  it('keeps an empty list: the person unpinned everything', () => {
    expect(cleanPins([])).toEqual([]);
  });
});

describe('togglePin', () => {
  it('adds at the end and removes', () => {
    expect(togglePin(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePin(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('does not add past the limit and does not change the list it was given', () => {
    const full = Array.from({ length: MAX_PINS }, (_, i) => `t${i}`);
    const out = togglePin(full, 'extra');
    expect(out).toEqual(full);
    expect(out).not.toBe(full);
  });
});
