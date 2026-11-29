// Browser-side client for GET /api/ha/routines (the server reads Home Assistant; the token never leaves it).
import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { within } from '@/core/utils/request-timeout.utils';
import { parseRoutines, type RoutinesWire } from '@/features/routines/domain/routines-wire.utils';
import type { IRoutinesClient } from '@/features/routines/domain/routines.repository.interface';

/** The server gives Home Assistant 30 s for the history; its answer or its explanation arrives before this. */
const REQUEST_TIMEOUT_MS = 45_000;

/** The refusal our server gave, as a plain sentence. */
async function failure(res: Response): Promise<Error> {
  const body: unknown = await res.json().catch(() => null);
  const text =
    body !== null && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error
      : '';
  return new Error(text || `The dashboard server answered ${res.status}.`);
}

@injectable()
export class RoutinesHttpRepository implements IRoutinesClient {
  async load(
    entities: readonly string[],
    days: number,
    opts: { fresh: boolean; signal?: AbortSignal },
  ): Promise<RoutinesWire> {
    const params = new URLSearchParams({ entities: entities.join(','), days: String(days) });
    if (opts.fresh) params.set('fresh', '1');
    const res = await haFetch(`/api/ha/routines?${params}`, {
      cache: 'no-store',
      signal: within(REQUEST_TIMEOUT_MS, opts.signal),
    }).catch((e: unknown) => {
      throw new Error(`Could not read the history: ${errorMessage(e)}`);
    });
    if (!res.ok) throw await failure(res);
    return parseRoutines(await res.json());
  }
}
