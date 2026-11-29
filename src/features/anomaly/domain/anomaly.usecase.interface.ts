import type { AnomalyWire } from './anomaly-wire.utils';

/** What `GET /api/ha/anomalies` answers: the wire, or the reason the query was refused (a 400). */
export type AnomalyReply = { ok: true; wire: AnomalyWire } | { ok: false; error: string };

export interface IAnomalyUseCase {
  /**
   * The history of the home a request is about (`entities`, `days`, `fresh=1` from its query), cached 15 minutes per home and sensor list.
   * A bad query is a reply, not a throw. An unknown home or Home Assistant down throws (HttpError keeps its status).
   */
  history(req: Request): Promise<AnomalyReply>;
}
