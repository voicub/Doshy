// The Assist way into one Home Assistant: the conversation call (REST) and the agent list (WebSocket). Tests pass a fake socket class and a fake service, so they never reach a real one.
// Conversation intents execute immediately. Never log the sentence, token or upstream body.
import { inject, injectable } from 'inversify';
import { allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaFetch,
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { isRecord } from '@/core/utils/guards.utils';
import { readCapped } from '@/core/utils/read-capped.utils';
import type { AssistAgents, IAssistGateway } from '@/features/assist/domain/assist.gateway.interface';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import {
  ASSIST_TIMEOUT_MS,
  isLanguage,
  parseAgents,
  parseConversation,
  processBody,
  type AssistReply,
  type AssistRequest,
} from '@/features/assist/domain/assist.utils';
import { wsCommand, type SocketFactory } from '@/core/services/home-assistant/ha-ws-command.utils';

const MAX_ANSWER = 128 * 1024;
const BAD_REPLY = 'Home Assistant sent an unreadable Assist answer.';

@injectable()
export class AssistGateway implements IAssistGateway {
  constructor(
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(ASSIST_TYPES.SocketFactory) private readonly sockets: SocketFactory,
  ) {}

  async process(fetchHa: HaFetch, value: AssistRequest, signal?: AbortSignal): Promise<AssistReply> {
    const timeout = AbortSignal.timeout(ASSIST_TIMEOUT_MS);
    const res = await fetchHa('conversation/process', {
      method: 'POST',
      body: JSON.stringify(processBody(value)),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403)
        throw new HttpError(502, 'ha_auth', 'Home Assistant refused the token.');
      if (res.status === 404)
        throw new HttpError(
          502,
          'assist_missing',
          'Assist is not set up in Home Assistant, or that agent is unavailable.',
        );
      throw new HttpError(
        502,
        'assist_failed',
        'Home Assistant could not answer. Check that the chosen Assist agent is available.',
      );
    }
    const bytes = res.body ? await readCapped(res.body, MAX_ANSWER) : null;
    if (!bytes) throw new HttpError(502, 'assist_bad_reply', BAD_REPLY);
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new HttpError(502, 'assist_bad_reply', BAD_REPLY);
    }
    return parseConversation(raw);
  }

  async agents(home: HaHome): Promise<AssistAgents> {
    await allowHome(home);
    const [raw, configRes] = await Promise.all([
      wsCommand(
        home.baseUrl,
        home.token,
        this.sockets,
        { type: 'conversation/agent/list' },
        'Assist is not set up in Home Assistant.',
      ),
      this.ha.fetchOf(home)('config'),
    ]);
    const config: unknown = configRes.ok ? await configRes.json() : null;
    const language = isRecord(config) && isLanguage(config.language) ? config.language : undefined;
    return { agents: parseAgents(raw), ...(language ? { language } : {}) };
  }
}
