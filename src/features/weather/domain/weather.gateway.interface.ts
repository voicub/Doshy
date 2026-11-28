import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Forecast, ForecastType } from '@/features/weather/domain/weather-forecast.model';

/** Asks Home Assistant for one weather entity's forecast. Read only; answers are kept 5 (hourly) or 10 minutes per home, entity and type. */
export interface IWeatherGateway {
  /** Throws HttpError 404 for an entity Home Assistant does not have, a plain Error when it cannot be asked. */
  read(home: HaHome, entity: string, type: ForecastType): Promise<Forecast>;
}
