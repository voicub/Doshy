import type {
  HaFetch,
  HaHome,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import type {
  AssistAgent,
  AssistReply,
  AssistRequest,
} from '@/features/assist/domain/assist.utils';

/** What Home Assistant says about Assist: the agents it lists and the language it is configured for (absent when it has none or an odd one). */
export type AssistAgents = { agents: AssistAgent[]; language?: string };

/**
 * The server's way to Home Assistant's conversation feature. Never logs the sentence, the token or Home Assistant's answer.
 * Failures are `HttpError`s with plain words (502 `ha_auth`, `assist_missing`, `assist_failed`, `assist_bad_reply`).
 */
export interface IAssistGateway {
  /** Posts the sentence to `conversation/process` (60 s timeout, `signal` also stops it, answers over 128 KiB refused). Home Assistant carries it out at once. */
  process(fetchHa: HaFetch, request: AssistRequest, signal?: AbortSignal): Promise<AssistReply>;
  /** The agents of `conversation/agent/list` (WebSocket) and Home Assistant's configured language. Rejects when Assist is not set up or the token is refused. */
  agents(home: HaHome): Promise<AssistAgents>;
}
