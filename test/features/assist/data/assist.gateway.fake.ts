import { FakeBase } from '@test/support/fake-base';
import { makeReply } from '@test/features/assist/domain/assist.fixture';
import type { HaFetch, HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { AssistAgents, IAssistGateway } from '@/features/assist/domain/assist.gateway.interface';
import type { AssistReply, AssistRequest } from '@/features/assist/domain/assist.utils';

/** `process` answers `reply` and `agents` answers `agentList`; queue failures with `failNext` (an HttpError for what Home Assistant refuses). */
export class FakeAssistGateway extends FakeBase<keyof IAssistGateway> implements IAssistGateway {
  reply: AssistReply = makeReply();
  agentList: AssistAgents = { agents: [] };

  async process(_fetchHa: HaFetch, request: AssistRequest, signal?: AbortSignal): Promise<AssistReply> {
    await this.enter('process', [request, signal]);
    return this.reply;
  }

  async agents(home: HaHome): Promise<AssistAgents> {
    await this.enter('agents', [home]);
    return this.agentList;
  }
}
