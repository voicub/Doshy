import { FakeBase } from "@test/support/fake-base";
import type { AutomationList } from "@/features/automations/domain/automation.model";
import type { IAutomationsClient } from "@/features/automations/domain/automations.http.repository.interface";
import type { Recipe } from "@/features/automations/domain/automations.utils";

/** In-memory browser client: `list` is what `loadAutomations` answers; the writes are only recorded (`callsTo`). */
export class FakeAutomationsClient extends FakeBase<keyof IAutomationsClient> implements IAutomationsClient {
  list: AutomationList = { automations: [], notify: [] };

  async loadAutomations(): Promise<AutomationList> {
    await this.enter("loadAutomations", []);
    return this.list;
  }

  async createAutomation(recipe: Recipe): Promise<void> {
    await this.enter("createAutomation", [recipe]);
  }

  async setAutomationEnabled(id: string, enabled: boolean): Promise<void> {
    await this.enter("setAutomationEnabled", [id, enabled]);
    this.list = { ...this.list, automations: this.list.automations.map((a) => (a.id === id ? { ...a, enabled } : a)) };
  }

  async deleteAutomation(id: string): Promise<void> {
    await this.enter("deleteAutomation", [id]);
    this.list = { ...this.list, automations: this.list.automations.filter((a) => a.id !== id) };
  }
}
