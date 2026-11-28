import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IMapGateway } from '@/features/map/domain/map.gateway.interface';
import type { HaState } from '@/features/map/domain/map-zones.utils';

/** `allow` fails with `allowError` (an HttpError for a blocked address), `states` answers `stateList`, `run` answers what `results` holds for the command type. */
export class FakeMapGateway extends FakeBase<keyof IMapGateway> implements IMapGateway {
  allowError: unknown = null;
  stateList: HaState[] = [];
  results = new Map<string, unknown>();

  async allow(home: HaHome): Promise<void> {
    await this.enter('allow', [home]);
    if (this.allowError) throw this.allowError;
  }

  async states(home: HaHome): Promise<HaState[]> {
    await this.enter('states', [home]);
    return [...this.stateList];
  }

  async run(home: HaHome, command: Record<string, unknown>): Promise<unknown> {
    await this.enter('run', [home, command]);
    return this.results.get(String(command.type)) ?? null;
  }
}
