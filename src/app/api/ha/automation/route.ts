import { getInjection } from '@/core/di/container.server';
import '@/features/automations/domain/automations.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import type { AutomationReply } from '@/features/automations/domain/automation.model';
import { AUTOMATIONS_TYPES } from '@/features/automations/domain/automations.types';
import type { IAutomationsUseCase } from '@/features/automations/domain/automations.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (r: AutomationReply) => Response.json(r.body, { status: r.status });

/** Doshy's own automations (ids starting `doshy_`) and the notification services Home Assistant has: `{ automations, notify }`. */
export async function GET(req: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(req);
  if (refused) return refused;
  try {
    return reply(await getInjection<IAutomationsUseCase>(AUTOMATIONS_TYPES.UseCase).list(req));
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}

/**
 * `{ action: "create", confirm: true, recipe }` makes an automation from a recipe (src/features/automations/domain/automations.utils.ts); `{ action: "enable" | "disable" | "delete", id }` changes one of
 * Doshy's. Never takes raw automation code, and never touches an automation whose id does not start `doshy_`.
 */
export async function POST(req: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(req);
  if (refused) return refused;
  try {
    return reply(await getInjection<IAutomationsUseCase>(AUTOMATIONS_TYPES.UseCase).act(req));
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
