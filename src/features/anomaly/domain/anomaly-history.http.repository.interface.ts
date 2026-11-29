import type { AnomalyWire } from './anomaly-wire.utils';

/** The browser side of `GET /api/ha/anomalies`. */
export interface IAnomalyHistoryClient {
  /** The hourly history of these sensors for the home on screen (the default number of days). `fresh` bypasses the server's cache. Rejects with a plain sentence; a signal that aborts rejects too. */
  read(entities: readonly string[], fresh: boolean, signal: AbortSignal): Promise<AnomalyWire>;
}
