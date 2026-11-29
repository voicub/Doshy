import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IAdvisorHomeGateway } from '@/features/advisor/domain/advisor-home.gateway.interface';

export class FakeAdvisorHomeGateway
  extends FakeBase<keyof IAdvisorHomeGateway>
  implements IAdvisorHomeGateway
{
  configAnswer: unknown = { time_zone: 'UTC' };
  statesAnswer: unknown = [];
  forecastAnswer: unknown = {};

  async config(home: HaHome): Promise<unknown> {
    await this.enter('config', [home.id]);
    return this.configAnswer;
  }

  async states(home: HaHome): Promise<unknown> {
    await this.enter('states', [home.id]);
    return this.statesAnswer;
  }

  async forecasts(home: HaHome, entity: string): Promise<unknown> {
    await this.enter('forecasts', [home.id, entity]);
    return this.forecastAnswer;
  }
}
