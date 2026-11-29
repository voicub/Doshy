// Every built-in look must be readable (WCAG AA) on the page and on its cards, in the light and the dark app theme and as designed, like chart-colors.utils.test.ts does for the charts.
import assert from 'node:assert/strict';
import { describe, expect, test } from 'vitest';
import { LOOK_PRESET_IDS } from '@/features/mobile/domain/mobile-look.model';
import { LOOK_PRESETS, lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
import { contrastReport } from '@/features/mobile/domain/mobile-look-contrast.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';

const SCHEMES: readonly (boolean | null)[] = [null, true, false];

describe('built-in looks', () => {
  test('there is one preset per id, at least twelve, and Aurora leads', () => {
    expect(LOOK_PRESETS.map((p) => p.id)).toEqual([...LOOK_PRESET_IDS]);
    expect(LOOK_PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(LOOK_PRESETS[0].id).toBe('aurora');
    expect(lookPreset('nope').id).toBe('aurora');
  });

  for (const p of LOOK_PRESETS)
    for (const light of SCHEMES)
      test(`${p.id} passes AA (${light === null ? 'as designed' : light ? 'light theme' : 'dark theme'})`, () => {
        const r = resolveLook({ preset: p.id }, light);
        const failed = contrastReport(r).filter((c) => !c.ok);
        assert.deepEqual(
          failed,
          [],
          `${p.id}: ${failed.map((c) => `${c.label} ${c.ratio}`).join(', ')}`,
        );
      });

  test('a preset that adapts becomes light in a light theme and dark in a dark one', () => {
    for (const p of LOOK_PRESETS.filter((x) => x.adapt)) {
      expect(resolveLook({ preset: p.id }, true).light, p.id).toBe(true);
      expect(resolveLook({ preset: p.id }, false).light, p.id).toBe(false);
    }
  });

  test('a preset that is its own scheme keeps its colours', () => {
    const neon = LOOK_PRESETS.find((p) => p.id === 'cyber-neon');
    assert.ok(neon);
    expect(resolveLook({ preset: 'cyber-neon' }, true).palette).toEqual(neon.spec.palette);
  });
});
