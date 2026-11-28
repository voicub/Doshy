import type { Download } from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import type { PhItem, PhPage } from '@/features/polyhaven/domain/polyhaven.utils';

/** What a route answers with when a request is refused or fails: a plain sentence and, for the failures, a `code` the browser reads. */
export type PhFailure = { ok: false; status: number; body: { error: string; code?: string } };
export type PhResult<T> = { ok: true; value: T } | PhFailure;
export type ThumbAnswer = { bytes: Uint8Array; mime: string; versioned: boolean };

/**
 * One method per /api/polyhaven route. Each takes the raw query values (null when absent), runs the request guard, validates and answers a result;
 * it never throws: what went wrong is a `PhFailure` (a `PhError` keeps its status and sentence, anything else is logged and becomes a plain 500).
 */
export interface IPolyHavenUseCase {
  assets(
    type: string | null,
    q: string | null,
    filter: string | null,
    page: string | null,
    limit: string | null,
  ): Promise<PhResult<PhPage>>;
  info(type: string | null, id: string | null): Promise<PhResult<{ item: PhItem; credit: string }>>;
  thumb(id: string | null, w: string | null, v: string | null): Promise<PhResult<ThumbAnswer>>;
  download(kind: string | null, id: string | null, res: string | null): Promise<PhResult<Download>>;
}
