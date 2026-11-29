import { getInjection } from '@/core/di/container.server';
import '@/features/routines/domain/routines.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ROUTINES_TYPES } from '@/features/routines/domain/routines.types';
import type { IRoutinesUseCase } from '@/features/routines/domain/routines.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Read-only: the state changes of the asked-for devices over the last 7 to 30 days (`entities`, `days`), the home's time zone and place, and what its automations already do
 * (see src/features/routines/domain/routines-wire.utils.ts for the format). Cached 10 minutes per home and list of devices.
 */
export async function GET(req: Request) {
  const routines = getInjection<IRoutinesUseCase>(ROUTINES_TYPES.UseCase);
  try {
    const a = await routines.load(req, new URL(req.url).searchParams);
    return a.ok ? Response.json(a.wire) : Response.json({ error: a.error }, { status: a.status });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
