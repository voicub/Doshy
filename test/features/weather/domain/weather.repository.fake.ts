import { FakeBase } from '@test/support/fake-base';
import type { Forecast, ForecastType } from '@/features/weather/domain/weather-forecast.model';
import type { IWeatherRepository } from '@/features/weather/domain/weather.repository.interface';

/** In-memory forecasts per entity and type; an entity nobody set up answers like Home Assistant does for a missing forecast. */
export class FakeWeatherRepository
  extends FakeBase<keyof IWeatherRepository>
  implements IWeatherRepository
{
  private readonly forecasts = new Map<string, Forecast>();

  setForecast(entity: string, type: ForecastType, forecast: Forecast): this {
    this.forecasts.set(`${entity}\n${type}`, forecast);
    return this;
  }

  async fetchForecast(
    entity: string,
    type: ForecastType = 'daily',
    signal?: AbortSignal,
  ): Promise<Forecast> {
    await this.enter('fetchForecast', [entity, type, signal]);
    if (signal?.aborted) throw signal.reason;
    return (
      this.forecasts.get(`${entity}\n${type}`) ?? {
        forecast: [],
        unit: '°C',
        error: `This weather source has no ${type} forecast.`,
      }
    );
  }
}
