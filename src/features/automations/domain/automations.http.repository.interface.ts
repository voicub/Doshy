import type { AutomationList } from './automation.model';
import type { Recipe } from './automations.utils';

/**
 * Browser side of `/api/ha/automation` (the Home Assistant token never leaves the server). A write throws a plain sentence when refused,
 * and while a history replay or a guest session is on (`assertLive`) before anything is sent.
 */
export interface IAutomationsClient {
  /** Doshy's automations in Home Assistant and the notification services it has. */
  loadAutomations(): Promise<AutomationList>;
  /** Creates the automation a recipe describes (only from the Create button: the server insists on `confirm`). */
  createAutomation(recipe: Recipe): Promise<void>;
  /** Switches one of Doshy's automations on or off. */
  setAutomationEnabled(id: string, enabled: boolean): Promise<void>;
  /** Deletes one of Doshy's automations. */
  deleteAutomation(id: string): Promise<void>;
}
