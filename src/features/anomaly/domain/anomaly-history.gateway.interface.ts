import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { AnomalyWire } from './anomaly-wire.utils';

/** Home Assistant's history for the anomaly watch: weeks of hourly means for the asked-for sensors, when each was last heard from and the home's time zone. Read only, server only. */
export interface IAnomalyHistoryGateway {
  /** Asks the home for `days` of history of `entities` ending at `now` (ms). Throws when Home Assistant cannot be asked or answers badly. A states list that cannot be read only leaves `seen` empty. */
  read(home: HaHome, entities: readonly string[], days: number, now: number): Promise<AnomalyWire>;
}
