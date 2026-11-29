import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesUseCase } from '@/features/devices/domain/ha-states.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Calls an allowlisted Home Assistant service on the home this request is about. Arguments are validated (and bounded by the entity's own min/max) before anything leaves the server. */
export async function POST(req: Request) {
  const states = getInjection<IHaStatesUseCase>(DEVICES_TYPES.StatesUseCase);
  const body: unknown = await req.json().catch(() => null);
  try {
    const r = await states.service(req, body);
    return r.ok
      ? Response.json({ ok: true })
      : Response.json({ error: r.error }, { status: r.status });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
