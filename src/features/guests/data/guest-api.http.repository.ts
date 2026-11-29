// The guest page's calls to its own link's API (src/app/api/guest/<token>/*). Every answer is checked (guest-data.utils.ts) before the page uses it, and a failure comes back as a value
// with plain words and the server's status, never as an exception: the page decides what each one means (no such link, PIN needed, too many tries, offline).
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import {
  REQUEST_TIMEOUT_MS,
  TRANSFER_TIMEOUT_MS,
  within,
} from '@/core/utils/request-timeout.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { parseGuestReply, parseGuestStates, type GuestReply } from '@/features/guests/domain/guest-data.utils';
import type { IGuestApiClient } from '@/features/guests/domain/guest-api.http.repository.interface';
import type { GuestFail, Got } from '@/features/guests/domain/guest-screen.utils';

const fail = (
  status: number,
  code: string,
  message: string,
  retryAfter: number | null = null,
): GuestFail => ({ ok: false, status, code, message, retryAfter });
const BAD_REPLY = () => fail(502, 'bad_reply', "The server's answer was not what this page expected.");
const path = (token: string, rest: string) => `/api/guest/${token}/${rest}`;

/** One call: the parsed JSON of a good answer, or the failure in words. */
async function ask(url: string, init: RequestInit = {}): Promise<Got<unknown>> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...init,
      signal: within(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return fail(0, 'offline', 'The server cannot be reached. Check the connection and try again.');
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, value: body };
  const retry = Number(res.headers.get('retry-after'));
  return fail(
    res.status,
    isRecord(body) && typeof body.code === 'string' ? body.code : 'error',
    isRecord(body) && typeof body.error === 'string'
      ? body.error
      : `The server answered ${res.status}.`,
    Number.isFinite(retry) && retry > 0 ? retry : null,
  );
}

@injectable()
export class GuestApiHttpRepository implements IGuestApiClient {
  async fetchSession(token: string): Promise<Got<{ pin: boolean; unlocked: boolean }>> {
    const r = await ask(path(token, 'session'));
    if (!r.ok) return r;
    const v = r.value;
    return isRecord(v) && typeof v.pin === 'boolean' && typeof v.unlocked === 'boolean'
      ? { ok: true, value: { pin: v.pin, unlocked: v.unlocked } }
      : BAD_REPLY();
  }

  async sendPin(token: string, pin: string): Promise<Got<true>> {
    const r = await ask(path(token, 'session'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    return r.ok ? { ok: true, value: true } : r;
  }

  async fetchPlan(token: string): Promise<Got<GuestReply>> {
    const r = await ask(path(token, 'plan'));
    if (!r.ok) return r;
    const reply = parseGuestReply(r.value);
    return reply ? { ok: true, value: reply } : BAD_REPLY();
  }

  async fetchStates(token: string): Promise<Got<Record<string, HAState>>> {
    const r = await ask(path(token, 'states'));
    return r.ok ? { ok: true, value: parseGuestStates(r.value) } : r;
  }

  async fetchModel(
    token: string,
    id: string,
  ): Promise<{ ext: 'glb' | 'gltf'; buf: ArrayBuffer } | undefined> {
    try {
      const res = await fetch(path(token, `resource/${encodeURIComponent(id)}`), {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: within(TRANSFER_TIMEOUT_MS),
      });
      if (!res.ok) return undefined;
      return {
        ext: (res.headers.get('content-type') ?? '').startsWith('model/gltf+json') ? 'gltf' : 'glb',
        buf: await res.arrayBuffer(),
      };
    } catch {
      return undefined;
    }
  }
}
