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

const MAX_BODY = 2048;

/**
 * Deletes an event from a Home Assistant calendar over HA's WebSocket API (the REST API cannot). Only from an explicit click in the panel.
 * Body `{ entity_id, uid, recurrence_id?, recurrence_range?: "THIS_AND_FUTURE" }`: no `recurrence_id` deletes the whole series.
 * Replies `{ ok: true }`; a refusal or HA failure is a plain sentence, never HA's own error text.
 */
export async function POST(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const calendar = getInjection<ICalendarUseCase>(CALENDAR_TYPES.UseCase);
  const refused = http.refuse(req, 'write');
  if (refused) return refused;
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json'))
    return http.reply({ error: 'Send JSON.' }, 415);
  const text = await req.text().catch(() => '');
  if (text.length > MAX_BODY) return http.reply({ error: 'That request is too large.' }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* refused by the use case */
  }
  try {
    const answer = await calendar.removeHaEvent(req, body);
    return answer.ok
      ? http.reply({ ok: true })
      : http.reply({ error: answer.error }, answer.status);
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
