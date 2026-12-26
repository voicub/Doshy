import { expect, test } from 'vitest';
import { LOOK_PRESETS, contrastReport, resolveLook } from '@/features/lovelace/domain/look.adapter';
import { cardLook, mergeLooks, perfTier } from '@/features/lovelace/domain/lovelace-look.utils';

const dark = { dark: true, reducedMotion: false };

test('the performance tier: auto follows reduced motion and low power, eco and full are fixed', () => {
  expect(perfTier(undefined, dark)).toBe('high');
  expect(perfTier('auto', { ...dark, reducedMotion: true })).toBe('eco');
  expect(perfTier('auto', { ...dark, lowPower: true })).toBe('medium');
  expect(perfTier('eco', dark)).toBe('eco');
  expect(perfTier('full', { ...dark, reducedMotion: true })).toBe('high');
});

test('a card with no look follows Home Assistant; the css carries the variables a card reads', () => {
  const l = cardLook({}, dark);
  expect(l.preset).toBe('ha');
  for (const v of [
    '--ml-accent',
    '--ml-accent-rgb',
    '--ml-text',
    '--ml-bg1',
    '--ml-radius',
    '--ml-card-a',
    '--ml-glow',
    '--ml-font',
  ])
    expect(l.css).toContain(v);
  expect(l.attrs['data-dc-anim']).toBe('1');
  expect(l.attrs['data-ml-card']).toBe('ha');
  expect(l.attrs['data-look']).toBe('ha');
});

test('Atelier is still there when a card, or the integration default, asks for it', () => {
  const l = cardLook({ look: { preset: 'atelier' } }, dark);
  expect(l.preset).toBe('atelier');
  expect(l.look.preset).toBe('atelier');
  expect(l.attrs['data-ml-card']).toBe('solid');
  expect(cardLook({}, dark, { preset: 'atelier' }).preset).toBe('atelier');
  expect(cardLook({ look: 'atelier' }, dark).preset).toBe('atelier');
  expect(cardLook({ look: 'ha' }, dark, { preset: 'atelier' }).preset).toBe('ha');
});

test('eco and reduced motion switch the animation flag off and blur off', () => {
  expect(cardLook({ performance: 'eco' }, dark).attrs['data-dc-anim']).toBe('0');
  expect(cardLook({}, { dark: true, reducedMotion: true }).attrs['data-dc-anim']).toBe('0');
  expect(cardLook({ performance: 'eco' }, dark).look.card.blur).toBe(0);
});

test('a preset, sparse overrides and bad values', () => {
  const l = cardLook(
    {
      look: {
        preset: 'cyber-neon',
        palette: { accent: '#ff0000' },
        card: { style: 'nope', blur: 999 },
      },
    },
    dark,
  );
  expect(l.look.preset).toBe('cyber-neon');
  expect(l.look.palette.accent).toBe('#ff0000');
  expect(l.look.card.style).toBe('neon'); // the bad style falls back to the preset's own
  expect(l.look.card.blur).toBeLessThanOrEqual(40);
});

test('Follow Home Assistant is the default of a card that sets only a card style, and a global default without a preset', () => {
  expect(cardLook({ look: { card: { style: 'outline' } } }, dark).preset).toBe('ha');
  expect(cardLook({}, dark, { card: { style: 'outline' } }).preset).toBe('ha');
  expect(cardLook({}, dark, { preset: 'aurora' }).look.preset).toBe('aurora');
});

test('light themes adapt the presets that can adapt; forced theme beats Home Assistant', () => {
  const atelier = cardLook({ look: { preset: 'atelier' } }, { dark: false, reducedMotion: false });
  expect(atelier.attrs['data-ml-scheme']).toBe('light');
  expect(cardLook({}, { dark: false, reducedMotion: false }).attrs['data-ml-scheme']).toBe('light');
  expect(
    cardLook({ theme: 'dark' }, { dark: false, reducedMotion: false }).attrs['data-ml-scheme'],
  ).toBe('dark');
  expect(cardLook({ theme: 'light' }, dark).attrs['data-ml-scheme']).toBe('light');
});

test('classic follows the Home Assistant theme tokens, with `r g b` triples it can use', () => {
  const l = cardLook({ look: { preset: 'classic' } }, dark);
  expect(l.css).toContain('--ml-accent:var(--primary-color');
  expect(l.css).toContain('--ml-text:var(--primary-text-color');
  expect(l.css).toMatch(/--ml-text-rgb:\d+ \d+ \d+/);
});

test('the global default look is laid under the card look, section by section', () => {
  const m = mergeLooks(
    { preset: 'cyber-neon', palette: { accent: '#00ff00' }, card: { blur: 5 } },
    { palette: { accent2: '#0000ff' }, card: { border: 3 } },
  );
  expect(m?.preset).toBe('cyber-neon');
  expect(m?.palette).toEqual({ accent: '#00ff00', accent2: '#0000ff' });
  expect(m?.card).toEqual({ blur: 5, border: 3 });
  expect(mergeLooks({ preset: 'cyber-neon' }, { preset: 'brutalist' })?.preset).toBe('brutalist');
  expect(mergeLooks(undefined, undefined)).toBeUndefined();
  expect(mergeLooks({ preset: 'synthwave' }, undefined)?.preset).toBe('synthwave');
  expect(mergeLooks(undefined, { preset: 'synthwave' })?.preset).toBe('synthwave');
  const g = cardLook({ look: { card: { style: 'brutal' } } }, dark, { preset: 'candy-pop' });
  expect(g.look.preset).toBe('candy-pop');
  expect(g.look.card.style).toBe('brutal');
});

test('every preset resolves in both schemes and stays readable on cards (the Look engine contract the cards rely on)', () => {
  for (const p of LOOK_PRESETS)
    for (const light of [true, false]) {
      const r = resolveLook({ preset: p.id }, light, 'high');
      const fails = contrastReport(r).filter(
        (c) => !c.ok && c.id !== 'accent2' && c.id !== 'accent-page',
      );
      expect(fails.map((f) => `${p.id}/${light}/${f.id}`)).toEqual([]);
    }
});
