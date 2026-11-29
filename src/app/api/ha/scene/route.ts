import { getInjection } from '@/core/di/container.server';
import '@/features/scenes/domain/scenes.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { SCENES_TYPES } from '@/features/scenes/domain/scenes.types';
import type { IScenesRunUseCase } from '@/features/scenes/domain/scenes-run.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Runs a scene: `{ actions: [{ domain, service, entity_id, data? }] }`, at most 40, each held to the rules of /api/ha/service. A bad action refuses the whole
 * batch (400); otherwise the reply is `{ ok, results: [{ ok, error? }] }`, one entry per action, so a failure is reported where it happened.
 */
export async function POST(req: Request) {
  try {
    return await getInjection<IScenesRunUseCase>(SCENES_TYPES.RunUseCase).run(req);
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
