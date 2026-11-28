import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IHaStatesGateway, StatesSnapshot } from '@/features/devices/domain/ha-states.gateway.interface';

/** The list Home Assistant would give, one snapshot per home; `forget` only counts (see `callsTo('forget')`). */
export class FakeHaStatesGateway extends FakeBase<keyof IHaStatesGateway> implements IHaStatesGateway {
  constructor(public snapshotOfHome: (homeId: string) => StatesSnapshot = () => ({ body: '[]', etag: '"empty"' })) {
    super();
  }

  async snapshot(home: HaHome, req: Request): Promise<StatesSnapshot> {
    await this.enter('snapshot', [home, req.url]);
    return this.snapshotOfHome(home.id);
  }

  async shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot> {
    await this.enter('shared', [homeId, load]);
    return this.snapshotOfHome(homeId);
  }

  forget(): void {
    this.record('forget', []);
  }
}
