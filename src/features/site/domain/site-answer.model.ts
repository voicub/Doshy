import { SiteError } from '@/features/site/domain/site.errors';

/** What a server use case hands its route: the value, or the status and plain sentence of the refusal. Routes shape the reply, never decide it. */
export type SiteAnswer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

export const siteFailure = (status: number, error: string): SiteAnswer<never> => ({
  ok: false,
  status,
  error,
});

/**
 * Runs `job` and turns what it throws into an answer: a `SiteError` keeps its status and sentence, anything else is logged (never sent) and
 * becomes a 500 with `fallback`.
 */
export async function answerOf<T>(
  job: () => Promise<T>,
  fallback: string,
  log: (e: unknown) => void,
): Promise<SiteAnswer<T>> {
  try {
    return { ok: true, value: await job() };
  } catch (e) {
    if (e instanceof SiteError) return siteFailure(e.status, e.message);
    log(e);
    return siteFailure(500, fallback);
  }
}
