// What POST/GET /api/ha/automation do: create an automation from a validated recipe, list, switch on or off and delete the ones Doshy made.
// Only ids starting `doshy_` are ever read, changed or deleted.
import { inject, injectable } from "inversify";
import { HA_TYPES } from "@/core/services/home-assistant/ha.types";
import type { IHomeAssistantService } from "@/core/services/home-assistant/home-assistant.service.interface";
import { errorMessage, isRecord } from "@/core/utils/guards.utils";
import { tokenBucket } from "@/core/utils/token-bucket.utils";
import type { AutomationReply } from "@/features/automations/domain/automation.model";
import { attrText, automationRow, doshyAutomationStates, entityOfAutomation, worldOf } from "@/features/automations/domain/automation-list.utils";
import type { HaWriteResult, IAutomationsGateway } from "@/features/automations/domain/automations.gateway.interface";
import { AUTOMATIONS_TYPES } from "@/features/automations/domain/automations.types";
import type { IAutomationsUseCase } from "@/features/automations/domain/automations.usecase.interface";
import { AUTOMATION_ID, automationId, buildAutomation, validateRecipe, type World } from "@/features/automations/domain/automations.utils";
import type { HaHome } from "@/core/services/home-assistant/home-assistant.service.interface";

const NEEDS_ADMIN = "Home Assistant would not let Doshy change automations. The token in .env.local has to belong to an administrator (Home Assistant > your profile > Security > long-lived access tokens, made while signed in as an administrator).";
const NOT_MINE = "That is not one of Doshy's automations.";
const GONE = "Home Assistant has no such automation (it may have been removed already).";

const fail = (status: number, error: string): AutomationReply => ({ status, body: { error } });
const down = (e: unknown): AutomationReply => fail(502, `Home Assistant could not be asked: ${errorMessage(e)}`);

/** The plain sentence for a refusal Home Assistant gave to a write. */
function refusal(status: number, what: string): AutomationReply {
  if (status === 401 || status === 403) return fail(403, NEEDS_ADMIN);
  if (status === 404) return fail(404, `Home Assistant has no ${what} (it may have been removed already).`);
  return fail(502, `Home Assistant did not accept that (HTTP ${status}).`);
}

const MAX_BODY = 64 * 1024;

const isMine = (id: unknown): id is string => typeof id === "string" && AUTOMATION_ID.test(id);

@injectable()
export class AutomationsUseCase implements IAutomationsUseCase {
  // Creating or deleting an automation is a deliberate click; 20 a minute is plenty and stops a stuck client from rewriting Home Assistant's config in a loop.
  private readonly take = tokenBucket(20);

  constructor(
    @inject(AUTOMATIONS_TYPES.Gateway) private readonly gateway: IAutomationsGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(AUTOMATIONS_TYPES.RandomId) private readonly random: () => string,
  ) {}

  async act(req: Request): Promise<AutomationReply> {
    if (!this.take()) return fail(429, "Too many changes at once. Try again in a moment.");
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return fail(415, "Send JSON.");
    const text = await req.text().catch(() => "");
    if (text.length > MAX_BODY) return fail(413, "That request is too large.");
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* an unknown action below */
    }
    const action = isRecord(body) ? body.action : undefined;
    if (action === "create") return this.create(req, body);
    if (action === "enable" || action === "disable") return this.setEnabled(req, isRecord(body) ? body.id : undefined, action === "enable");
    if (action === "delete") return this.remove(req, isRecord(body) ? body.id : undefined);
    this.ha.resolve(req); // an unknown home is refused before an unknown action
    return fail(400, "Unknown action.");
  }

  /** The raw entities and the notify services: what a recipe may refer to. */
  private async load(home: HaHome): Promise<{ raw: Record<string, unknown>[]; notify: string[] }> {
    const [raw, notify] = await Promise.all([this.gateway.states(home), this.gateway.notifyServices(home)]);
    return { raw, notify };
  }

  private async world(home: HaHome): Promise<World> {
    const { raw, notify } = await this.load(home);
    return worldOf(raw, notify);
  }

  /** Doshy's own automations, plus the notification services a recipe may pick. A config that cannot be read still lists (by its name). */
  async list(req: Request): Promise<AutomationReply> {
    const home = this.ha.resolve(req);
    try {
      const { raw, notify } = await this.load(home);
      const automations = await Promise.all(doshyAutomationStates(raw).map(async (e) => automationRow(e, await this.gateway.config(home, attrText(e, "id") ?? ""))));
      return { status: 200, body: { automations, notify } };
    } catch (e) {
      return down(e);
    }
  }

  /** Create the automation a recipe describes. Needs `confirm: true` (the person pressed the button); the recipe is validated against what Home Assistant has. */
  async create(req: Request, body: unknown): Promise<AutomationReply> {
    const home = this.ha.resolve(req);
    if (!isRecord(body) || body.confirm !== true) return fail(400, "Press Create in Home Assistant to confirm.");
    try {
      const world = await this.world(home);
      const v = validateRecipe(body.recipe, world);
      if (!v.ok) return fail(400, v.error);
      const name = (entity: string) => world.states[entity]?.attributes.friendly_name ?? entity;
      const { id, config } = buildAutomation(v.recipe, automationId(v.recipe.type, this.random()), name);
      const saved = await this.gateway.saveConfig(home, id, config);
      if (!saved.ok) return saved.status === 400 ? fail(400, "Home Assistant says that automation is not valid.") : refusal(saved.status, "automation");
      await this.gateway.reload(home, id);
      return { status: 200, body: { ok: true, id, alias: config.alias } };
    } catch (e) {
      return down(e);
    }
  }

  /** Switch one of Doshy's automations on or off. */
  async setEnabled(req: Request, id: unknown, enabled: unknown): Promise<AutomationReply> {
    const home = this.ha.resolve(req);
    if (!isMine(id) || typeof enabled !== "boolean") return fail(400, NOT_MINE);
    try {
      const entity = entityOfAutomation(await this.gateway.states(home), id);
      if (!entity) return fail(404, GONE);
      const res: HaWriteResult = await this.gateway.setEnabled(home, entity, enabled);
      return res.ok ? { status: 200, body: { ok: true } } : refusal(res.status, "automation");
    } catch (e) {
      return down(e);
    }
  }

  /** Delete one of Doshy's automations (an id that does not start with `doshy_` is refused before anything is sent). */
  async remove(req: Request, id: unknown): Promise<AutomationReply> {
    const home = this.ha.resolve(req);
    if (!isMine(id)) return fail(400, NOT_MINE);
    try {
      const res = await this.gateway.removeConfig(home, id);
      if (!res.ok) return res.status === 400 || res.status === 404 ? fail(404, GONE) : refusal(res.status, "automation");
      await this.gateway.reload(home, id);
      return { status: 200, body: { ok: true } };
    } catch (e) {
      return down(e);
    }
  }
}
