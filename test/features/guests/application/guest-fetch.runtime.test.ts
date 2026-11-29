import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';

describe('installGuestFetch', () => {
  const original = vi.fn(async () => new Response('ok'));
  const win = { fetch: original } as unknown as Window & typeof globalThis;

  beforeEach(() => {
    vi.resetModules();
    original.mockClear();
    win.fetch = original as unknown as typeof fetch;
    vi.stubGlobal('window', win);
    vi.stubGlobal('location', { origin: 'https://doshy.example' });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  const install = async () =>
    (await import('@/features/guests/application/guest-fetch.runtime')).installGuestFetch(TOKEN);

  it('lets the link own data through and refuses an owner route before it is sent', async () => {
    await install();

    await win.fetch(`/api/guest/${TOKEN}/plan`);
    await expect(win.fetch('/api/db/dashboards')).rejects.toThrow('Blocked');

    expect(original).toHaveBeenCalledTimes(1);
  });

  it('refuses a Request object the same way as a string', async () => {
    await install();

    await expect(win.fetch(new Request('https://doshy.example/api/ha/states'))).rejects.toThrow(
      'Blocked',
    );
  });

  it('wraps fetch once: a second call does nothing', async () => {
    const mod = await import('@/features/guests/application/guest-fetch.runtime');
    mod.installGuestFetch(TOKEN);
    const wrapped = win.fetch;

    mod.installGuestFetch(TOKEN);

    expect(win.fetch).toBe(wrapped);
  });
});
