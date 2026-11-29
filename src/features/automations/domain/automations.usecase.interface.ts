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
  /**
   * The POST of the route: a deliberate change, so it is rate limited (20 a minute), must be JSON of at most 64 KB, and is dispatched on its `action`
   * (`create`, `enable`, `disable`, `delete`). An unknown action is 400 after an unknown home is refused (HttpError).
   */
  act(req: Request): Promise<AutomationReply>;
}
