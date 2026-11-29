import type { RoutinesWire } from './routines-wire.utils';

/** The wire, or the plain 400 reply for a request that asks for something the finder may not read. */
export type RoutinesAnswer =
  { ok: true; wire: RoutinesWire } | { ok: false; status: 400; error: string };

/** What GET /api/ha/routines does. Unknown home or Home Assistant down: throws (HttpError keeps its status). */
export interface IRoutinesUseCase {
  /** `searchParams` carries `entities`, `days` and `fresh=1`. Answers are kept 10 minutes per home and list of devices; `fresh=1` asks again. */
  load(req: Request, searchParams: URLSearchParams): Promise<RoutinesAnswer>;
}
