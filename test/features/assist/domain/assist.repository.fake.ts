import { FakeBase } from '@test/support/fake-base';
import { makeReply } from './assist.fixture';
import type { IAssistClient } from '@/features/assist/domain/assist.repository.interface';
import type { AssistAgents } from '@/features/assist/domain/assist.gateway.interface';
import type { AssistReply, AssistRequest } from '@/features/assist/domain/assist.utils';

/** `agents` answers `agentList`, `ask` answers `reply`; `failNext('ask', new Error('...'))` makes the next call fail with that message. */
export class FakeAssistClient extends FakeBase<keyof IAssistClient> implements IAssistClient {
  agentList: AssistAgents = { agents: [] };
  reply: AssistReply = makeReply();

  async agents(signal: AbortSignal): Promise<AssistAgents> {
    await this.enter('agents', [signal]);
    return this.agentList;
  }

  async ask(request: AssistRequest, signal: AbortSignal): Promise<AssistReply> {
    await this.enter('ask', [request, signal]);
    return this.reply;
  }
}
