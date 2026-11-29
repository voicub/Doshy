// What `/api/ha/automation` asks of Home Assistant. Home Assistant's own config API is used (`config/automation/config/<id>`, which needs an administrator's token).
// `IHomeAssistantService.fetchOf` is the real authenticated fetch in production and a fake in tests, so a test can never reach a real Home Assistant.
import { inject, injectable } from "inversify";
import { HA_TYPES } from "@/core/services/home-assistant/ha.types";
import type { HaHome, IHomeAssistantService } from "@/core/services/home-assistant/home-assistant.service.interface";
import { isRecord } from "@/core/utils/guards.utils";
import { notifyTargets } from "@/features/automations/domain/automation-list.utils";
import type { HaWriteResult, IAutomationsGateway } from "@/features/automations/domain/automations.gateway.interface";

const json = (res: Response): Promise<unknown> => res.json().catch(() => null);
const written = (res: Response): HaWriteResult => (res.ok ? { ok: true } : { ok: false, status: res.status });

@injectable()
export class AutomationsGateway implements IAutomationsGateway {
  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async states(home: HaHome): Promise<Record<string, unknown>[]> {
    const res = await this.ha.fetchOf(home)("states");
    if (!res.ok) throw new Error(`Home Assistant answered HTTP ${res.status}`);
    const list = await json(res);
    if (!Array.isArray(list)) throw new Error("Home Assistant sent something unexpected");
    return list.filter(isRecord);
  }

  async notifyServices(home: HaHome): Promise<string[]> {
    const res = await this.ha.fetchOf(home)("services");
    return res.ok ? notifyTargets(await json(res)) : [];
  }

  config(home: HaHome, id: string): Promise<unknown> {
    return this.ha.fetchOf(home)(`config/automation/config/${id}`).then(json, () => null);
  }

  async saveConfig(home: HaHome, id: string, config: unknown): Promise<HaWriteResult> {
    return written(await this.ha.fetchOf(home)(`config/automation/config/${id}`, { method: "POST", body: JSON.stringify(config) }));
  }

  async removeConfig(home: HaHome, id: string): Promise<HaWriteResult> {
    return written(await this.ha.fetchOf(home)(`config/automation/config/${id}`, { method: "DELETE" }));
  }

  /** Home Assistant also reloads by itself after a write, so a failure here is not an error. */
  async reload(home: HaHome, id: string): Promise<void> {
    await this.ha.fetchOf(home)("services/automation/reload", { method: "POST", body: JSON.stringify({ id }) }).catch(() => undefined);
  }

  async setEnabled(home: HaHome, entity: string, enabled: boolean): Promise<HaWriteResult> {
    return written(await this.ha.fetchOf(home)(`services/automation/${enabled ? "turn_on" : "turn_off"}`, { method: "POST", body: JSON.stringify({ entity_id: entity }) }));
  }
}
