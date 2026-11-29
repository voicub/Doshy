import { getInjection } from '@/core/di/container.server';
import '@/features/weather/domain/weather.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { WEATHER_TYPES } from '@/features/weather/domain/weather.types';
import type { IWeatherUseCase } from '@/features/weather/domain/weather.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** `?entity=weather.home&type=daily|hourly|twice_daily` (default daily): that entity's forecast, read-only, cached 10 min (hourly 5). Shape and limits: docs/weather.md. */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const weather = getInjection<IWeatherUseCase>(WEATHER_TYPES.WeatherUseCase);
  const q = new URL(req.url).searchParams;
  try {
    const answer = await weather.forecast(req, q.get('entity'), q.get('type'));
    return answer.ok ? http.reply(answer.forecast) : http.reply({ error: answer.error }, 400);
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
