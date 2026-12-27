/** `notModified`: the caller's `If-None-Match` names the current list, so no body is sent. `staleAt` (epoch ms of the last good read): Home Assistant did not answer, this is the last list it gave. */
export type StatesAnswer =
  | { notModified: true; etag: string; staleAt?: number }
  | { notModified: false; etag: string; body: string; staleAt?: number };

/** A change that was refused (`status`, plain `error`) or done. */
export type ActionAnswer = { ok: true } | { ok: false; status: number; error: string };

/** What /api/ha/states, /api/ha/toggle and /api/ha/service do for the home a request is about. Unknown home or Home Assistant down: throws (HttpError keeps its status). */
export interface IHaStatesUseCase {
  /** The entity list of the home (`X-Doshy-Home`, else the built-in home); `ifNoneMatch` is the request header. */
  list(req: Request, ifNoneMatch: string | null): Promise<StatesAnswer>;
  /** Toggles one switchable entity of the body `{ entity_id }`; anything else is a 400. */
  toggle(req: Request, body: unknown): Promise<ActionAnswer>;
  /** Calls an allowlisted service (src/core/services/home-assistant/ha-service-call.utils.ts) and forgets the cached list. */
  service(req: Request, body: unknown): Promise<ActionAnswer>;
}
