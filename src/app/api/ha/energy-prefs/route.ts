import { getInjection } from '@/core/di/container.server';
import '@/features/energy/domain/energy.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { ENERGY_TYPES } from '@/features/energy/domain/energy.types';
import type { IEnergyPrefsUseCase } from '@/features/energy/domain/energy-prefs.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The sensors named in Home Assistant's Energy dashboard setup (read-only, cached 60 s). `{ guess: null }` when HA cannot be asked, so the caller falls back to name guesses. */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const prefs = getInjection<IEnergyPrefsUseCase>(ENERGY_TYPES.PrefsUseCase);
  try {
    return http.reply({ guess: await prefs.guess(req) });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
