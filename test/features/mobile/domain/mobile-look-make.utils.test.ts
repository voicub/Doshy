import { describe, expect, test, vi } from 'vitest';
import { LOOK_PRESET_IDS, cleanLook } from '@/features/mobile/domain/mobile-look.model';
import { contrastOk, contrastReport } from '@/features/mobile/domain/mobile-look-contrast.utils';
import {
  cardLookProps,
  lookAttrs,
  lookCssVars,
} from '@/features/mobile/domain/mobile-look-css.utils';
import {
  fixLookContrast,
  mixLooks,
  randomLook,
} from '@/features/mobile/domain/mobile-look-make.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';

describe('randomLook (Surprise me)', () => {
  test('is deterministic, clean, and always readable in every scheme', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const look = randomLook(seed);
      expect(look).toEqual(randomLook(seed));
      expect(cleanLook(look)).toEqual(look);
      for (const light of [null, true, false]) {
        const failed = contrastReport(resolveLook(look, light)).filter((c) => !c.ok);
        expect(failed, `seed ${seed} light=${String(light)}`).toEqual([]);
      }
    }
  });

  test('different seeds look different', () => {
    expect(new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(randomLook(i)))).size).toBe(
      20,
    );
  });
});

describe('mixLooks', () => {
  test('every pair of presets mixes into a readable, clean look', () => {
    for (const a of LOOK_PRESET_IDS)
      for (const b of LOOK_PRESET_IDS) {
        const mixed = mixLooks({ preset: a }, { preset: b }, 0.5);
        expect(cleanLook(mixed)).toEqual(mixed);
        expect(contrastOk(resolveLook(mixed, null)), `${a}+${b}`).toBe(true);
      }
  });

  test('t = 0 and t = 1 keep the colours of each side', () => {
    const a = resolveLook({ preset: 'aurora' }).palette.bg1;
    expect(
      resolveLook(mixLooks({ preset: 'aurora' }, { preset: 'paper-light' }, 0)).palette.bg1,
    ).toBe(a);
    expect(
      resolveLook(mixLooks({ preset: 'aurora' }, { preset: 'paper-light' }, 1)).palette.bg1,
    ).toBe(resolveLook({ preset: 'paper-light' }).palette.bg1);
  });
});

describe('fixLookContrast', () => {
  test('repairs bad text and leaves a good look untouched', () => {
    const bad = { preset: 'aurora', palette: { text: '#404040', accent: '#101030' } } as const;
    expect(contrastOk(resolveLook(bad))).toBe(false);
    expect(contrastOk(resolveLook(fixLookContrast(bad)))).toBe(true);
    const good = { preset: 'aurora' } as const;
    expect(fixLookContrast(good)).toBe(good);
  });
});

describe('css variables', () => {
  const vars = lookCssVars(resolveLook({ preset: 'aurora' }));

  test('colours come as hex and as channel triples', () => {
    expect(vars['--ml-accent']).toBe('#5eead4');
    expect(vars['--ml-accent-rgb']).toBe('94 234 212');
    expect(vars['--ml-veil-rgb']).toBe('255 255 255');
  });

  test('is stable for the same look (no clock, no randomness)', () => {
    expect(lookCssVars(resolveLook({ preset: 'aurora' }))).toEqual(vars);
    expect(Object.keys(vars).every((k) => k.startsWith('--ml-'))).toBe(true);
    expect(Object.values(vars).every((v) => !/[;{}]/.test(v))).toBe(true);
  });

  test('Eco keeps the look but stops the motion, blur and grain', () => {
    const eco = resolveLook({ preset: 'aurora' }, null, 'eco');
    const v = lookCssVars(eco);
    expect([v['--ml-bg-dur'], v['--ml-card-blur'], v['--ml-grain']]).toEqual(['0s', '0px', '0']);
    expect(lookAttrs(eco)['data-ml-lite']).toBe('1');
    expect(lookAttrs(resolveLook({ preset: 'aurora' }, null, 'ultra'))['data-ml-lite']).toBe('0');
  });

  test('classic points at the app theme', () => {
    const v = lookCssVars(resolveLook({ preset: 'classic' }));
    expect(v['--ml-accent-rgb']).toBe('var(--accent-rgb)');
    expect(lookAttrs(resolveLook({ preset: 'classic' }))['data-ml-theme']).toBe('1');
  });

  test('a photo background only counts when a photo is set', () => {
    const no = resolveLook({ preset: 'aurora', background: { kind: 'photo' } });
    expect(no.background.kind).toBe('gradient');
    const yes = lookCssVars(
      resolveLook({ preset: 'aurora', background: { kind: 'photo' }, photo: { id: 'abc' } }),
    );
    expect(yes['--ml-photo']).toBe('url("/api/db/resources/abc")');
  });

  test('inside Home Assistant ingress the photo address carries the prefix (CSS resolves it, no script can)', () => {
    vi.stubGlobal('window', { __DOSHY_BASE__: '/api/hassio_ingress/tok' });
    const look = resolveLook({
      preset: 'aurora',
      background: { kind: 'photo' },
      photo: { id: 'abc' },
    });
    expect(lookCssVars(look)['--ml-photo']).toBe(
      'url("/api/hassio_ingress/tok/api/db/resources/abc")',
    );
  });

  test('legacy style: a changed radius counts, an explicit look radius wins; pill and cut corners', () => {
    const style = { radius: 8, glass: false, glow: 0 as const };
    expect(resolveLook({ preset: 'aurora' }, null, 'high', style).shape.radius).toBe(8);
    expect(
      resolveLook({ preset: 'aurora', shape: { radius: 0 } }, null, 'high', style).shape.radius,
    ).toBe(0);
    expect(
      lookCssVars(resolveLook({ preset: 'aurora', shape: { corners: 'pill' } }))['--ml-radius'],
    ).toBe('40px');
    const cut = lookCssVars(
      resolveLook({ preset: 'aurora', shape: { corners: 'cut', radius: 14 } }),
    );
    expect([cut['--ml-radius'], cut['--ml-cut']]).toEqual(['0px', '14px']);
  });

  test('a card override changes its own variables, and its accent is made readable', () => {
    const look = resolveLook({ preset: 'aurora' });
    expect(cardLookProps(look, undefined)).toEqual({ vars: {}, attrs: {} });
    const { vars: v, attrs } = cardLookProps(look, { style: 'neon', glow: 80, accent: '#101030' });
    expect(attrs['data-ml-card']).toBe('neon');
    expect(v['--ml-glow']).toBe('0.8');
    expect(v['--ml-accent']).not.toBe('#101030');
  });
});
