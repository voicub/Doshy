import type { IssReading } from '@/features/sky/domain/iss-feed.utils';

/** The browser side of GET /api/sky/iss: one shared reading, asked for at most every 10 seconds however many components want it. */
export interface IIssClient {
  /** The last reading this browser got, or null when none was asked for yet. */
  latest(): IssReading | null;
  /** The reading now: the kept one while it is fresh, one shared request otherwise. Never throws (a failure is the "unavailable" reading). */
  read(): Promise<IssReading>;
}
