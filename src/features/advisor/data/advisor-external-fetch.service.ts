import { createHash } from 'node:crypto';
import { injectable } from 'inversify';
import { externalDataEnabled } from '@/core/utils/external-data.utils';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { sourceText } from '@/features/advisor/domain/advisor-text.utils';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';

const TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 32;
const TIMEOUT_MS = 10_000;

/** The global fetch behind the advisor's third party reads: no redirects, no HTTP cache, 10 s, answers kept 30 minutes per URL. */
@injectable()
export class AdvisorExternalFetch implements IAdvisorExternalFetch {
  private readonly cache = ttlCache<string>(TTL_MS, MAX_ENTRIES, () => this.now());

  enabled(): boolean {
    return externalDataEnabled();
  }

  text(url: URL): Promise<string> {
    if (!this.enabled()) return Promise.reject(new Error('External data disabled'));
    const key = createHash('sha256').update(url.href).digest('hex');
    return this.cache.get(key, async () =>
      sourceText(await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })),
    );
  }

  /** The clock of the cache; a test overrides it. */
  protected now(): number {
    return Date.now();
  }
}
