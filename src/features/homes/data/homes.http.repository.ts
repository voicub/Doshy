// Typed calls to /api/db/connections (the Homes manager, docs/multi-home.md). There is never a token in an answer: `hint` is the last 4 characters.
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import { HomesError } from '@/features/homes/domain/homes.errors';
import type { IHomesClient } from '@/features/homes/domain/homes.http.repository.interface';
import type {
  Home,
  HomePatchInput,
  HomesAnswer,
  NewHomeInput,
  TestHomeInput,
  TestResult,
} from '@/features/homes/domain/homes.model';

const URL_BASE = '/api/db/connections';

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      cache: 'no-store',
      ...init,
      signal: within(REQUEST_TIMEOUT_MS, init.signal),
    });
  } catch {
    throw new HomesError(0, 'offline', 'The Doshy server cannot be reached.');
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok)
    throw new HomesError(
      res.status,
      isRecord(body) && typeof body.code === 'string' ? body.code : 'error',
      isRecord(body) && typeof body.error === 'string'
        ? body.error
        : `The server answered ${res.status}.`,
    );
  return body as T; // our own route, typed by src/core/services/home-assistant/ha-connections.utils.ts
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

@injectable()
export class HomesHttpRepository implements IHomesClient {
  list(): Promise<HomesAnswer> {
    return call(URL_BASE);
  }

  add(input: NewHomeInput): Promise<{ home: Home }> {
    return call(URL_BASE, send('POST', input));
  }

  patch(id: string, patch: HomePatchInput): Promise<{ home: Home }> {
    return call(`${URL_BASE}/${id}`, send('PATCH', patch));
  }

  remove(id: string, movePlans: boolean): Promise<{ ok: true }> {
    return call(`${URL_BASE}/${id}${movePlans ? '?movePlans=1' : ''}`, { method: 'DELETE' });
  }

  test(input: TestHomeInput): Promise<TestResult> {
    return call(`${URL_BASE}/test`, send('POST', input));
  }
}
