import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Call, KnownStates } from './scene-run.utils';

/** How one checked service call went: `error` is the plain sentence for the person. */
export type CallOutcome = { ok: boolean; error?: string };

/** What a scene run needs from Home Assistant: what it knows, and one service call. */
export interface IScenesGateway {
  /** Every entity of the home with the attributes the validators read; throws when Home Assistant cannot be asked. */
  knownStates(home: HaHome): Promise<KnownStates>;
  /** Sends one call; never throws: a refusal or a failure is the outcome. */
  send(home: HaHome, call: Call): Promise<CallOutcome>;
}
