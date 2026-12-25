import { describe, expect, it } from 'vitest';
import {
  PREFERENCE_KEYS,
  carriesSecret,
  cleanPreferences,
} from '@/features/backup/domain/backup-settings.utils';

describe('preferences whitelist', () => {
  it('keeps the listed display settings and nothing else', () => {
    const { kept, ignored } = cleanPreferences({
      'housey-sky': { state: { timeMode: 'manual' } },
      'housey-custom': { state: { favs: ['bed'] } },
      'housey-anomaly': { state: { at: 1 } },
      'curtain-automation': { x: 1 },
      'housey-plan.1': { state: {} },
      'housey-overlay-layers': { state: { byPlan: { 1: {} } } },
      ha_connections: [{ token: 'abc' }],
      'guest-links': [],
    });
    expect(Object.keys(kept).sort()).toEqual(['housey-custom', 'housey-sky']);
    expect(ignored).toContain('setting housey-anomaly');
    expect(ignored).toContain('setting ha_connections');
  });

  it('drops even a listed setting that carries something shaped like a secret', () => {
    const { kept, ignored } = cleanPreferences({
      'housey-sky': { state: { apiKey: 'x' } },
      'housey-paint': { state: { nested: [{ Access_Token: 'y' }] } },
      'housey-walk': { state: { eye: 1.9 } },
    });
    expect(Object.keys(kept)).toEqual(['housey-walk']);
    expect(ignored.join(' ')).toMatch(/housey-sky.*secret/);
    expect(ignored.join(' ')).toMatch(/housey-paint.*secret/);
  });

  it('drops a value over 256 KB and never lists a plan key, a token or a connection as a preference', () => {
    expect(cleanPreferences({ 'housey-sky': { v: 'x'.repeat(300_000) } }).ignored[0]).toMatch(
      /too large/,
    );
    expect(PREFERENCE_KEYS.some((k) => /plan\.|token|connection|anomaly|guest/.test(k))).toBe(
      false,
    );
  });

  it('sees a secret name at any depth and refuses to look deeper than a preference goes', () => {
    expect(carriesSecret({ a: [{ b: { password: 1 } }] })).toBe(true);
    expect(carriesSecret({ a: { b: 1 }, list: [1, 2] })).toBe(false);
    let deep: unknown = 1;
    for (let i = 0; i < 20; i++) deep = { n: deep };
    expect(carriesSecret(deep)).toBe(true);
  });
});
