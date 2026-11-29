import { describe, expect, it } from 'vitest';
import {
  applyCardLook,
  overrideCount,
  resetLookPart,
  setCardLook,
  setLookPart,
  withPreset,
} from '@/features/mobile/domain/mobile-look-edit.utils';
import { lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
import type { MobileLook } from '@/features/mobile/domain/mobile-look.model';

describe('setLookPart', () => {
  it('starts from the default preset when there is no look and stores only what changed', () => {
    const next = setLookPart(undefined, 'palette', { accent: '#ff0000' });
    expect(next).toEqual({ preset: 'aurora', palette: { accent: '#ff0000' } });
  });

  it('drops a value that equals the preset own value and removes an emptied section', () => {
    const base = lookPreset('aurora').spec.card;
    const changed = setLookPart({ preset: 'aurora' }, 'card', { blur: base.blur + 1 });
    expect(changed.card).toEqual({ blur: base.blur + 1 });
    const back = setLookPart(changed, 'card', { blur: base.blur });
    expect(back).toEqual({ preset: 'aurora' });
  });

  it('keeps the other fields of the section and the other sections', () => {
    const a = setLookPart({ preset: 'cyber-neon' }, 'fx', { glow: 5 });
    const b = setLookPart(a, 'fx', { grain: 77 });
    const c = setLookPart(b, 'nav', { labels: false });
    expect(c.fx).toEqual({ glow: 5, grain: 77 });
    expect(c.nav).toEqual({ labels: false });
    expect(c.preset).toBe('cyber-neon');
  });

  it('does not mutate its input', () => {
    const input: MobileLook = { preset: 'aurora', fx: { glow: 3 } };
    const copy = structuredClone(input);
    setLookPart(input, 'fx', { glow: 9 });
    expect(input).toEqual(copy);
  });
});

describe('withPreset, resetLookPart, overrideCount', () => {
  it('a new preset drops every override but keeps the uploaded photo', () => {
    const look: MobileLook = { preset: 'aurora', card: { blur: 3 }, photo: { id: 'mbg-abc' } };
    expect(withPreset(look, 'synthwave')).toEqual({
      preset: 'synthwave',
      photo: { id: 'mbg-abc' },
    });
    expect(withPreset(undefined, 'classic')).toEqual({ preset: 'classic' });
  });

  it('resets one section only', () => {
    const look: MobileLook = { preset: 'aurora', card: { blur: 3 }, fx: { glow: 1 } };
    expect(resetLookPart(look, 'card')).toEqual({ preset: 'aurora', fx: { glow: 1 } });
    expect(resetLookPart(undefined, 'card')).toEqual({ preset: 'aurora' });
  });

  it('counts the changed settings', () => {
    expect(overrideCount(undefined)).toBe(0);
    expect(overrideCount({ preset: 'aurora' })).toBe(0);
    expect(overrideCount({ preset: 'aurora', card: { blur: 3, tint: 4 }, fx: { glow: 1 } })).toBe(
      3,
    );
  });
});

describe('card looks', () => {
  it('sets and removes keys, and returns undefined when nothing is left', () => {
    const one = setCardLook(undefined, { style: 'neon', tint: 30 });
    expect(one).toEqual({ style: 'neon', tint: 30 });
    expect(setCardLook(one, { tint: undefined })).toEqual({ style: 'neon' });
    expect(setCardLook({ style: 'neon' }, { style: undefined })).toBeUndefined();
  });

  it('cleans a bad value instead of storing it', () => {
    expect(setCardLook(undefined, { accent: 'red', glow: 999 })).toEqual({ glow: 100 });
  });

  it('applies one look to every card of a list, or clears it', () => {
    const cards = [{ id: 'a' }, { id: 'b', look: { style: 'solid' as const } }];
    const all = applyCardLook(cards, { style: 'neon' });
    expect(all.map((c) => (c as { look?: unknown }).look)).toEqual([
      { style: 'neon' },
      { style: 'neon' },
    ]);
    const none = applyCardLook(all, undefined);
    expect(none).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(cards[1].look).toEqual({ style: 'solid' });
  });
});
