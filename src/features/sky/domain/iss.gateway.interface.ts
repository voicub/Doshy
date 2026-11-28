import type { IssFix } from '@/features/sky/domain/iss.utils';

/** What GET /api/sky/iss answers: the station now and 30 seconds earlier, or why there is none. */
export type IssFeed =
  | { fix: IssFix; prevFix: IssFix | null; fetchedAt: number }
  | { disabled: true }
  | { unavailable: true };

/** The position service (wheretheiss.at), asked politely: one upstream request every 10 seconds however many browsers ask. Never throws: a failure is `{ unavailable: true }`. */
export interface IIssGateway {
  current(): Promise<IssFeed>;
}
