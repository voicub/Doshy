import { injectable } from 'inversify';
import { createIngressLookup } from './supervisor-ingress.utils';
import type { AddonIngress, ISupervisorService } from './supervisor.service.interface';

/** The Supervisor answers on the add-on network under this name. `DOSHY_SUPERVISOR_URL` exists only for `scripts/ingress-simulator.mjs`. */
const DEFAULT_SUPERVISOR_URL = 'http://supervisor';
/** A local call: a Supervisor that has not answered by now is not going to, and `/api/index` must not wait for it. */
const SUPERVISOR_TIMEOUT_MS = 1500;

@injectable()
export class SupervisorService implements ISupervisorService {
  private readonly lookup = createIngressLookup({
    token: process.env.SUPERVISOR_TOKEN,
    load: async () => {
      const base = process.env.DOSHY_SUPERVISOR_URL ?? DEFAULT_SUPERVISOR_URL;
      const res = await fetch(`${base}/addons/self/info`, {
        headers: { authorization: `Bearer ${process.env.SUPERVISOR_TOKEN ?? ''}` },
        signal: AbortSignal.timeout(SUPERVISOR_TIMEOUT_MS),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`supervisor ${res.status}`);
      return res.json();
    },
    now: Date.now,
  });

  ingress(): Promise<AddonIngress | null> {
    return this.lookup();
  }
}
