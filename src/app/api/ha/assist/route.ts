import { getInjection } from '@/core/di/container.server';
import '@/features/assist/domain/assist.server.module';
import '@/features/devices/domain/devices.server.module';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import type { IAssistUseCase } from '@/features/assist/domain/assist.usecase.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesGateway } from '@/features/devices/domain/ha-states.gateway.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Hands a sentence to Home Assistant's Assist (docs/assist.md); it carries it out at once, so the next states poll must be fresh. */
export async function POST(req: Request) {
  const result = await getInjection<IAssistUseCase>(ASSIST_TYPES.UseCase).ask(req);
  if (result.ok) getInjection<IHaStatesGateway>(DEVICES_TYPES.StatesGateway).forget();
  return result;
}
