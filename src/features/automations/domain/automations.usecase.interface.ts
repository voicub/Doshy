import type { AutomationReply } from '@/features/automations/domain/automation.model';

/**
 * What `/api/ha/automation` does for the home a request is about. Every answer is the `{ status, body }` the route sends; only an unknown home
 * (HttpError) throws. Only ids starting `doshy_` are ever read, changed or deleted, and nothing is created without `confirm: true`.
 */
export interface IAutomationsUseCase {
  /** Doshy's own automations and the notification services Home Assistant has: `{ automations, notify }`. */
  list(req: Request): Promise<AutomationReply>;
  /** Creates the automation a recipe describes: `body` is `{ confirm: true, recipe }`, validated against what Home Assistant has. */
  create(req: Request, body: unknown): Promise<AutomationReply>;
  /** Switches one of Doshy's automations on or off. */
  setEnabled(req: Request, id: unknown, enabled: unknown): Promise<AutomationReply>;
  /** Deletes one of Doshy's automations. */
  remove(req: Request, id: unknown): Promise<AutomationReply>;
}
