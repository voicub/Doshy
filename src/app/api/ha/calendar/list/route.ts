import { getInjection } from '@/core/di/container.server';
import '@/features/calendar/domain/calendar.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import type { ICalendarUseCase } from '@/features/calendar/domain/calendar.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Home Assistant's calendars: `{ calendars: [{ entity_id, name }] }`. Empty when HA has no calendar set up; `error: true` when it cannot be asked. Cached 20 s. */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  const refused = http.refuse(req);
  if (refused) return refused;
  try {
    return http.reply(await calendar.calendars(req));
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
