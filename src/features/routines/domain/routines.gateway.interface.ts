import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { RoutinesWire } from './routines-wire.utils';

/** Home Assistant, as the routine finder reads it. Read-only. Server only. */
export interface IRoutinesGateway {
  /**
   * The history of `entities` over the last `days` (see `spanFor`), the home's time zone and place, and what its switched-on automations do, all read from `home` and
   * answered together. Throws when the history cannot be read; the place and the automations degrade to nulls instead.
   */
  load(home: HaHome, entities: readonly string[], days: number, now: number): Promise<RoutinesWire>;
}
