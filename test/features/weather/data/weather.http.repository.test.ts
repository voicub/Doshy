import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { WeatherHttpRepository } from '@/features/weather/data/weather.http.repository';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';

const WIRE = { forecast: [{ time: '2026-11-28T12:00:00+00:00', condition: 'sunny', temperature: 9, templow: 3, precipitation: 0, precipitationProbability: 5, windSpeed: 11 }], unit: '°F' };

describe('WeatherHttpRepository', () => {
  const fetchMock = vi.fn();
  let scope: FakeHomeScope;
  beforeEach(() => {
    scope = new FakeHomeScope(null);
    bindHomeScope(scope);
    vi.useFakeTimers({ toFake: ['Date'] });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    bindHomeScope(null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks the route for the entity and type and parses the wire rows', async () => {
    fetchMock.mockResolvedValue(Response.json(WIRE));
    const out = await new WeatherHttpRepository().fetchForecast('weather.home', 'hourly');
    expect(out).toEqual(WIRE);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/ha/weather?entity=weather.home&type=hourly');
  });

  it('defaults to the daily forecast', async () => {
    fetchMock.mockResolvedValue(Response.json(WIRE));
    await new WeatherHttpRepository().fetchForecast('weather.home');
    expect(String(fetchMock.mock.calls[0][0])).toContain('type=daily');
  });

  it('answers from the cache within 5 minutes and asks again after', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(WIRE)));
    const repo = new WeatherHttpRepository();
    await repo.fetchForecast('weather.home');
    vi.setSystemTime(Date.now() + 5 * 60_000 - 1);
    await repo.fetchForecast('weather.home');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2);
    await repo.fetchForecast('weather.home');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps answers apart per entity, type and home, and per instance', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(WIRE)));
    const repo = new WeatherHttpRepository();
    await repo.fetchForecast('weather.home', 'daily');
    await repo.fetchForecast('weather.home', 'hourly');
    await repo.fetchForecast('weather.other', 'daily');
    scope.switchTo('cabin');
    await repo.fetchForecast('weather.home', 'daily');
    await new WeatherHttpRepository().fetchForecast('weather.home', 'daily');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('shows the server sentence for a refusal and a generic one without a body', async () => {
    const repo = new WeatherHttpRepository();
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'Home Assistant has no weather.x.' }, { status: 404 }));
    await expect(repo.fetchForecast('weather.x')).rejects.toThrow('Home Assistant has no weather.x.');
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    await expect(repo.fetchForecast('weather.x')).rejects.toThrow('The forecast request failed (HTTP 502).');
  });

  it('does not cache a failure', async () => {
    const repo = new WeatherHttpRepository();
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));
    await expect(repo.fetchForecast('weather.home')).rejects.toThrow();
    fetchMock.mockResolvedValueOnce(Response.json(WIRE));
    await expect(repo.fetchForecast('weather.home')).resolves.toEqual(WIRE);
  });

  it('turns a network failure into a plain sentence', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(new WeatherHttpRepository().fetchForecast('weather.home')).rejects.toThrow('Could not reach the dashboard server for the forecast.');
  });

  it('rethrows the abort of a caller that left', async () => {
    const ctl = new AbortController();
    fetchMock.mockImplementation(() => {
      ctl.abort();
      return Promise.reject(new DOMException('aborted', 'AbortError'));
    });
    await expect(new WeatherHttpRepository().fetchForecast('weather.home', 'daily', ctl.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('refuses a body that is not a forecast', async () => {
    fetchMock.mockResolvedValue(Response.json({ hello: 1 }));
    await expect(new WeatherHttpRepository().fetchForecast('weather.home')).rejects.toThrow('cannot read');
  });
});
