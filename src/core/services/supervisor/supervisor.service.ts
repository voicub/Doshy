import { injectable } from 'inversify';
import { SupervisorLookupError, createIngressLookup } from './supervisor-ingress.utils';
import type { IngressLookup, ISupervisorService } from './supervisor.service.interface';

/** The Supervisor answers on the add-on network under this name. `DOSHY_SUPERVISOR_URL` exists only for `scripts/ingress-simulator.mjs`. */
const DEFAULT_SUPERVISOR_URL = 'http://supervisor';
/** A local call, but the Supervisor is slow while Home Assistant starts. Kept below the integration's own wait for `/api/index` (5 seconds). */
const SUPERVISOR_TIMEOUT_MS = 3000;

const timedOut = (error: unknown): boolean =>
  error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');

@injectable()
export class SupervisorService implements ISupervisorService {
  private readonly lookup = createIngressLookup({
    // Home Assistant sets both on every add-on container (`SUPERVISOR_TOKEN`, and `HASSIO_TOKEN` for the add-ons of the early days).
    token: process.env.SUPERVISOR_TOKEN || process.env.HASSIO_TOKEN,
    load: async () => {
      const base = process.env.DOSHY_SUPERVISOR_URL ?? DEFAULT_SUPERVISOR_URL;
      const token = process.env.SUPERVISOR_TOKEN || process.env.HASSIO_TOKEN || '';
      try {
        const res = await fetch(`${base}/addons/self/info`, {
          headers: { authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(SUPERVISOR_TIMEOUT_MS),
          cache: 'no-store',
        });
        if (!res.ok) throw new SupervisorLookupError(`supervisor_http_${res.status}`);
        return await res.json().catch((error: unknown) => {
          throw new SupervisorLookupError(
            timedOut(error) ? 'supervisor_timeout' : 'supervisor_bad_body',
          );
        });
      } catch (error) {
        if (error instanceof SupervisorLookupError) throw error;
        throw new SupervisorLookupError(
          timedOut(error) ? 'supervisor_timeout' : 'supervisor_unreachable',
        );
      }
    },
    now: Date.now,
  });

  ingress(): Promise<IngressLookup> {
    return this.lookup();
  }
}
