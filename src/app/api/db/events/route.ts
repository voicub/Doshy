import { getInjection } from '@/core/di/container.server';
import '@/features/calendar/domain/calendar.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import type { ICalendarUseCase } from '@/features/calendar/domain/calendar.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY = 16 * 1024;

/** The dashboard calendar's events in a range (`?start=<ISO>&end=<ISO>`, at most 100 days), in Home Assistant's event shape: `{ events }`. */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  const q = new URL(req.url).searchParams;
  return http.handle(req, {}, (scope) =>
    http.reply({ events: calendar.listLocal(scope, q.get('start'), q.get('end')) }),
  );
}

/** Body `{ title, allDay, start, end, description, location }` (see src/features/calendar/domain/calendar-input.utils.ts `checkEventInput`). 201 `{ event }`. */
export function POST(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  return http.handle(req, { write: true }, async (scope) =>
    http.reply({ event: calendar.addLocal(scope, await http.readJson(req, MAX_BODY)) }, 201),
  );
}
