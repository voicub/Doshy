import type { PhFailure } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

/** The server wide gate in front of every /api/polyhaven request (the same origin check is the route's). */
export interface IPolyHavenRequestGuard {
  /** The refusal to answer with (external data switched off, too many requests at once), or null when the request may go on. */
  check(): PhFailure | null;
  /** Asked before every request that would leave the machine; `cdn` marks a preview picture (its own, wider budget). False answers 429 without calling Poly Haven. */
  allowUpstream(cdn: boolean): boolean;
}
