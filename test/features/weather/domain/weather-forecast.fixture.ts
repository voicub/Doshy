import type { Forecast, ForecastRow } from '@/features/weather/domain/weather-forecast.model';

export const makeForecastRow = (overrides: Partial<ForecastRow> = {}): ForecastRow => ({
  time: '2026-11-28T12:00:00+00:00',
  condition: 'sunny',
  temperature: 9,
  templow: 3,
  precipitation: 0,
  precipitationProbability: 5,
  windSpeed: 11,
  ...overrides,
});

export const makeForecast = (overrides: Partial<Forecast> = {}): Forecast => ({
  forecast: [makeForecastRow()],
  unit: '°C',
  ...overrides,
});
