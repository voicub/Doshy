import { getInjection } from '@/core/di/container.server';
import '@/features/calendar/domain/calendar.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import type { ICalendarUseCase } from '@/features/calendar/domain/calendar.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export function DELETE(req: Request, ctx: Ctx) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  return http.handle(req, { write: true }, async (scope) => {
    calendar.removeLocal(scope, (await ctx.params).id);
    return http.reply({ ok: true });
  });
}
