/** Where Home Assistant serves this add-on: `path` is `/api/hassio_ingress/<token>` (no trailing slash), `slug` the add-on's id in the Supervisor. */
export type AddonIngress = { path: string; slug: string };

/**
 * Why there is no ingress address, as a short code that `GET /api/index` carries as `ingressError` (never a secret, never the token):
 * `not_addon` (no add-on token in the environment), `supervisor_unreachable`, `supervisor_timeout`, `supervisor_http_<status>` (the Supervisor refused),
 * `supervisor_bad_body` (its answer was not what `/addons/self/info` answers), `no_ingress` (the add-on has none), `bad_ingress_url` (it has an address of an unknown shape).
 */
export type IngressErrorCode =
  | 'not_addon'
  | 'supervisor_unreachable'
  | 'supervisor_timeout'
  | `supervisor_http_${number}`
  | 'supervisor_bad_body'
  | 'no_ingress'
  | 'bad_ingress_url';

/** The answer of a look at the Supervisor: the address, or the reason there is none. */
export type IngressLookup =
  { ingress: AddonIngress; error: null } | { ingress: null; error: IngressErrorCode };

/**
 * The server's way to the Supervisor, which only exists when Doshy runs as a Home Assistant add-on. It tells Doshy its own ingress address so the
 * integration can show Doshy through Home Assistant (docs/home-assistant.md). The add-on token never leaves this service.
 */
export interface ISupervisorService {
  /**
   * This add-on's ingress path and slug, or the reason there is none (Doshy is not an add-on, the add-on has no ingress, the Supervisor does not answer).
   * Never throws and never waits longer than a short timeout; a success is kept, a failure is asked again after a pause.
   */
  ingress(): Promise<IngressLookup>;
}
