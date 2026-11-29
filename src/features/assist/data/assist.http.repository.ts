// The browser's calls to /api/ha/assist and /api/ha/assist/agents. Both go through haFetch (so they reach the home on screen); the ask starts with assertLive.
import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type { IAssistClient } from '@/features/assist/domain/assist.repository.interface';
import type { AssistAgents } from '@/features/assist/domain/assist.gateway.interface';
import {
  parseAgents,
  readAssistReply,
  type AssistReply,
  type AssistRequest,
} from '@/features/assist/domain/assist.utils';
import { assertLive } from '@/features/replay/domain/replay-gate.utils';

const errorOf = (raw: unknown, fallback: string): Error =>
  new Error(isRecord(raw) && typeof raw.error === 'string' ? raw.error : fallback);

@injectable()
export class AssistHttpRepository implements IAssistClient {
  async agents(signal: AbortSignal): Promise<AssistAgents> {
    const res = await haFetch('/api/ha/assist/agents', { signal });
    const raw: unknown = await res.json();
    if (!res.ok) throw errorOf(raw, 'Assist agent list is unavailable.');
    const language = isRecord(raw) && typeof raw.language === 'string' ? raw.language : undefined;
    return { agents: parseAgents(raw), language };
  }

  async ask(request: AssistRequest, signal: AbortSignal): Promise<AssistReply> {
    assertLive(); // history replay or a guest page: nothing may reach Home Assistant
    const res = await haFetch('/api/ha/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        confirm: true,
        text: request.text,
        ...(request.agentId ? { agent_id: request.agentId } : {}),
        ...(request.conversationId ? { conversation_id: request.conversationId } : {}),
        ...(request.language ? { language: request.language } : {}),
      }),
      signal,
    });
    const raw: unknown = await res.json();
    if (!res.ok) throw errorOf(raw, 'Home Assistant could not answer.');
    const reply = readAssistReply(raw);
    if (!reply) throw new Error('Home Assistant sent an unreadable Assist answer.');
    return reply;
  }
}
