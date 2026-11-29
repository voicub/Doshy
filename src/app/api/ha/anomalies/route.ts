import { getInjection } from '@/core/di/container.server';
import '@/features/anomaly/domain/anomaly.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';
import type { IAnomalyUseCase } from '@/features/anomaly/domain/anomaly.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Read-only: one number per hour for each asked-for sensor over the last 7 to 30 days (`entities`, `days`), when Home Assistant last heard from each, and the home's time zone
 * (see src/features/anomaly/domain/anomaly-wire.utils.ts for the format). Cached 15 minutes per home and list of sensors.
 */
export async function GET(req: Request) {
  const anomalies = getInjection<IAnomalyUseCase>(ANOMALY_TYPES.UseCase);
  try {
    const reply = await anomalies.history(req);
    return reply.ok
      ? Response.json(reply.wire)
      : Response.json({ error: reply.error }, { status: 400 });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
