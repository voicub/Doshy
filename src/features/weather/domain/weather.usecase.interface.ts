import type { Forecast } from '@/features/weather/domain/weather-forecast.model';

export type ForecastAnswer = { ok: true; forecast: Forecast } | { ok: false; error: string };

export interface IWeatherUseCase {
  /**
   * The forecast for `?entity=&type=` of a request. A bad query is a plain refusal (`ok: false`); an unknown home, an entity
   * Home Assistant does not have or a Home Assistant that cannot be asked throw (HttpError keeps its status).
   */
  forecast(req: Request, entity: string | null, type: string | null): Promise<ForecastAnswer>;
}
