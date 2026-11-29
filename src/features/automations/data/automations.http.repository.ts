// Browser side of POST /api/ha/automation (the Home Assistant token never leaves the server).
import { injectable } from "inversify";
import { haFetch } from "@/core/services/home-assistant/ha-home.utils";
import { isRecord } from "@/core/utils/guards.utils";
import { REQUEST_TIMEOUT_MS, within } from "@/core/utils/request-timeout.utils";
import { asAutomationList, type AutomationList } from "@/features/automations/domain/automation.model";
import type { IAutomationsClient } from "@/features/automations/domain/automations.http.repository.interface";
import type { Recipe } from "@/features/automations/domain/automations.utils";
import { assertLive } from "@/features/replay/domain/replay-gate.utils";

const PATH = "/api/ha/automation";

/** The plain sentence a failed reply carries (our routes answer `{ error }`), else a generic one. */
async function failure(res: Response): Promise<Error> {
  const body: unknown = await res.json().catch(() => null);
  return new Error(isRecord(body) && typeof body.error === "string" ? body.error : `The dashboard server answered ${res.status}.`);
}

async function post(body: unknown): Promise<void> {
  assertLive(); // history replay: nothing may reach Home Assistant
  const res = await haFetch(PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: within(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw await failure(res);
}

@injectable()
export class AutomationsHttpRepository implements IAutomationsClient {
  async loadAutomations(): Promise<AutomationList> {
    const res = await haFetch(PATH, { cache: "no-store", signal: within(REQUEST_TIMEOUT_MS) });
    if (!res.ok) throw await failure(res);
    return asAutomationList(await res.json().catch(() => null));
  }

  createAutomation(recipe: Recipe): Promise<void> {
    return post({ action: "create", confirm: true, recipe });
  }

  setAutomationEnabled(id: string, enabled: boolean): Promise<void> {
    return post({ action: enabled ? "enable" : "disable", id });
  }

  deleteAutomation(id: string): Promise<void> {
    return post({ action: "delete", id });
  }
}
