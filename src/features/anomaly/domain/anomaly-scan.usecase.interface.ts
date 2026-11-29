import type { Anomaly } from './anomaly.model';
import type { Watch } from './anomaly.utils';
import type { AnomalyWire } from './anomaly-wire.utils';

export type AnomalyScan = { raw: Anomaly[]; wire: AnomalyWire | null };

export interface IAnomalyScanUseCase {
  /**
   * Reads the history of the watched sensors (none: the wire the watch already has) and runs the rules over it one sensor at a time,
   * yielding to the event loop every 10 ms. Rejects with the reason of a failed read, and when `signal` aborts.
   */
  scan(watch: Watch, signal: AbortSignal, fresh: boolean): Promise<AnomalyScan>;
}
