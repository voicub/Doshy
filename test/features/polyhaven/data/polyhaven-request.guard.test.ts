import { afterEach, describe, expect, it, vi } from 'vitest';
import { PolyHavenRequestGuard } from '@/features/polyhaven/data/polyhaven-request.guard';
import { EXTERNAL_OFF_MESSAGE } from '@/core/utils/external-data.utils';

afterEach(() => vi.unstubAllEnvs());

describe('PolyHavenRequestGuard', () => {
  it('lets a request through', () => {
    expect(new PolyHavenRequestGuard().check()).toBeNull();
  });

  it('refuses with 403 and the off code when external data is switched off', () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    expect(new PolyHavenRequestGuard().check()).toEqual({ ok: false, status: 403, body: { error: EXTERNAL_OFF_MESSAGE, code: 'off' } });
  });

  it('refuses with 429 and slow_down once 900 requests landed in the window', () => {
    const guard = new PolyHavenRequestGuard();
    for (let i = 0; i < 900; i++) expect(guard.check()).toBeNull();
    expect(guard.check()).toEqual({ ok: false, status: 429, body: { error: 'Too many requests at once. Try again in a moment.', code: 'slow_down' } });
  });

  it('budgets what leaves the machine: 90 upstream, 600 pictures, counted apart', () => {
    const guard = new PolyHavenRequestGuard();
    for (let i = 0; i < 90; i++) expect(guard.allowUpstream(false)).toBe(true);
    expect(guard.allowUpstream(false)).toBe(false);
    for (let i = 0; i < 600; i++) expect(guard.allowUpstream(true)).toBe(true);
    expect(guard.allowUpstream(true)).toBe(false);
  });
});
