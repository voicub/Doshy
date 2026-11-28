// The browser's request for the OpenStreetMap buildings and ground height (route src/app/api/site/data).
import { injectable } from 'inversify';
import { within } from '@/core/utils/request-timeout.utils';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import { isSiteData, type SiteData } from '@/features/site/domain/site.model';

const DATA_TIMEOUT_MS = 210_000; // a cold fetch asks OpenStreetMap, which can take a minute or more

@injectable()
export class SiteDataHttpRepository implements ISiteDataClient {
  async load(
    lat: number,
    lon: number,
    radius: number,
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<SiteData> {
    const url = `/api/site/data?lat=${lat}&lon=${lon}&radius=${radius}${fresh ? '&fresh=1' : ''}`;
    const res = await fetch(url, { cache: 'no-store', signal: within(DATA_TIMEOUT_MS, signal) });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? body.error
          : 'The surroundings could not be loaded.',
      );
    if (!isSiteData(body))
      throw new Error('The surroundings came back in a form this version does not understand.');
    return body;
  }
}
