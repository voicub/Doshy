import type { CurtainCache } from './curtain-automation.model';

export type TickOutcome = 'idle' | 'ok' | 'error';

/** The dawn rule for the sun-blocking curtains: a loop on the dashboard server, so it works with no browser open. */
export interface ICurtainAutomationService {
  /** Starts the loop once. False (and says why in the log) when it is switched off or Home Assistant is not set up, or when it already runs. */
  start(firstTickMs?: number): boolean;
  /** Stops the loop (tests, and a clean shutdown). */
  stop(): void;
  /** Is the loop running in this server process? */
  isRunning(): boolean;
  /** One look: read the plan, ask Home Assistant for the sun and the covers, decide per curtain, act. Never throws: a problem is logged and reported as "error". */
  tick(cache?: CurtainCache): Promise<TickOutcome>;
}
