import type { Forecast, ForecastType } from '@/features/weather/domain/weather-forecast.model';

/** The browser side of GET /api/ha/weather. It never polls: a card asks when it is shown and when the user asks again. */
export interface IWeatherRepository {
  /**
   * The forecast of a weather entity (`weather.home`) of the home on screen; `type` defaults to daily. Rejects with a plain
   * sentence; an entity without that forecast resolves with `forecast: []` and `error`. A caller that aborts gets the abort.
   */
  fetchForecast(entity: string, type?: ForecastType, signal?: AbortSignal): Promise<Forecast>;
}
