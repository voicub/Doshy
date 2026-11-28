// Overture Maps over HTTP: the STAC catalogue (a few KB of JSON) and range requests into the buildings PMTiles archive (a few hundred KB per tile out of 180 GB).
// The global `fetch` is read on every call. Only the three fixed hosts are contacted (see site-overture-release.utils.ts).
import { injectable } from 'inversify';
import { readCapped } from '@/core/utils/read-capped.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { USER_AGENT } from '@/features/site/domain/site.constants';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import type { OvertureRelease } from '@/features/site/domain/site-overture.model';
import type { ISiteOvertureGateway } from '@/features/site/domain/site-overture.gateway.interface';
import {
  STAC_ROOT,
  latestReleaseName,
  releaseFromTheme,
  themeCatalogUrl,
} from '@/features/site/domain/site-overture-release.utils';

const STAC_BYTES = 256 * 1024;
const MAX_RANGE_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const TOO_OFTEN = 'Overture Maps is being asked too often. Try again in a minute.';

const get = (url: string, headers: Record<string, string> = {}) =>
  fetch(url, {
    headers: { 'user-agent': USER_AGENT, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'error',
  });

@injectable()
export class SiteOvertureGateway implements ISiteOvertureGateway {
  /** At most this many requests that really reach Overture per minute for the whole server (a cold tile is about 4; cached ones are free). */
  private readonly upstreamLimit = windowLimiter(120, 60_000);

  async discoverRelease(): Promise<OvertureRelease> {
    if (!this.upstreamLimit()) throw new OvertureError(429, TOO_OFTEN);
    const release = latestReleaseName(await this.json(STAC_ROOT));
    return releaseFromTheme(await this.json(themeCatalogUrl(release)), release);
  }

  /** Refuses anything that is not a real 206 of the size asked for, and never keeps more than `length` bytes. */
  async readRange(url: string, offset: number, length: number): Promise<Uint8Array> {
    if (
      !Number.isInteger(offset) ||
      !Number.isInteger(length) ||
      offset < 0 ||
      length <= 0 ||
      length > MAX_RANGE_BYTES
    )
      throw new OvertureError(502, 'Overture Maps data is damaged.');
    if (!this.upstreamLimit()) throw new OvertureError(429, TOO_OFTEN);
    const res = await get(url, { range: `bytes=${offset}-${offset + length - 1}` });
    if (res.status !== 206 || !res.body) throw new OvertureError(502, 'Overture Maps did not answer.');
    const bytes = await readCapped(res.body, length, length);
    if (!bytes || bytes.length !== length)
      throw new OvertureError(502, 'Overture Maps answered with the wrong amount of data.');
    return bytes;
  }

  private async json(url: string): Promise<unknown> {
    const res = await get(url, { accept: 'application/json' });
    if (!res.ok || !res.body) throw new OvertureError(502, 'Overture Maps did not answer.');
    const bytes = await readCapped(res.body, STAC_BYTES);
    if (!bytes) throw new OvertureError(502, 'Overture Maps answered with something too large.');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
}
