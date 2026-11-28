import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { parseForecastQuery } from '@/features/weather/domain/weather-forecast.model';
import type { IWeatherGateway } from '@/features/weather/domain/weather.gateway.interface';
import { WEATHER_TYPES } from '@/features/weather/domain/weather.types';
import type { ForecastAnswer, IWeatherUseCase } from '@/features/weather/domain/weather.usecase.interface';

@injectable()
export class WeatherUseCase implements IWeatherUseCase {
  constructor(
    @inject(WEATHER_TYPES.WeatherGateway) private readonly gateway: IWeatherGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async forecast(req: Request, entity: string | null, type: string | null): Promise<ForecastAnswer> {
    const query = parseForecastQuery(entity, type);
    if (!query.ok) return query;
    const home = this.ha.resolve(req);
    return { ok: true, forecast: await this.gateway.read(home, query.entity, query.type) };
  }
}
