/** Where Home Assistant serves this add-on: `path` is `/api/hassio_ingress/<token>` (no trailing slash), `slug` the add-on's id in the Supervisor. */
export type AddonIngress = { path: string; slug: string };

/**
 * The server's way to the Supervisor, which only exists when Doshy runs as a Home Assistant add-on. It tells Doshy its own ingress address so the
 * integration can show Doshy through Home Assistant (docs/home-assistant.md). The add-on token never leaves this service.
 */
export interface ISupervisorService {
  /**
   * This add-on's ingress path and slug, or null when Doshy is not an add-on, the add-on has no ingress, or the Supervisor does not answer.
   * Never throws and never waits longer than a short timeout; a success is kept, a failure is asked again after a pause.
   */
  ingress(): Promise<AddonIngress | null>;
}
