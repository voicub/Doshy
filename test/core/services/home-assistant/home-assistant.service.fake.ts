import { FakeBase } from '@test/support/fake-base';
import { HttpError } from '@/core/services/http/http.errors';
import type { HaFetch, CallResult } from '@/core/services/home-assistant/ha-call.utils';
import type {
  HaHome,
  IHomeAssistantService,
  ProbeResult,
} from '@/core/services/home-assistant/home-assistant.service.interface';

export const MAIN_HA_HOME: HaHome = {
  id: 'main',
  baseUrl: 'http://ha.local:8123',
  token: 'secret-token',
};

/**
 * In-memory Home Assistant service: every request is about `home`, and `fetchOf` hands out `fetch`, which a test sets to answer the REST calls
 * (`ha.fetch = async (path) => Response.json([...])`). `failure` shapes replies like the real one: an HttpError keeps its status, anything else is a 502.
 */
export class FakeHomeAssistantService
  extends FakeBase<keyof IHomeAssistantService>
  implements IHomeAssistantService
{
  home: HaHome = MAIN_HA_HOME;
  /** Thrown by `resolve` (an unknown home is a 404, a token to enter again a 409). */
  resolveError: unknown = null;
  fetch: HaFetch = async () => Response.json([]);
  /** What `probe` answers (`{ ok: false, error }` for a refused token or an unreachable address). */
  probeResult: ProbeResult = { ok: true, version: '2025.1.0', locationName: 'Home' };

  resolve(req: Request, opts?: { fromQuery?: boolean }): HaHome {
    this.record('resolve', [req.url, opts]);
    if (this.resolveError) throw this.resolveError;
    return this.home;
  }

  fetchOf(home: HaHome): HaFetch {
    this.record('fetchOf', [home]);
    return (path, init) => this.fetch(path, init);
  }

  fetchFor(req: Request): HaFetch {
    this.record('fetchFor', [req.url]);
    return (path, init) => this.fetch(path, init);
  }

  async callService(body: unknown, fetchHa: HaFetch): Promise<CallResult> {
    await this.enter('callService', [body, fetchHa]);
    return { ok: true };
  }

  async probe(baseUrl: string, token: string): Promise<ProbeResult> {
    await this.enter('probe', [baseUrl, token]);
    return this.probeResult;
  }

  note(req: Request, home: HaHome, problem: unknown): void {
    this.record('note', [req.url, home, problem]);
  }

  failure(e: unknown): Response {
    this.record('failure', [e]);
    return e instanceof HttpError
      ? Response.json({ error: e.message, code: e.code }, { status: e.status })
      : Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
