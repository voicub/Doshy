import type { AssistAgents } from './assist.gateway.interface';
import type { AssistReply, AssistRequest } from './assist.utils';

/**
 * The browser's calls to our own /api/ha/assist routes (the Home Assistant token never leaves the server). Both go through `haFetch`, so they reach the home on screen.
 * Failures are `Error`s whose message is a plain sentence.
 */
export interface IAssistClient {
  /** The agents Home Assistant lists and its language. */
  agents(signal: AbortSignal): Promise<AssistAgents>;
  /** Sends the sentence (`confirm: true`) for Home Assistant to carry out. Starts with `assertLive()`: history replay or a guest page sends nothing. */
  ask(request: AssistRequest, signal: AbortSignal): Promise<AssistReply>;
}
