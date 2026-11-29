import { FakeBase } from "@test/support/fake-base";
import type { HaHome } from "@/core/services/home-assistant/home-assistant.service.interface";
import type { HaWriteResult, IAutomationsGateway } from "@/features/automations/domain/automations.gateway.interface";
import { WORLD_ENTITIES } from "@test/features/automations/domain/automation.fixture";

/**
 * In-memory Home Assistant for the automations: raw entities, notify services and stored configs. A write really changes them (a saved config is
 * listed, a removed one is gone, `setEnabled` flips the state). `refuseWrites` makes every write answer that HTTP status instead.
 */
export class FakeAutomationsGateway extends FakeBase<keyof IAutomationsGateway> implements IAutomationsGateway {
  entities: Record<string, unknown>[] = [...WORLD_ENTITIES];
  notify: string[] = ["notify.mobile_app_phone"];
  configs = new Map<string, unknown>();
  refuseWrites: number | null = null;

  async states(home: HaHome): Promise<Record<string, unknown>[]> {
    await this.enter("states", [home]);
    return [...this.entities];
  }

  async notifyServices(home: HaHome): Promise<string[]> {
    await this.enter("notifyServices", [home]);
    return [...this.notify];
  }

  async config(home: HaHome, id: string): Promise<unknown> {
    await this.enter("config", [home, id]);
    return this.configs.get(id) ?? null;
  }

  async saveConfig(home: HaHome, id: string, config: unknown): Promise<HaWriteResult> {
    await this.enter("saveConfig", [home, id, config]);
    if (this.refuseWrites) return { ok: false, status: this.refuseWrites };
    this.configs = new Map(this.configs).set(id, config);
    return { ok: true };
  }

  async removeConfig(home: HaHome, id: string): Promise<HaWriteResult> {
    await this.enter("removeConfig", [home, id]);
    if (this.refuseWrites) return { ok: false, status: this.refuseWrites };
    if (!this.configs.has(id)) return { ok: false, status: 404 };
    this.configs = new Map([...this.configs].filter(([key]) => key !== id));
    return { ok: true };
  }

  async reload(home: HaHome, id: string): Promise<void> {
    await this.enter("reload", [home, id]);
  }

  async setEnabled(home: HaHome, entity: string, enabled: boolean): Promise<HaWriteResult> {
    await this.enter("setEnabled", [home, entity, enabled]);
    if (this.refuseWrites) return { ok: false, status: this.refuseWrites };
    this.entities = this.entities.map((e) => (e.entity_id === entity ? { ...e, state: enabled ? "on" : "off" } : e));
    return { ok: true };
  }
}
