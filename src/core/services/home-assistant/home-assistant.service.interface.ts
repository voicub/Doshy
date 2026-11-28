import type { CallResult, HaFetch } from './ha-call.utils';
import type { HaHome } from './ha-server.utils';
import type { ProbeResult } from './ha-probe.utils';

export type { CallResult, HaFetch } from './ha-call.utils';
export type { HaHome } from './ha-server.utils';
export type { ProbeResult } from './ha-probe.utils';

/**
 * The server's way to Home Assistant: which home a request is about (the built-in one, or an extra home set up in the app),
 * an authenticated fetch for it, the checked service call and the connection probe. The token never leaves this service.
 * Browser code never uses it: it talks to the app's own /api/ha routes.
 */
export interface IHomeAssistantService {
  /** The home a request is about (header `X-Doshy-Home`, or `?home=` when `fromQuery`). Throws HttpError 404 for an unknown home, 409 when its token must be entered again. */
  resolve(req: Request, opts?: { fromQuery?: boolean }): HaHome;
  /** `fetch` against `/api/<path>` of a home, with its token, a timeout and no redirects for extra homes. */
  fetchOf(home: HaHome): HaFetch;
  /** `fetchOf(resolve(req))`; a missing HA_URL or HA_TOKEN fails on the first call instead of throwing here. */
  fetchFor(req: Request): HaFetch;
  /** Validates `body` against the service allowlist and calls it. 400 when refused, 404 for an unknown entity, 502 when Home Assistant fails. */
  callService(body: unknown, fetchHa: HaFetch): Promise<CallResult>;
  /** Asks an address and token for its version and location name; never throws. */
  probe(baseUrl: string, token: string): Promise<ProbeResult>;
  /** Records how the last call to an extra home went, for the Homes list. */
  note(req: Request, home: HaHome, problem: unknown): void;
  /** The plain reply when Home Assistant cannot be asked (an HttpError keeps its status, anything else is a 502). */
  failure(e: unknown): Response;
}
