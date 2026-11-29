import type { CurtainAutomationStatus } from './curtain-automation.model';

/** Browser port of GET /api/automation/curtains. */
export interface ICurtainAutomationClient {
  /** The server's answer, or undefined when it cannot be reached or says something odd: a card works without it. */
  status(): Promise<CurtainAutomationStatus | undefined>;
}
