import { getInjection } from '@/core/di/container.server';
import '@/features/twin-sync/domain/twin.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';
import type { ITwinRegistryUseCase } from '@/features/twin-sync/domain/twin-registry.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Read-only: `{ source, floors, areas, devices, entities }` of the home this request is about (docs/twin-sync.md): Home Assistant's floor, area, device and entity registries
 * (`source: "websocket"`), or, for a token that may not read them, floors, areas and which entity sits where (`source: "template"`). Cached a minute per home.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const registry = getInjection<ITwinRegistryUseCase>(TWIN_TYPES.RegistryUseCase);
  try {
    return Response.json(await registry.registry(req), {
      headers: { 'cache-control': 'no-store' },
    });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
