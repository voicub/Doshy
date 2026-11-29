import { getInjection } from "@/core/di/container.server";
import { HA_TYPES } from "@/core/services/home-assistant/ha.types";
import type { IHomeAssistantService } from "@/core/services/home-assistant/home-assistant.service.interface";
import { HTTP_TYPES } from "@/core/services/http/http.types";
import type { IHttpService } from "@/core/services/http/http.service.interface";
import { isRecord } from "@/core/utils/guards.utils";
import { tokenBucket } from "@/core/utils/token-bucket.utils";
import type { AutomationReply } from "@/features/automations/domain/automation.model";
import { AUTOMATIONS_TYPES } from "@/features/automations/domain/automations.types";
import type { IAutomationsUseCase } from "@/features/automations/domain/automations.usecase.interface";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;
// Creating or deleting an automation is a deliberate click; 20 a minute is plenty and stops a stuck client from rewriting Home Assistant's config in a loop.
const take = tokenBucket(20);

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
  if (!take()) return Response.json({ error: "Too many changes at once. Try again in a moment." }, { status: 429 });
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return Response.json({ error: "Send JSON." }, { status: 415 });
  const text = await req.text().catch(() => "");
  if (text.length > MAX_BODY) return Response.json({ error: "That request is too large." }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* an unknown action below */
  }
  const action = isRecord(body) ? body.action : undefined;
  const ha = getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService);
  const automations = getInjection<IAutomationsUseCase>(AUTOMATIONS_TYPES.UseCase);
  try {
    if (action === "create") return reply(await automations.create(req, body));
    if (action === "enable" || action === "disable") return reply(await automations.setEnabled(req, isRecord(body) ? body.id : undefined, action === "enable"));
    if (action === "delete") return reply(await automations.remove(req, isRecord(body) ? body.id : undefined));
    ha.resolve(req); // an unknown home is refused before an unknown action
    return Response.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    return ha.failure(e);
  }
}
