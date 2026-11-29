import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { EnergyPrefsHttpRepository } from '@/features/energy/data/energy-prefs.http.repository';

describe('EnergyPrefsHttpRepository', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    bindHomeScope(new FakeHomeScope('cabin'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    bindHomeScope(null);
    vi.unstubAllGlobals();
  });

  it('asks the route for the home on screen and keeps only well-formed sensors', async () => {
    fetchMock.mockResolvedValue(Response.json({ guess: { grid: 'sensor.grid_w', solar: 'not an id', fixedPrice: 0.27 } }));
    const sources = await new EnergyPrefsHttpRepository().guess();
    expect(sources).toEqual({ currency: 'EUR', grid: 'sensor.grid_w', fixedPrice: 0.27 });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/ha/energy-prefs');
    expect(new Headers(fetchMock.mock.calls[0][1].headers).get('x-doshy-home')).toBe('cabin');
  });

  it.each([
    ['a null guess', Response.json({ guess: null })],
    ['an error status', new Response('', { status: 502 })],
    ['a body that is not an object', Response.json(5)],
  ])('answers null for %s', async (_name, res) => {
    fetchMock.mockResolvedValue(res);
    await expect(new EnergyPrefsHttpRepository().guess()).resolves.toBeNull();
  });

  it('answers null when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(new EnergyPrefsHttpRepository().guess()).resolves.toBeNull();
  });
});
