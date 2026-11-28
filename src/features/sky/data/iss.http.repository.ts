import { injectable } from 'inversify';
import type { IIssClient } from '@/features/sky/domain/iss.http.repository.interface';
import { parseIssFeed, type IssReading } from '@/features/sky/domain/iss-feed.utils';

const POLL_MS = 10_000;

/** GET /api/sky/iss, shared: one request in flight at most, and the answer kept for the 10 seconds the server keeps its own. */
@injectable()
export class IssHttpRepository implements IIssClient {
  private kept: { at: number; reading: IssReading } | null = null;
  private pending: Promise<IssReading> | null = null;

  latest(): IssReading | null {
    return this.kept?.reading ?? null;
  }

  read(): Promise<IssReading> {
    if (this.kept && Date.now() - this.kept.at < POLL_MS) return Promise.resolve(this.kept.reading);
    if (this.pending) return this.pending;
    this.pending = fetch('/api/sky/iss', { cache: 'no-store' })
      .then(async (response) => parseIssFeed(response.ok ? await response.json() : null))
      .catch(() => parseIssFeed(null))
      .then((reading) => {
        this.kept = { at: Date.now(), reading };
        return reading;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }
}
