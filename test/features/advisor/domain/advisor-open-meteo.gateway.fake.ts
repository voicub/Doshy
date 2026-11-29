import { FakeBase } from '@test/support/fake-base';
import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import type { IAdvisorOpenMeteoGateway } from '@/features/advisor/domain/advisor-open-meteo.gateway.interface';

export class FakeAdvisorOpenMeteoGateway
  extends FakeBase<keyof IAdvisorOpenMeteoGateway>
  implements IAdvisorOpenMeteoGateway
{
  answer: unknown = { hourly: {} };

  async forecast(place: AdvisorPlace): Promise<unknown> {
    await this.enter('forecast', [place]);
    return this.answer;
  }
}
