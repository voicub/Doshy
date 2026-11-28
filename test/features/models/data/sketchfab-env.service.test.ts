import { afterEach, describe, expect, it, vi } from 'vitest';
import { SketchfabEnv } from '@/features/models/data/sketchfab-env.service';

describe('SketchfabEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads the token from SKETCHFAB_TOKEN every time it is asked, so a token added later is picked up', () => {
    const env = new SketchfabEnv();
    vi.stubEnv('SKETCHFAB_TOKEN', '');
    expect(env.token).toBe('');

    vi.stubEnv('SKETCHFAB_TOKEN', 'tok-123');
    expect(env.token).toBe('tok-123');
  });

  it('hands out the global fetch', () => {
    expect(new SketchfabEnv().fetch).toBe(globalThis.fetch);
  });
});
