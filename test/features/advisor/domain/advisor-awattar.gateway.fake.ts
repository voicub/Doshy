import { FakeBase } from '@test/support/fake-base';
import type { IAdvisorAwattarGateway } from '@/features/advisor/domain/advisor-awattar.gateway.interface';

export class FakeAdvisorAwattarGateway
  extends FakeBase<keyof IAdvisorAwattarGateway>
  implements IAdvisorAwattarGateway
{
  answer: unknown = { data: [] };

  async market(market: 'at' | 'de'): Promise<unknown> {
    await this.enter('market', [market]);
    return this.answer;
  }
}
