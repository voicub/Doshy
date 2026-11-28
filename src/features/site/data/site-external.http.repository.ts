// The browser's two requests to this app's own server for the detailed ground and the Overture buildings (routes src/app/api/site/terrain and src/app/api/site/overture).
// Both answer a plain sentence on failure; a 403 means the server's owner switched third-party downloads off (DOSHY_EXTERNAL_DATA=0), which is not an error to show.
import { injectable } from 'inversify';
import { within } from '@/core/utils/request-timeout.utils';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import {
  isOvertureAnswer,
  isTerrainAnswer,
  type Outcome,
  type OvertureAnswer,
  type TerrainAnswer,
} from '@/features/site/domain/site-external.utils';

const TIMEOUT_MS = 90_000;

@injectable()
export class SiteExternalHttpRepository implements ISiteExternalClient {
  terrain(
    lat: number,
    lon: number,
    radius: number,
    n: number,
    signal: AbortSignal,
  ): Promise<Outcome<TerrainAnswer>> {
    return this.ask(
      `/api/site/terrain?lat=${lat}&lon=${lon}&radius=${radius}&n=${n}`,
      isTerrainAnswer,
      signal,
    );
  }

  overture(
    lat: number,
    lon: number,
    radius: number,
    signal: AbortSignal,
  ): Promise<Outcome<OvertureAnswer>> {
    return this.ask(
      `/api/site/overture?lat=${lat}&lon=${lon}&radius=${radius}`,
      isOvertureAnswer,
      signal,
    );
  }

  private async ask<T>(
    url: string,
    valid: (v: unknown) => v is T,
    signal: AbortSignal,
  ): Promise<Outcome<T>> {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: within(TIMEOUT_MS, signal) });
      const body: unknown = await res.json().catch(() => null);
      if (res.ok && valid(body)) return { state: 'ok', value: body };
      const message =
        body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? body.error
          : undefined;
      return { state: 'failed', disabled: res.status === 403, message };
    } catch {
      return { state: 'failed', disabled: false };
    }
  }
}
