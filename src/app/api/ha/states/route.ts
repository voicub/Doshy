import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesUseCase } from '@/features/devices/domain/ha-states.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The entity list of the home this request is about. The reply carries an ETag: a poller that sends it back as `If-None-Match` gets an empty 304 while nothing changed.
 * `no-store` keeps the browser from writing a 250 KB copy to disk on every poll.
 */
export async function GET(req: Request) {
  const states = getInjection<IHaStatesUseCase>(DEVICES_TYPES.StatesUseCase);
  try {
    const a = await states.list(req, req.headers.get('if-none-match'));
    const headers = { 'cache-control': 'no-store', etag: a.etag };
    if (a.notModified) return new Response(null, { status: 304, headers });
    return new Response(a.body, { headers: { ...headers, 'content-type': 'application/json' } });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
