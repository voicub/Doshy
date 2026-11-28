import { FakeBase } from '@test/support/fake-base';
import { HttpError } from '@/core/services/http/http.errors';
import type { CallResult, HaFetch, HaHome, IHomeAssistantService, ProbeResult } from '@/core/services/home-assistant/home-assistant.service.interface';

export const MAIN: HaHome = { id: 'main', baseUrl: 'http://ha.local:8123', token: 'secret' };

/** A Home Assistant service whose `fetchOf` is a scripted fetch; only what the weather feature uses behaves, the rest refuses loudly. */
export class FakeHomeAssistantService extends FakeBase<keyof IHomeAssistantService> implements IHomeAssistantService {
  constructor(private readonly fetchHa: HaFetch = () => Promise.reject(new Error('no fetch scripted'))) {
    super();
  }

  resolve(req: Request): HaHome {
    this.record('resolve', [req]);
    const id = req.headers.get('x-doshy-home');
    if (id === 'ghost') throw new HttpError(404, 'unknown_home', 'No such home.');
    return id ? { ...MAIN, id } : MAIN;
  }

  fetchOf(home: HaHome): HaFetch {
    this.record('fetchOf', [home]);
    return this.fetchHa;
  }

  fetchFor(req: Request): HaFetch {
    this.record('fetchFor', [req]);
    return this.fetchHa;
  }

  callService(): Promise<CallResult> {
    throw new Error('not used by weather');
  }

  probe(): Promise<ProbeResult> {
    throw new Error('not used by weather');
  }

  note(): void {}

  failure(e: unknown): Response {
    this.record('failure', [e]);
    return e instanceof HttpError ? Response.json({ error: e.message, code: e.code }, { status: e.status }) : Response.json({ error: String(e) }, { status: 502 });
  }
}
