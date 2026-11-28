import { FakeBase } from '@test/support/fake-base';
import { HttpError } from '@/core/services/http/http.errors';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Forecast, ForecastType } from '@/features/weather/domain/weather-forecast.model';
import type { IWeatherGateway } from '@/features/weather/domain/weather.gateway.interface';

/** Forecasts per entity and type; an entity that was never set up is a 404, as for Home Assistant. */
export class FakeWeatherGateway extends FakeBase<keyof IWeatherGateway> implements IWeatherGateway {
  private readonly forecasts = new Map<string, Forecast>();

  setForecast(entity: string, type: ForecastType, forecast: Forecast): this {
    this.forecasts.set(`${entity}\n${type}`, forecast);
    return this;
  }

  async read(home: HaHome, entity: string, type: ForecastType): Promise<Forecast> {
    await this.enter('read', [home, entity, type]);
    const forecast = this.forecasts.get(`${entity}\n${type}`);
    if (!forecast) throw new HttpError(404, 'no_entity', `Home Assistant has no ${entity}.`);
    return forecast;
  }
}
