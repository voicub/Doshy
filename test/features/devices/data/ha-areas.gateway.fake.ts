import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { AreasPayload, IHaAreasGateway } from '@/features/devices/domain/ha-areas.gateway.interface';

export class FakeHaAreasGateway extends FakeBase<keyof IHaAreasGateway> implements IHaAreasGateway {
  constructor(public payload: AreasPayload = { areas: [], entityArea: {} }) {
    super();
  }

  async read(home: HaHome): Promise<AreasPayload> {
    await this.enter('read', [home]);
    return this.payload;
  }
}
