import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';

/** How Home Assistant answered a write: done, or the HTTP status it refused with. */
export type HaWriteResult = { ok: true } | { ok: false; status: number };

/**
 * Home Assistant as the automations need it (server only). Home Assistant's own config API is used (`config/automation/config/<id>`, which needs an
 * administrator's token). Every call throws when Home Assistant cannot be asked at all; what it answers with a status is data.
 */
export interface IAutomationsGateway {
  /** Every entity as the raw list Home Assistant gives (the dashboard's trimmed list drops the `id` attribute an automation carries). Throws on a non-2xx or an odd answer. */
  states(home: HaHome): Promise<Record<string, unknown>[]>;
  /** The `notify.<service>` names that are a phone or a person: [] when Home Assistant will not say. */
  notifyServices(home: HaHome): Promise<string[]>;
  /** The stored config of an automation, whatever Home Assistant answered, or null when it is not JSON. */
  config(home: HaHome, id: string): Promise<unknown>;
  saveConfig(home: HaHome, id: string, config: unknown): Promise<HaWriteResult>;
  removeConfig(home: HaHome, id: string): Promise<HaWriteResult>;
  /** `automation.reload` so a new or changed automation starts now; a failure is not an error. */
  reload(home: HaHome, id: string): Promise<void>;
  /** `automation.turn_on` or `turn_off` for one entity. */
  setEnabled(home: HaHome, entity: string, enabled: boolean): Promise<HaWriteResult>;
}
