import { describe, expect, it } from 'vitest';
import { WeatherUseCase } from '@/features/weather/data/weather.usecase';
import { FakeWeatherGateway } from '@test/features/weather/domain/weather.gateway.fake';
import { makeForecast } from '@test/features/weather/domain/weather-forecast.fixture';
import { FakeHomeAssistantService, MAIN } from '@test/features/weather/data/home-assistant.service.fake';

const request = (headers: Record<string, string> = {}) => new Request('http://doshy.local/api/ha/weather', { headers });

function setup() {
  const gateway = new FakeWeatherGateway();
  const useCase = new WeatherUseCase(gateway, new FakeHomeAssistantService());
  return { gateway, useCase };
}

describe('WeatherUseCase', () => {
  it('returns the forecast of the home of the request', async () => {
    const { gateway, useCase } = setup();
    const forecast = makeForecast();
    gateway.setForecast('weather.home', 'hourly', forecast);
    await expect(useCase.forecast(request(), 'weather.home', 'hourly')).resolves.toEqual({ ok: true, forecast });
    expect(gateway.callsTo('read')[0].args).toEqual([MAIN, 'weather.home', 'hourly']);
  });

  it('asks for the daily forecast when no type is given', async () => {
    const { gateway, useCase } = setup();
    gateway.setForecast('weather.home', 'daily', makeForecast());
    expect((await useCase.forecast(request(), 'weather.home', null)).ok).toBe(true);
  });

  it.each([null, '', 'sensor.temp', 'weather.', 'weather.Home', 'weather.a b'])('refuses the entity %j without asking Home Assistant', async (entity) => {
    const { gateway, useCase } = setup();
    expect(await useCase.forecast(request(), entity, 'daily')).toEqual({ ok: false, error: 'Choose a weather entity (weather.something).' });
    expect(gateway.callsTo('read')).toHaveLength(0);
  });

  it('refuses an unknown forecast type', async () => {
    const { gateway, useCase } = setup();
    expect(await useCase.forecast(request(), 'weather.home', 'weekly')).toEqual({ ok: false, error: 'The forecast type must be daily, hourly or twice_daily.' });
    expect(gateway.callsTo('read')).toHaveLength(0);
  });

  it('lets an unknown home and an unknown entity throw with their status', async () => {
    const { useCase } = setup();
    await expect(useCase.forecast(request({ 'x-doshy-home': 'ghost' }), 'weather.home', 'daily')).rejects.toMatchObject({ status: 404, code: 'unknown_home' });
    await expect(useCase.forecast(request(), 'weather.nowhere', 'daily')).rejects.toMatchObject({ status: 404, code: 'no_entity' });
  });
});
