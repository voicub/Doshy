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

/**
 * Events of one or more HA calendars in a range: `?entity=calendar.a&entity=calendar.b&start=<ISO>&end=<ISO>` (at most 100 days).
 * `{ calendars: { [entity]: events }, failed: [entity] }`: one calendar failing does not hide the others. Cached 20 s; `fresh=1` skips the cache (right after a change).
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  const refused = http.refuse(req);
  if (refused) return refused;
  const q = new URL(req.url).searchParams;
  try {
    const answer = await calendar.events(req, {
      entities: q.getAll('entity'),
      start: q.get('start'),
      end: q.get('end'),
      fresh: q.has('fresh'),
    });
    if (!answer.ok) return http.reply({ error: answer.error }, 400);
    return http.reply({ calendars: answer.calendars, failed: answer.failed });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
