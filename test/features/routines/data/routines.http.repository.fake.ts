import { FakeBase } from '@test/support/fake-base';
import type { RoutinesWire } from '@/features/routines/domain/routines-wire.utils';
import type { IRoutinesClient } from '@/features/routines/domain/routines.repository.interface';

/** In-memory client of /api/ha/routines: answers `wire` and records what was asked. */
export class FakeRoutinesClient extends FakeBase<keyof IRoutinesClient> implements IRoutinesClient {
  wire: RoutinesWire = { from: 0, to: 1, days: 21, zone: null, lat: null, lon: null, entities: {}, covers: [] };

  async load(entities: readonly string[], days: number, opts: { fresh: boolean; signal?: AbortSignal }): Promise<RoutinesWire> {
    await this.enter('load', [[...entities], days, opts.fresh]);
    return this.wire;
  }
}
