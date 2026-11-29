import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaAreasUseCase } from '@/features/devices/domain/ha-areas.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** `{ areas, entityArea }` of the home this request is about (docs/home-assistant.md): which entity sits in which area. Cached a minute per home. */
export async function GET(req: Request) {
  const areas = getInjection<IHaAreasUseCase>(DEVICES_TYPES.AreasUseCase);
  try {
    return Response.json(await areas.areas(req));
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
