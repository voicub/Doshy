import { injectable } from 'inversify';
import { callHaService, type CallResult, type HaFetch } from './ha-call.utils';
import { probeHome, type ProbeResult } from './ha-probe.utils';
import { haFailure, haFetchFor, haFor, noteHome, resolveHa, type HaHome } from './ha-server.utils';
import type { IHomeAssistantService } from './home-assistant.service.interface';

/** Wraps ha-server, ha-call and ha-probe (and through them the secret box that seals extra homes' tokens). */
@injectable()
export class HomeAssistantService implements IHomeAssistantService {
  resolve(req: Request, opts: { fromQuery?: boolean } = {}): HaHome {
    return resolveHa(req, opts);
  }

  fetchOf(home: HaHome): HaFetch {
    return haFor(home);
  }

  fetchFor(req: Request): HaFetch {
    return haFetchFor(req);
  }

  callService(body: unknown, fetchHa: HaFetch): Promise<CallResult> {
    return callHaService(body, fetchHa);
  }

  probe(baseUrl: string, token: string): Promise<ProbeResult> {
    return probeHome(baseUrl, token);
  }

  note(req: Request, home: HaHome, problem: unknown): void {
    noteHome(req, home, problem);
  }

  failure(e: unknown): Response {
    return haFailure(e);
  }
}
