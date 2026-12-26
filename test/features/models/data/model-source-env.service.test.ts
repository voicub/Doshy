import { describe, expect, it, vi } from 'vitest';
import { ModelSourceEnv } from '@/features/models/data/model-source-env.service';

describe('ModelSourceEnv', () => {
  it('reads a key on every call, trimmed; empty or unset is undefined', () => {
    const env = new ModelSourceEnv();
    vi.stubEnv('SKETCHFAB_TOKEN', undefined);
    vi.stubEnv('POLY_PIZZA_KEY', '  abc  ');
    expect(env.key('SKETCHFAB_TOKEN')).toBeUndefined();
    expect(env.key('POLY_PIZZA_KEY')).toBe('abc');
    vi.stubEnv('SKETCHFAB_TOKEN', '   ');
    expect(env.key('SKETCHFAB_TOKEN')).toBeUndefined();
    vi.stubEnv('SKETCHFAB_TOKEN', 'tok');
    expect(env.key('SKETCHFAB_TOKEN')).toBe('tok');
  });

  it('says who the app is, with the version', () => {
    const env = new ModelSourceEnv();
    vi.stubEnv('NEXT_PUBLIC_DOSHY_VERSION', '1.2.3');
    expect(env.userAgent).toBe('Doshy/1.2.3 (+https://github.com/voicub/Doshy; 3D model finder)');
    vi.stubEnv('NEXT_PUBLIC_DOSHY_VERSION', undefined);
    expect(env.userAgent).toBe('Doshy/dev (+https://github.com/voicub/Doshy; 3D model finder)');
  });

  it('allows links unless guest only or switched off', () => {
    const env = new ModelSourceEnv();
    vi.stubEnv('DOSHY_GUEST_ONLY', undefined);
    vi.stubEnv('DOSHY_MODEL_LINKS', undefined);
    expect(env.linksAllowed()).toBe(true);
    vi.stubEnv('DOSHY_GUEST_ONLY', '1');
    expect(env.linksAllowed()).toBe(false);
    vi.stubEnv('DOSHY_GUEST_ONLY', '0');
    expect(env.linksAllowed()).toBe(true);
    for (const off of ['off', 'OFF', '0', 'false', ' false ']) {
      vi.stubEnv('DOSHY_MODEL_LINKS', off);
      expect(env.linksAllowed(), off).toBe(false);
    }
    vi.stubEnv('DOSHY_MODEL_LINKS', 'on');
    expect(env.linksAllowed()).toBe(true);
  });
});
