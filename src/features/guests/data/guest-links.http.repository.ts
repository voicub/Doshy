// The owner's calls to /api/db/guest-links (make, list and turn off a plan's read-only links). Same-origin only on the server, like every /api/db write.
import { injectable } from 'inversify';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { GuestLinkInfo, NewLinkInput } from '@/features/guests/domain/guest-link.model';
import type { IGuestLinksClient } from '@/features/guests/domain/guest-links.http.repository.interface';

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', ...init, signal: within(REQUEST_TIMEOUT_MS) });
  } catch {
    throw new NetError('The server cannot be reached.');
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body as T;
  const b =
    typeof body === 'object' && body !== null ? (body as { error?: unknown; code?: unknown }) : {};
  throw new ApiError(
    res.status,
    typeof b.code === 'string' ? b.code : 'error',
    typeof b.error === 'string' ? b.error : `The server answered ${res.status}.`,
  );
}

@injectable()
export class GuestLinksHttpRepository implements IGuestLinksClient {
  async list(dashboardId: number): Promise<GuestLinkInfo[]> {
    return (await call<{ links: GuestLinkInfo[] }>(`/api/db/guest-links?dashboard=${dashboardId}`))
      .links;
  }

  create(input: NewLinkInput): Promise<{ link: GuestLinkInfo; token: string }> {
    return call('/api/db/guest-links', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  }

  async revoke(id: string): Promise<void> {
    await call(`/api/db/guest-links/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
}
