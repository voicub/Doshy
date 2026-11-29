import { FakeBase } from '@test/support/fake-base';
import type { IAdvisorEntsoeGateway } from '@/features/advisor/domain/advisor-entsoe.gateway.interface';

export class FakeAdvisorEntsoeGateway
  extends FakeBase<keyof IAdvisorEntsoeGateway>
  implements IAdvisorEntsoeGateway
{
  xml = '<Publication_MarketDocument/>';

  async dayAhead(token: string, zone: string, startMs: number, endMs: number): Promise<string> {
    await this.enter('dayAhead', [token, zone, startMs, endMs]);
    return this.xml;
  }
}
