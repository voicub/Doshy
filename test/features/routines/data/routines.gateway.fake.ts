import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { RoutinesWire } from '@/features/routines/domain/routines-wire.utils';
import type { IRoutinesGateway } from '@/features/routines/domain/routines.gateway.interface';

/** In-memory Home Assistant reader: answers `wire` (with the asked days) and records what was asked. */
export class FakeRoutinesGateway extends FakeBase<keyof IRoutinesGateway> implements IRoutinesGateway {
  wire: RoutinesWire = { from: 0, to: 1, days: 21, zone: null, lat: null, lon: null, entities: {}, covers: null };

  async load(home: HaHome, entities: readonly string[], days: number, now: number): Promise<RoutinesWire> {
    await this.enter('load', [home.id, [...entities], days, now]);
    return { ...this.wire, days, to: now };
  }
}
