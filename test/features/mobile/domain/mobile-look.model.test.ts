import { describe, expect, test } from 'vitest';
import {
  LOOK_FIELDS,
  MAX_LOOK_BYTES,
  cleanCardLook,
  cleanHex,
  cleanLook,
  lookFromJson,
  lookToJson,
  type MobileLook,
} from '@/features/mobile/domain/mobile-look.model';
import {
  cleanMobileCard,
  cleanMobileConfig,
  cleanMobileDashboard,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { parseMobilePatch } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { draftOf, diffDraft } from '@/features/mobile/domain/mobile-history.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import { buildTemplate, MOBILE_TEMPLATES } from '@/features/mobile/domain/mobile-templates.utils';
import { makeMobileDashboard } from './mobile-dashboard.fixture';

describe('cleanLook', () => {
  test('anything that is not an object is no look', () => {
    for (const raw of [undefined, null, 'aurora', 4, [], true])
      expect(cleanLook(raw)).toBeUndefined();
  });

  test('an unknown preset is the default, unknown keys are dropped, numbers are clamped', () => {
    const look = cleanLook({
      preset: 'nope',
      evil: 1,
      card: { style: 'glass', blur: 999, border: -4, shadow: 'x', extra: 1 },
      type: { scale: 9, weight: 523 },
      palette: { accent: '#ABC', bg1: 'red', text: '#00ff00' },
      nav: { kind: 'hologram', labels: false },
    });
    expect(look).toEqual({
      preset: 'aurora',
      card: { style: 'glass', blur: 40, border: 0 },
      type: { scale: 1.25, weight: 500 },
      palette: { accent: '#aabbcc', text: '#00ff00' },
      nav: { labels: false },
    });
  });

  test('a photo needs a resource-id shaped value', () => {
    expect(cleanLook({ preset: 'aurora', photo: { id: 'img_1-a' } })?.photo).toEqual({
      id: 'img_1-a',
    });
    expect(cleanLook({ preset: 'aurora', photo: { id: '../x' } })?.photo).toBeUndefined();
  });

  test('is idempotent and never throws on random junk', () => {
    const junk: unknown[] = [
      { preset: 7, palette: 'x', card: [], fx: { glow: NaN, scanlines: 'yes' } },
      { background: { kind: 'photo', seed: 1e99, angle: -1 } },
      JSON.parse('{"__proto__": {"x": 1}, "preset": "classic"}'),
    ];
    for (const raw of junk) {
      const once = cleanLook(raw);
      expect(cleanLook(once)).toEqual(once);
    }
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 200; i++) {
      const raw = {
        preset: ['aurora', 'x', 5][i % 3],
        card: { blur: rnd() * 100 - 30, style: i % 2 ? 'neon' : rnd() },
        fx: { glow: rnd() * 300 },
      };
      const look = cleanLook(raw) as MobileLook;
      expect(look.card?.blur ?? 0).toBeGreaterThanOrEqual(0);
      expect(look.card?.blur ?? 0).toBeLessThanOrEqual(
        LOOK_FIELDS.card.blur.t === 'num' ? LOOK_FIELDS.card.blur.hi : 0,
      );
    }
  });

  test('stays under the size cap', () => {
    const full = cleanLook({
      preset: 'aurora',
      palette: {
        bg1: '#000000',
        bg2: '#000000',
        bg3: '#000000',
        accent: '#ffffff',
        accent2: '#ffffff',
        text: '#ffffff',
        ink: '#000000',
      },
      photo: { id: 'a'.repeat(64) },
    });
    expect(JSON.stringify(full).length).toBeLessThan(MAX_LOOK_BYTES);
  });

  test('card looks are small and sparse', () => {
    expect(cleanCardLook({ style: 'holo', tint: 200, accent: 'zzz', x: 1 })).toEqual({
      style: 'holo',
      tint: 100,
    });
    expect(cleanCardLook({})).toBeUndefined();
    expect(cleanHex(' #ABCDEF ')).toBe('#abcdef');
    expect(cleanHex('#abcd')).toBeNull();
  });

  test('copy and paste as JSON', () => {
    const look = cleanLook({ preset: 'synthwave', fx: { glow: 70 } }) as MobileLook;
    expect(lookFromJson(lookToJson(look))).toEqual(look);
    expect(lookFromJson('{nope')).toBeNull();
    expect(lookFromJson('[1]')).toBeNull();
    expect(lookFromJson('x'.repeat(MAX_LOOK_BYTES * 5))).toBeNull();
  });
});

describe('look in a dashboard', () => {
  test('a dashboard saved before looks has none, and resolves to Aurora', () => {
    const d = cleanMobileDashboard({ id: 1, name: 'Old', config: { tabs: [] } });
    expect('look' in d).toBe(false);
    const r = resolveLook(d.look);
    expect(r.preset).toBe('aurora');
    expect(r.background.kind).toBe('aurora');
  });

  test('the config keeps a clean look and a card keeps its small override', () => {
    const cfg = cleanMobileConfig({ look: { preset: 'cyber-neon', card: { blur: 9 }, zzz: 1 } });
    expect(cfg.look).toEqual({ preset: 'cyber-neon', card: { blur: 9 } });
    const card = cleanMobileCard({
      id: 'a',
      kind: 'note',
      look: { style: 'neon', glow: 40, junk: 1 },
    });
    expect(card?.look).toEqual({ style: 'neon', glow: 40 });
  });

  test('every template suggests a look', () => {
    for (const t of MOBILE_TEMPLATES) expect(buildTemplate(t.id).look?.preset, t.id).toBeTruthy();
  });

  test('the request body is cleaned, null removes the look, a non-object is refused', () => {
    const ok = parseMobilePatch({ baseRev: 1, look: { preset: 'classic', fx: { glow: 500 } } });
    expect(ok.patch.look).toEqual({ preset: 'classic', fx: { glow: 100 } });
    expect(parseMobilePatch({ baseRev: 1, look: null }).patch.look).toBeNull();
    expect(() => parseMobilePatch({ baseRev: 1, look: 'x' })).toThrow();
    expect(() =>
      parseMobilePatch({
        baseRev: 1,
        look: { preset: 'aurora', pad: 'x'.repeat(MAX_LOOK_BYTES * 3) },
      }),
    ).toThrow(/too big/);
  });

  test('undo and redo see the look, and removing it is sent as null', () => {
    const base = makeMobileDashboard();
    const styled = makeMobileDashboard({ look: { preset: 'terminal-green' } });
    expect(draftOf(styled).look).toEqual({ preset: 'terminal-green' });
    expect(diffDraft(draftOf(base), draftOf(styled))).toEqual({
      look: { preset: 'terminal-green' },
    });
    expect(diffDraft(draftOf(styled), draftOf(base))).toEqual({ look: null });
    expect(diffDraft(draftOf(styled), draftOf(styled))).toEqual({});
  });
});
